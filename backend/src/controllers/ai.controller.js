const prisma = require('../config/prisma');
const AIService = require('../services/ai.service');
const AuditContextService = require('../services/audit-context.service');
const { extractUser } = require('../middlewares/auth.middleware');
const {
  isSuperAdminRole,
  isTeknisRole,
  isStaffRole,
  resolveScopedWorkspaceContext,
  sendSafeError,
} = require('../utils/tenantScope');

const MAX_QUESTION_LENGTH = 1500;
const MAX_CONTEXT_LENGTH = 1000;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const SHORT_MONTH_NAMES_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

/**
 * Menentukan rentang bulan (default: bulan berjalan WIB) untuk laporan temuan 'NO'.
 */
const resolveMonthRange = (monthParam) => {
  const nowWib = new Date(Date.now() + WIB_OFFSET_MS);
  const currentKey = `${nowWib.getUTCFullYear()}-${String(nowWib.getUTCMonth() + 1).padStart(2, '0')}`;
  const raw = String(monthParam || '').trim();
  const key = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : currentKey;

  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7));
  const start = new Date(`${key}-01T00:00:00+07:00`);

  const nextIndex = new Date(Date.UTC(year, month, 1));
  const nextKey = `${nextIndex.getUTCFullYear()}-${String(nextIndex.getUTCMonth() + 1).padStart(2, '0')}`;
  const end = new Date(`${nextKey}-01T00:00:00+07:00`);

  return { key, label: `${MONTH_NAMES_ID[month - 1]} ${year}`, start, end };
};

const MONTH_INDEX_BY_WORD = (() => {
  const map = {};
  MONTH_NAMES_ID.forEach((name, index) => {
    map[name.toLowerCase()] = index + 1;
  });
  SHORT_MONTH_NAMES_ID.forEach((name, index) => {
    map[name.toLowerCase()] = index + 1;
  });
  Object.assign(map, { agt: 8, sept: 9, des: 12, nop: 11 });
  return map;
})();

// Kata yang tidak dipakai untuk mencocokkan nama toko dari pertanyaan user
const STORE_STOPWORDS = new Set([
  'toko', 'cabang', 'outlet', 'store', 'kota', 'kec', 'kel', 'jalan', 'jl', 'dan', 'untuk',
  'bulan', 'temuan', 'laporan', 'data', 'semua', 'seluruh', 'periode', 'tanggal', 'dari',
  'yang', 'dengan', 'pada', 'ini', 'saja', 'tolong', 'minta', 'tampilkan', 'buatkan', 'pdf',
  'checklist', 'audit', 'no', 'tidak', 'sesuai', 'ketidaksesuaian', 'rekap', 'dokumentasi',
]);

/** Normalisasi teks untuk pencocokan nama toko. */
const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Ambil daftar kunci bulan (YYYY-MM) yang disebut dalam pertanyaan user. */
const parseMonthKeysFromText = (text) => {
  const raw = normalizeText(text);
  if (!raw) return [];

  const nowWib = new Date(Date.now() + WIB_OFFSET_MS);
  const yearMatch = raw.match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : nowWib.getUTCFullYear();

  const found = [];
  Object.entries(MONTH_INDEX_BY_WORD).forEach(([word, monthIndex]) => {
    const position = raw.search(new RegExp(`(^|\\s)${word}(\\s|$)`));
    if (position >= 0) found.push({ monthIndex, position });
  });
  found.sort((a, b) => a.position - b.position);

  const keys = [];
  found.forEach(({ monthIndex }) => {
    const key = `${year}-${String(monthIndex).padStart(2, '0')}`;
    if (!keys.includes(key)) keys.push(key);
  });
  return keys;
};

