const prisma = require('../config/prisma');
const { DEFAULT_AI_ENTRIES, buildDefaultsPromptBlock } = require('../ai/knowledge/defaults');

/**
 * Penyimpanan Aturan & Pengetahuan AI yang bisa diubah dari halaman Divisi Teknis.
 * Tabel dibuat otomatis (self-healing) agar tidak bergantung pada migrasi manual.
 */

const VALID_SECTIONS = new Set(['rule', 'knowledge']);
const MAX_TITLE_LENGTH = 160;
const MAX_CONTENT_LENGTH = 20000;

let tableEnsured = false;
let tableEnsuringPromise = null;

let promptCache = null;
let promptCacheAt = 0;
const PROMPT_CACHE_TTL_MS = 30 * 1000;

const ensureTable = async () => {
  if (tableEnsured) return;
  if (tableEnsuringPromise) return tableEnsuringPromise;

  tableEnsuringPromise = (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS ai_knowledge_entry (
        entry_id BIGSERIAL PRIMARY KEY,
        section VARCHAR(20) NOT NULL DEFAULT 'knowledge',
        title VARCHAR(160) NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        updated_by VARCHAR(255),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS idx_ai_knowledge_entry_section ON ai_knowledge_entry (section, sort_order)`
    );
    tableEnsured = true;
  })().finally(() => {
    tableEnsuringPromise = null;
  });

  return tableEnsuringPromise;
};

const invalidateCache = () => {
  promptCache = null;
  promptCacheAt = 0;
};

const mapRow = (row) => ({
  id: String(row.entry_id),
  section: row.section === 'rule' ? 'rule' : 'knowledge',
  title: row.title,
  content: row.content || '',
  sortOrder: Number(row.sort_order) || 0,
  isActive: Boolean(row.is_active),
  updatedBy: row.updated_by || null,
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
});

const listEntries = async ({ includeInactive = true } = {}) => {
  await ensureTable();
  const rows = await prisma.$queryRawUnsafe(
    `SELECT entry_id, section, title, content, sort_order, is_active, updated_by, updated_at
       FROM ai_knowledge_entry
      ${includeInactive ? '' : 'WHERE is_active = TRUE'}
      ORDER BY section COLLATE "C" ASC, sort_order ASC, entry_id ASC`
  );
  return (rows || []).map(mapRow);
};

const countEntries = async () => {
  await ensureTable();
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS total FROM ai_knowledge_entry`
  );
  return rows && rows[0] ? Number(rows[0].total) : 0;
};

/** Isi tabel dengan entri default bila masih kosong. */
const seedDefaults = async (updatedBy = 'system') => {
  await ensureTable();
  if ((await countEntries()) > 0) return false;

  for (const entry of DEFAULT_AI_ENTRIES) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO ai_knowledge_entry (section, title, content, sort_order, is_active, updated_by)
       VALUES ($1, $2, $3, $4, TRUE, $5)`,
      entry.section,
      entry.title,
      entry.content,
      entry.sortOrder,
      updatedBy
    );
  }
  invalidateCache();
  return true;
};

const normalizePayload = (payload = {}) => {
  const section = String(payload.section || '').trim().toLowerCase();
  if (!VALID_SECTIONS.has(section)) {
    return { error: "Bagian harus 'rule' atau 'knowledge'." };
  }

  const title = String(payload.title || '').trim();
  if (!title) return { error: 'Judul wajib diisi.' };
  if (title.length > MAX_TITLE_LENGTH) {
    return { error: `Judul maksimal ${MAX_TITLE_LENGTH} karakter.` };
  }

  const content = String(payload.content || '').trim();
  if (!content) return { error: 'Isi aturan/pengetahuan wajib diisi.' };
  if (content.length > MAX_CONTENT_LENGTH) {
    return { error: `Isi maksimal ${MAX_CONTENT_LENGTH} karakter.` };
  }

  const sortOrderRaw = Number(payload.sortOrder);
  const sortOrder = Number.isFinite(sortOrderRaw) ? Math.trunc(sortOrderRaw) : 0;

  return {
    value: {
      section,
      title,
      content,
      sortOrder,
      isActive: payload.isActive !== false,
    },
  };
};

const createEntry = async (payload, updatedBy = null) => {
  const { value, error } = normalizePayload(payload);
  if (error) return { error };

  await ensureTable();
  const rows = await prisma.$queryRawUnsafe(
    `INSERT INTO ai_knowledge_entry (section, title, content, sort_order, is_active, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING entry_id, section, title, content, sort_order, is_active, updated_by, updated_at`,
    value.section,
    value.title,
    value.content,
    value.sortOrder,
    value.isActive,
    updatedBy
  );
  invalidateCache();
  return { entry: mapRow(rows[0]) };
};

const updateEntry = async (id, payload, updatedBy = null) => {
  const entryId = Number(id);
  if (!Number.isFinite(entryId) || entryId <= 0) return { error: 'ID tidak valid.' };

  const { value, error } = normalizePayload(payload);
  if (error) return { error };

  await ensureTable();
  const rows = await prisma.$queryRawUnsafe(
    `UPDATE ai_knowledge_entry
        SET section = $2, title = $3, content = $4, sort_order = $5,
            is_active = $6, updated_by = $7, updated_at = NOW()
      WHERE entry_id = $1
      RETURNING entry_id, section, title, content, sort_order, is_active, updated_by, updated_at`,
    entryId,
    value.section,
    value.title,
    value.content,
    value.sortOrder,
    value.isActive,
    updatedBy
  );

  if (!rows || rows.length === 0) return { notFound: true };
  invalidateCache();
  return { entry: mapRow(rows[0]) };
};

const toggleEntry = async (id, isActive, updatedBy = null) => {
  const entryId = Number(id);
  if (!Number.isFinite(entryId) || entryId <= 0) return { error: 'ID tidak valid.' };

  await ensureTable();
  const rows = await prisma.$queryRawUnsafe(
    `UPDATE ai_knowledge_entry
        SET is_active = $2, updated_by = $3, updated_at = NOW()
      WHERE entry_id = $1
      RETURNING entry_id, section, title, content, sort_order, is_active, updated_by, updated_at`,
    entryId,
    Boolean(isActive),
    updatedBy
  );

  if (!rows || rows.length === 0) return { notFound: true };
  invalidateCache();
  return { entry: mapRow(rows[0]) };
};

const deleteEntry = async (id) => {
  const entryId = Number(id);
  if (!Number.isFinite(entryId) || entryId <= 0) return { error: 'ID tidak valid.' };

  await ensureTable();
  const rows = await prisma.$queryRawUnsafe(
    `DELETE FROM ai_knowledge_entry WHERE entry_id = $1 RETURNING entry_id`,
    entryId
  );
  invalidateCache();
  return { deleted: Boolean(rows && rows.length > 0) };
};

const restoreDefaults = async (updatedBy = null) => {
  await ensureTable();
  await prisma.$executeRawUnsafe(`DELETE FROM ai_knowledge_entry`);
  invalidateCache();
  await seedDefaults(updatedBy || 'system');
  invalidateCache();
  return listEntries();
};

/**
 * Blok prompt untuk AI. Teks dari database; bila tabel kosong atau gagal dibaca,
 * dipakai entri default dari ai/knowledge/defaults.js.
 */
const getPromptBlock = async () => {
  const now = Date.now();
  if (promptCache && now - promptCacheAt < PROMPT_CACHE_TTL_MS) return promptCache;

  const render = (items) =>
    items
      .map((entry) => `## ${entry.title}\n${entry.content}`)
      .join('\n\n');

  let block;
  try {
    const entries = await listEntries({ includeInactive: false });
    const rules = entries.filter((entry) => entry.section === 'rule');
    const knowledge = entries.filter((entry) => entry.section === 'knowledge');

    block = {
      rulesText: rules.length ? render(rules) : null,
      knowledgeText: knowledge.length ? render(knowledge) : null,
    };
  } catch (error) {
    console.warn('⚠️ [AI Knowledge] Gagal membaca aturan dinamis:', error.message);
    block = { rulesText: null, knowledgeText: null };
  }

  // Bila database belum memberi isi, pakai entri default sebagai cadangan.
  const fallback = buildDefaultsPromptBlock();
  const result = {
    rulesText: block.rulesText || fallback.rulesText,
    knowledgeText: block.knowledgeText || fallback.knowledgeText,
  };

  promptCache = result;
  promptCacheAt = now;
  return result;
};

module.exports = {
  VALID_SECTIONS,
  ensureTable,
  listEntries,
  seedDefaults,
  createEntry,
  updateEntry,
  toggleEntry,
  deleteEntry,
  restoreDefaults,
  getPromptBlock,
  invalidateCache,
};
