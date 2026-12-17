const AIKnowledgeService = require('../services/aiKnowledge.service');
const { extractUser } = require('../middlewares/auth.middleware');
const { sendSafeError } = require('../utils/tenantScope');

const resolveActingUser = async (req) => {
  const user = req.user || (await extractUser(req));
  const label = user?.name || user?.email || user?.role || 'Divisi Teknis';
  return String(label).slice(0, 200);
};

/**
 * GET /api/ai-knowledge
 * Daftar aturan & pengetahuan AI yang dipakai sistem.
 */
const listEntries = async (req, res) => {
  try {
    await AIKnowledgeService.seedDefaults(await resolveActingUser(req));
    const entries = await AIKnowledgeService.listEntries();
    return res.status(200).json({
      status: 'success',
      data: { entries, sections: ['rule', 'knowledge'] },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memuat aturan & pengetahuan AI.');
  }
};

/**
 * GET /api/ai-knowledge/preview
 * Teks aturan/pedoman yang akan disisipkan ke prompt AI.
 */
const previewPrompt = async (req, res) => {
  try {
    const block = await AIKnowledgeService.getPromptBlock();
    return res.status(200).json({
      status: 'success',
      data: {
        isDynamic: Boolean(block),
        rulesText: block?.rulesText || '',
        knowledgeText: block?.knowledgeText || '',
      },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal menyusun pratinjau prompt AI.');
  }
};

/**
 * POST /api/ai-knowledge
 */
const createEntry = async (req, res) => {
  try {
    const result = await AIKnowledgeService.createEntry(req.body, await resolveActingUser(req));
    if (result.error) {
      return res.status(400).json({ status: 'error', message: result.error });
    }
    return res.status(201).json({ status: 'success', data: result.entry });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal menambah aturan/pengetahuan AI.');
  }
};

/**
 * PUT /api/ai-knowledge/:id
 */
const updateEntry = async (req, res) => {
  try {
    const result = await AIKnowledgeService.updateEntry(
      req.params.id,
      req.body,
      await resolveActingUser(req)
    );
    if (result.error) {
      return res.status(400).json({ status: 'error', message: result.error });
    }
    if (result.notFound) {
      return res.status(404).json({ status: 'error', message: 'Entri tidak ditemukan.' });
    }
    return res.status(200).json({ status: 'success', data: result.entry });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memperbarui aturan/pengetahuan AI.');
  }
};

/**
 * PATCH /api/ai-knowledge/:id/status
 * Aktifkan / nonaktifkan satu entri tanpa mengubah isinya.
 */
const toggleEntry = async (req, res) => {
  try {
    const result = await AIKnowledgeService.toggleEntry(
      req.params.id,
      req.body?.isActive,
      await resolveActingUser(req)
    );
    if (result.error) {
      return res.status(400).json({ status: 'error', message: result.error });
    }
    if (result.notFound) {
      return res.status(404).json({ status: 'error', message: 'Entri tidak ditemukan.' });
    }
    return res.status(200).json({ status: 'success', data: result.entry });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal mengubah status aturan AI.');
  }
};

/**
 * DELETE /api/ai-knowledge/:id
 */
const deleteEntry = async (req, res) => {
  try {
    const result = await AIKnowledgeService.deleteEntry(req.params.id);
    if (result.error) {
      return res.status(400).json({ status: 'error', message: result.error });
    }
    if (!result.deleted) {
      return res.status(404).json({ status: 'error', message: 'Entri tidak ditemukan.' });
    }
    return res.status(200).json({ status: 'success', message: 'Entri dihapus.' });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal menghapus aturan/pengetahuan AI.');
  }
};

/**
 * POST /api/ai-knowledge/restore-defaults
 */
const restoreDefaults = async (req, res) => {
  try {
    const entries = await AIKnowledgeService.restoreDefaults(await resolveActingUser(req));
    return res.status(200).json({ status: 'success', data: { entries } });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memulihkan aturan default AI.');
  }
};

module.exports = {
  listEntries,
  previewPrompt,
  createEntry,
  updateEntry,
  toggleEntry,
  deleteEntry,
  restoreDefaults,
};