/** Cari nama toko yang disebut dalam pertanyaan user dari daftar toko workspace. */
const matchStoreNamesFromText = (text, stores) => {
  const questionWords = new Set(
    normalizeText(text)
      .split(' ')
      .filter((word) => word.length > 2 && !STORE_STOPWORDS.has(word))
  );
  if (!questionWords.size || !Array.isArray(stores) || stores.length === 0) return [];

  const scored = [];
  for (const store of stores) {
    const nameWords = Array.from(
      new Set(
        normalizeText(store.store_name)
          .split(' ')
          .filter((word) => word.length > 2 && !STORE_STOPWORDS.has(word))
      )
    );
    if (!nameWords.length) continue;

    const hits = nameWords.filter((word) => questionWords.has(word)).length;
    const need = Math.min(2, nameWords.length);
    if (hits < need) continue;

    scored.push({ name: store.store_name, hits, ratio: hits / nameWords.length });
  }

  if (!scored.length) return [];
  scored.sort((a, b) => b.ratio - a.ratio || b.hits - a.hits);

  const exact = scored.filter((item) => item.ratio === 1);
  if (exact.length >= 2) return exact.map((item) => item.name);

  const top = scored[0];
  const runnerUp = scored[1];
  if (runnerUp && runnerUp.ratio === top.ratio && runnerUp.hits === top.hits) return [];
  return [top.name];
};

/**
 * Format tanggal & jam ke WIB dari nilai timestamp database.
 */
const formatWibDateTime = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return { date: '-', time: '-' };

  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const day = String(wib.getUTCDate()).padStart(2, '0');
  const monthName = SHORT_MONTH_NAMES_ID[wib.getUTCMonth()];
  const hour = String(wib.getUTCHours()).padStart(2, '0');
  const minute = String(wib.getUTCMinutes()).padStart(2, '0');

  return {
    date: `${day} ${monthName} ${wib.getUTCFullYear()}`,
    time: `${hour}:${minute} WIB`,
  };
};

/**
 * Self-healing: Buat tabel ai_chat_session jika belum ada
 * Dilengkapi kolom user_role untuk isolasi penuh Super Admin, Admin, dan Divisi Teknis
 */
