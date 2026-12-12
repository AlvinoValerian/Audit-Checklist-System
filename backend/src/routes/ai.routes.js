const express = require('express');
const router = express.Router();
const AIController = require('../controllers/ai.controller');
const { requireAuth, requireRole } = require('../middlewares/auth.middleware');
const { requireActiveSubscription } = require('../middlewares/subscriptionGuard.middleware');

router.use(
  requireAuth,
  requireRole('Super Admin', 'Admin', 'Area Admin', 'Divisi Teknis', 'Teknis'),
  requireActiveSubscription({ requireAiAccess: true })
);

// Route untuk mengambil sesi chat aktif pengguna
router.get('/session', AIController.getActiveSession);

// Route untuk mengirim pertanyaan ke AI
router.post('/ask', AIController.handleAskAI);

// Route SSE streaming realtime untuk pengalaman ketikan bertahap
router.post('/ask-stream', AIController.handleAskAIStream);

// Route untuk mereset sesi chat (arsip sesi lama dan mulai baru)
router.post('/reset', AIController.handleResetSession);

// Route data temuan 'NO' per bulan (default bulan ini) yang dikelompokkan per toko
router.get('/no-findings-report', AIController.getNoFindingsReport);

module.exports = router;