const ensureAIChatTable = async () => {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS ai_chat_session (
        session_id BIGSERIAL PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        user_email VARCHAR(255),
        user_role VARCHAR(100),
        workspace_id VARCHAR(100),
        title VARCHAR(255) DEFAULT 'Percakapan Baru',
        messages JSONB DEFAULT '[]'::jsonb,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      ALTER TABLE ai_chat_session ADD COLUMN IF NOT EXISTS user_role VARCHAR(100);
      CREATE INDEX IF NOT EXISTS idx_ai_chat_session_user ON ai_chat_session(user_id, is_active);
      CREATE INDEX IF NOT EXISTS idx_ai_chat_session_email ON ai_chat_session(user_email, is_active);
      CREATE INDEX IF NOT EXISTS idx_ai_chat_session_user_ws ON ai_chat_session(user_id, workspace_id, is_active);
    `);
  } catch (err) {
    console.warn('⚠️ [ensureAIChatTable]:', err.message);
  }
};

ensureAIChatTable();

/**
 * Resolusi Identitas Pengguna Terisolasi secara KETAT dari req.user (JWT terverifikasi).
 * Menjamin data chat TIDAK BISA dipalsukan lewat header x-user-id/email/role.
 */
const resolveCanonicalUser = async (req) => {
  const authUser = req.user || (await extractUser(req));
  if (!authUser || !authUser.rawId) {
    return null;
  }

  let prefix = 'admin';
  if (isSuperAdminRole(authUser)) {
    prefix = 'superadmin';
  } else if (isTeknisRole(authUser)) {
    prefix = 'teknis';
  } else if (isStaffRole(authUser)) {
    prefix = 'staff';
  }

  return {
    canonicalId: `${prefix}:${authUser.rawId}`,
    rawId: String(authUser.rawId),
    email: authUser.email ? authUser.email.toLowerCase().trim() : null,
    role: authUser.role || 'Admin',
    workspaceId: authUser.workspaceId ? String(authUser.workspaceId) : null,
    fullName: authUser.fullName || 'Pengguna',
    _authUser: authUser,
  };
};

const getSuggestionsForRole = (role) => {
  const roleLower = String(role || '').toLowerCase();
  if (roleLower === 'super admin') {
    return [
      'Berikan ringkasan eksekutif skor kepatuhan seluruh cabang di workspace ini',
      'Cabang mana yang paling sering memiliki temuan NO atau melewatkan audit?',
      'Buatkan draft memo evaluasi untuk Admin dan Store Manager dari temuan terbaru',
    ];
  }
  if (roleLower.includes('teknis')) {
    return [
      'Tampilkan ringkasan jadwal audit dan status laporan di workspace sandbox',
      'Apa saja temuan jawaban NO terbaru pada data pengujian sistem?',
      'Template checklist apa saja yang tersedia beserta jumlah butirnya?',
    ];
  }
  return [
    "Buatkan draft memo tindak lanjut (CAPA) dari temuan 'NO' terbaru",
    'Cabang mana yang paling patuh dan cabang mana yang paling sering melewatkan audit?',
    'Ringkas daftar template checklist yang aktif dan jumlah butir pemeriksaannya',
  ];
};

const resolveAIWorkspaceScope = async (req, user) => {
  const requestedWsId =
    req.body?.workspaceId || req.query?.workspaceId || req.headers?.['x-workspace-id'];
  const scope = await resolveScopedWorkspaceContext(user._authUser || user, requestedWsId);
  if (!scope.ok) {
    return { ok: false, status: scope.status, message: scope.message };
  }
  const normalizedRequestedWs = String(requestedWsId || '').trim();
  const sessionWorkspaceKey =
    normalizedRequestedWs === 'all'
      ? 'all'
      : scope.targetWorkspaceId
      ? scope.targetWorkspaceId.toString()
      : null;

  return {
    ok: true,
    sessionWorkspaceKey,
    scopedUser: {
      ...user,
      workspaceId: scope.targetWorkspaceId
        ? scope.targetWorkspaceId.toString()
        : sessionWorkspaceKey === 'all'
        ? null
        : user.workspaceId,
      workspaceIds: scope.workspaceIds,
    },
  };
};

const buildUserPromptContext = (user, context) =>
  [
    `Identitas Pengguna yang Bertanya:`,
    `- Nama: ${user.fullName}`,
    `- Peran (Role): ${user.role}`,
    user.workspaceId ? `- Workspace ID: ${user.workspaceId}` : null,
    context ? `\nKonteks Tambahan Lapangan:\n${context}` : null,
  ]
    .filter(Boolean)
    .join('\n');

const validateAIQuestionRequest = (reqBody = {}) => {
  const { question, context } = reqBody;
  if (!question || typeof question !== 'string' || !question.trim()) {
    return {
      ok: false,
      status: 400,
      message: 'Parameter "question" wajib diisi dan berupa teks.',
    };
  }
  const cleanQuestion = question.trim();
  if (cleanQuestion.length > MAX_QUESTION_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Pertanyaan maksimal ${MAX_QUESTION_LENGTH} karakter (saat ini ${cleanQuestion.length} karakter).`,
    };
  }
  const cleanContext =
    typeof context === 'string' && context.trim()
      ? context.trim().slice(0, MAX_CONTEXT_LENGTH)
      : '';
  return { ok: true, cleanQuestion, cleanContext };
};

const parseSessionMessages = (sessionRow) => {
  if (!sessionRow || !sessionRow.messages) return [];
  try {
    const parsed =
      typeof sessionRow.messages === 'string'
        ? JSON.parse(sessionRow.messages)
        : sessionRow.messages;
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
};

const findActiveSessionRow = async (user, sessionWorkspaceKey = null) => {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT session_id, user_id, user_email, user_role, workspace_id, title, messages, created_at, updated_at
     FROM ai_chat_session
     WHERE is_active = TRUE
       AND (
         user_id = $1
         OR (user_email = $2 AND user_email IS NOT NULL AND user_email != '')
       )
       AND (
         workspace_id IS NOT DISTINCT FROM $3::text
         OR ($3::text IS NOT NULL AND workspace_id IS NULL AND COALESCE(user_role, '') != 'Super Admin')
       )
     ORDER BY session_id DESC
     LIMIT 1`,
    user.canonicalId,
    user.email || '___NO_EMAIL___',
    sessionWorkspaceKey ?? null
  );
  return rows && rows.length > 0 ? rows[0] : null;
};

const persistChatExchange = async (
  user,
  cleanQuestion,
  answer,
  sessionWorkspaceKey = undefined
) => {
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const qLower = cleanQuestion.toLowerCase();
  const userMessage = {
    id: `user-${Date.now()}`,
    sender: 'user',
    senderName: user.fullName || 'Anda',
    timestamp: timeStr,
    content: cleanQuestion,
  };

  const aiMessage = {
    id: `ai-${Date.now() + 1}`,
    sender: 'assistant',
    senderName: 'Audit Pro Assistant',
    timestamp: timeStr,
    isDraft:
      qLower.includes('draft') ||
      qLower.includes('memo') ||
      qLower.includes('capa'),
    content: answer,
    suggestions: getSuggestionsForRole(user.role),
  };

  const targetWorkspaceId =
    sessionWorkspaceKey !== undefined
      ? sessionWorkspaceKey
      : user.workspaceId
      ? user.workspaceId.toString()
      : null;

  try {
    const currentSession = await findActiveSessionRow(user, targetWorkspaceId);

    if (currentSession) {
      const currentMessages = parseSessionMessages(currentSession);
      const updatedMessages = [...currentMessages, userMessage, aiMessage];
      const newTitle =
        currentSession.title && currentSession.title !== 'Percakapan Baru'
          ? currentSession.title
          : cleanQuestion.slice(0, 45);

      await prisma.$executeRawUnsafe(
        `UPDATE ai_chat_session
         SET messages = $1::jsonb, title = $2, user_id = $3, user_email = $4, user_role = $5, workspace_id = $6, updated_at = NOW()
         WHERE session_id = $7`,
        JSON.stringify(updatedMessages),
        newTitle,
        user.canonicalId,
        user.email,
        user.role,
        targetWorkspaceId,
        currentSession.session_id
      );
    } else {
      const initialMessages = [userMessage, aiMessage];
      const initialTitle = cleanQuestion.slice(0, 45);

      await prisma.$executeRawUnsafe(
        `INSERT INTO ai_chat_session (user_id, user_email, user_role, workspace_id, title, messages, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE, NOW(), NOW())`,
        user.canonicalId,
        user.email,
        user.role,
        targetWorkspaceId,
        initialTitle,
        JSON.stringify(initialMessages)
      );
    }
  } catch (dbErr) {
    console.warn('⚠️ Gagal menyimpan riwayat chat ke DB:', dbErr.message);
  }

  return { userMessage, aiMessage };
};

const AIController = {
  /**
   * GET /api/ai/session
   */
  async getActiveSession(req, res) {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      await ensureAIChatTable();
      const user = await resolveCanonicalUser(req);
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
      }

      const wsScope = await resolveAIWorkspaceScope(req, user);
      if (!wsScope.ok) {
        return res.status(wsScope.status).json({ status: 'error', message: wsScope.message });
      }
      const { scopedUser, sessionWorkspaceKey } = wsScope;
      const session = await findActiveSessionRow(scopedUser, sessionWorkspaceKey);

      if (session) {
        const messages = parseSessionMessages(session);

        return res.status(200).json({
          status: 'success',
          data: {
            sessionId: session.session_id.toString(),
            userId: session.user_id,
            userRole: session.user_role || user.role,
            workspaceId: session.workspace_id || sessionWorkspaceKey,
            title: session.title,
            messages,
            updatedAt: session.updated_at,
          },
        });
      }

      return res.status(200).json({
        status: 'success',
        data: {
          sessionId: null,
          userId: user.canonicalId,
          userRole: user.role,
          workspaceId: sessionWorkspaceKey,
          title: 'Percakapan Baru',
          messages: [],
        },
      });
    } catch (error) {
      return sendSafeError(res, error, 'Gagal memuat sesi chat aktif AI.');
    }
  },

  /**
   * POST /api/ai/ask
   */
  async handleAskAI(req, res) {
    try {
      await ensureAIChatTable();
      const user = await resolveCanonicalUser(req);
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
      }

      const validation = validateAIQuestionRequest(req.body);
      if (!validation.ok) {
        return res.status(validation.status).json({
          status: 'error',
          message: validation.message,
        });
      }
      const { cleanQuestion, cleanContext } = validation;

      const wsScope = await resolveAIWorkspaceScope(req, user);
      if (!wsScope.ok) {
        return res.status(wsScope.status).json({ status: 'error', message: wsScope.message });
      }
      const { scopedUser, sessionWorkspaceKey } = wsScope;
      const userContext = buildUserPromptContext(scopedUser, cleanContext);
      const activeSession = await findActiveSessionRow(scopedUser, sessionWorkspaceKey);
      const history = parseSessionMessages(activeSession);

      // 1. Dapatkan jawaban cerdas dari AI Service (Gemini / Ollama / Fallback)
      const answer = await AIService.askAI(cleanQuestion, userContext, scopedUser, { history });
      const { userMessage, aiMessage } = await persistChatExchange(
        scopedUser,
        cleanQuestion,
        answer,
        sessionWorkspaceKey
      );

      return res.status(200).json({
        status: 'success',
        data: {
          answer,
          userMessage,
          aiMessage,
          user: {
            id: user.canonicalId,
            role: user.role,
          },
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      return sendSafeError(res, error, 'Terjadi kesalahan pada server saat memproses pertanyaan AI.');
    }
  },

  /**
   * POST /api/ai/ask-stream
   * Streaming SSE realtime (seperti ChatGPT) tanpa mengubah endpoint /api/ai/ask yang sudah ada
   */
  async handleAskAIStream(req, res) {
    const abortController = new AbortController();
    let streamedAnswer = '';
    let hasPersisted = false;
    let scopedUser = null;
    let sessionWorkspaceKey = null;
    let cleanQuestion = '';

    const persistPartialIfAborted = async () => {
      if (hasPersisted || !scopedUser || !cleanQuestion) return;
      const rawPartial = streamedAnswer.trim();
      if (!rawPartial) return;
      hasPersisted = true;
      const cleanedPartial =
        typeof AIService._sanitizeOutput === 'function'
          ? AIService._sanitizeOutput(rawPartial)
          : rawPartial;
      if (!cleanedPartial) return;
      await persistChatExchange(scopedUser, cleanQuestion, cleanedPartial, sessionWorkspaceKey);
    };

    try {
      await ensureAIChatTable();
      const user = await resolveCanonicalUser(req);
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
      }

      const validation = validateAIQuestionRequest(req.body);
      if (!validation.ok) {
        return res.status(validation.status).json({
          status: 'error',
          message: validation.message,
        });
      }
      cleanQuestion = validation.cleanQuestion;

      const wsScope = await resolveAIWorkspaceScope(req, user);
      if (!wsScope.ok) {
        return res.status(wsScope.status).json({ status: 'error', message: wsScope.message });
      }
      scopedUser = wsScope.scopedUser;
      sessionWorkspaceKey = wsScope.sessionWorkspaceKey;

      const userContext = buildUserPromptContext(scopedUser, validation.cleanContext);
      const activeSession = await findActiveSessionRow(scopedUser, sessionWorkspaceKey);
      const history = parseSessionMessages(activeSession);

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }

      const sendEvent = (payload) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      res.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      sendEvent({ type: 'start', timestamp: new Date().toISOString() });

      const answer = await AIService.askAIStream(cleanQuestion, userContext, scopedUser, {
        signal: abortController.signal,
        history,
        onChunk: (chunk) => {
          streamedAnswer += chunk;
          sendEvent({ type: 'chunk', text: chunk });
        },
      });

      if (abortController.signal.aborted || res.writableEnded) {
        await persistPartialIfAborted();
        if (!res.writableEnded) res.end();
        return;
      }

      hasPersisted = true;
      const { userMessage, aiMessage } = await persistChatExchange(
        scopedUser,
        cleanQuestion,
        answer,
        sessionWorkspaceKey
      );

      sendEvent({
        type: 'done',
        answer,
        userMessage,
        aiMessage,
        user: {
          id: user.canonicalId,
          role: user.role,
        },
        timestamp: new Date().toISOString(),
      });
      return res.end();
    } catch (error) {
      if (error?.name === 'AbortError' || abortController.signal.aborted) {
        await persistPartialIfAborted();
        if (!res.writableEnded) res.end();
        return;
      }
      console.error('❌ [handleAskAIStream Error]:', error);
      if (!res.headersSent) {
        return sendSafeError(res, error, 'Terjadi kesalahan pada server saat streaming AI.');
      }
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'error', message: 'Terjadi kesalahan saat memproses respon AI.' })}\n\n`);
        res.end();
      }
    }
  },

  /**
   * GET /api/ai/no-findings-report?month=YYYY-MM
   * Menarik semua temuan jawaban 'NO' lalu mengelompokkannya per nama toko
   * untuk diekspor menjadi satu PDF.
   * Tanpa bulan di pertanyaan = temuan terbaru semua periode (sama dengan konteks chat AI).
   */
  async getNoFindingsReport(req, res) {
    try {
      const user = await resolveCanonicalUser(req);
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
      }

      const wsScope = await resolveAIWorkspaceScope(req, user);
      if (!wsScope.ok) {
        return res.status(wsScope.status).json({ status: 'error', message: wsScope.message });
      }

      const wsIds = Array.isArray(wsScope.scopedUser.workspaceIds)
        ? wsScope.scopedUser.workspaceIds
        : [];

      // Lingkup laporan mengikuti permintaan di chat: bulan & nama toko yang disebut user
      const queryText = String(req.query?.query || req.query?.q || '')
        .trim()
        .slice(0, 500);
      const explicitMonthKeys = String(req.query?.months || req.query?.month || '')
        .split(',')
        .map((value) => value.trim())
        .filter((value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
      const monthKeys =
        explicitMonthKeys.length > 0
          ? Array.from(new Set(explicitMonthKeys))
          : parseMonthKeysFromText(queryText);

      // Tidak ada bulan disebut di pertanyaan = ikuti chat AI: ambil temuan terbaru tanpa batas bulan
      const monthRanges = monthKeys
        .map((key) => resolveMonthRange(key))
        .sort((a, b) => a.start.getTime() - b.start.getTime());
      const hasMonthFilter = monthRanges.length > 0;

      const start = hasMonthFilter ? new Date(monthRanges[0].start.getTime()) : null;
      const end = hasMonthFilter
        ? new Date(monthRanges[monthRanges.length - 1].end.getTime())
        : null;
      const periodLabel = hasMonthFilter
        ? monthRanges.map((item) => item.label).join(' & ')
        : 'Semua periode';
      const monthKeyList = monthRanges.map((item) => item.key);

      // Filter toko: dari parameter eksplisit atau nama toko yang disebut di pertanyaan
      const explicitStores = String(req.query?.stores || req.query?.store || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);

      let storeFilters = explicitStores;
      if (storeFilters.length === 0 && queryText && wsIds.length > 0) {
        const storeRows = await prisma.store.findMany({
          where: { workspace_id: { in: wsIds } },
          select: { store_name: true },
          take: 2000,
        });
        storeFilters = matchStoreNamesFromText(queryText, storeRows);
      }

      const emptyPayload = {
        month: monthKeyList[0] || null,
        monthLabel: periodLabel,
        months: monthKeyList,
        periodLabel,
        stores: storeFilters,
        generatedAt: new Date().toISOString(),
        totalFindings: 0,
        totalStores: 0,
        groups: [],
      };

      if (wsIds.length === 0) {
        return res.status(200).json({ status: 'success', data: emptyPayload });
      }

      const storeScope = storeFilters.length
        ? {
            workspace_id: { in: wsIds },
            OR: storeFilters.map((name) => ({ store_name: { contains: name, mode: 'insensitive' } })),
          }
        : { workspace_id: { in: wsIds } };

      const answers = await prisma.checklist_answer.findMany({
        where: {
          answer: { in: ['no', 'NO', 'No'] },
          ...(hasMonthFilter ? { answered_at: { gte: start, lt: end } } : {}),
          checklist_report: {
            schedule: {
              store: storeScope,
            },
          },
        },
        include: {
          checklist_report: {
            select: {
              report_id: true,
              completed_at: true,
              schedule: {
                select: {
                  title: true,
                  start_time: true,
                  end_time: true,
                  store: { select: { store_name: true, city: true } },
                },
              },
              staff: { select: { name: true } },
            },
          },
          template_task: {
            select: {
              task_description: true,
              is_photo_required: true,
              priority: true,
              template_category: { select: { category_name: true } },
            },
          },
          attachment: {
            select: { attachment_id: true, file_type: true, caption: true },
            take: 1,
          },
        },
        orderBy: { answered_at: hasMonthFilter ? 'asc' : 'desc' },
        take: 500,
      });

      const groupMap = new Map();
      // Tanpa filter bulan data terbaru diambil menurun; balikkan agar urutan di PDF tetap kronologis.
      const orderedAnswers = hasMonthFilter ? answers : [...answers].reverse();

      for (const ans of orderedAnswers) {
        const report = ans.checklist_report || {};
        const schedule = report.schedule || {};
        const store = schedule.store || {};
        const storeName = store.store_name || 'Toko Tidak Diketahui';
        const task = ans.template_task || {};
        const isPhotoRequired = Boolean(task.is_photo_required);
        const priorityCode = isPhotoRequired || task.priority === 'High' ? 'High' : 'Low';
        const photo = Array.isArray(ans.attachment) && ans.attachment.length > 0 ? ans.attachment[0] : null;
        const { date, time } = formatWibDateTime(ans.answered_at || report.completed_at);

        if (!groupMap.has(storeName)) {
          groupMap.set(storeName, {
            storeName,
            storeCity: store.city || '-',
            totalFindings: 0,
            items: [],
          });
        }

        const group = groupMap.get(storeName);
        group.items.push({
          id: `finding-${ans.answer_id.toString()}`,
          date,
          time,
          scheduleTitle: schedule.title || '-',
          task: task.task_description || 'Butir checklist',
          category: task.template_category?.category_name || 'Operasional Toko',
          priority: priorityCode === 'High' ? 'Tinggi' : 'Rendah',
          priorityCode,
          note: ans.comment || '',
          staffName: report.staff?.name || '-',
          photoUrl: photo ? `/api/attachments/${photo.attachment_id.toString()}/image` : '',
          photoCaption: photo?.caption || '',
        });
        group.totalFindings += 1;
      }

      const groups = Array.from(groupMap.values()).sort((a, b) =>
        a.storeName.localeCompare(b.storeName, 'id')
      );

      return res.status(200).json({
        status: 'success',
        data: {
          month: monthKeyList[0] || null,
          monthLabel: periodLabel,
          months: monthKeyList,
          periodLabel,
          stores: groups.map((group) => group.storeName),
          generatedAt: new Date().toISOString(),
          totalFindings: answers.length,
          totalStores: groups.length,
          groups,
        },
      });
    } catch (error) {
      return sendSafeError(res, error, 'Gagal mengambil laporan temuan NO.');
    }
  },

  /**
   * POST /api/ai/reset
   */
  async handleResetSession(req, res) {
    try {
      await ensureAIChatTable();
      const user = await resolveCanonicalUser(req);
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
      }

      const wsScope = await resolveAIWorkspaceScope(req, user);
      if (!wsScope.ok) {
        return res.status(wsScope.status).json({ status: 'error', message: wsScope.message });
      }
      const { scopedUser, sessionWorkspaceKey } = wsScope;

      await prisma.$executeRawUnsafe(
        `UPDATE ai_chat_session
         SET is_active = FALSE, updated_at = NOW()
         WHERE is_active = TRUE
           AND (
             user_id = $1
             OR (user_email = $2 AND user_email IS NOT NULL AND user_email != '')
           )
           AND (
             workspace_id IS NOT DISTINCT FROM $3::text
             OR ($3::text IS NOT NULL AND workspace_id IS NULL AND COALESCE(user_role, '') != 'Super Admin')
           )`,
        scopedUser.canonicalId,
        scopedUser.email || '___NO_EMAIL___',
        sessionWorkspaceKey ?? null
      );

      return res.status(200).json({
        status: 'success',
        message: 'Sesi tanya jawab AI telah diatur ulang. Obrolan lama tersimpan aman dalam arsip.',
      });
    } catch (error) {
      return sendSafeError(res, error, 'Gagal mengatur ulang sesi chat AI.');
    }
  },
};

module.exports = AIController;
