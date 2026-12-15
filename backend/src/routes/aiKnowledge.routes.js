const express = require('express');
const router = express.Router();
const AIKnowledgeController = require('../controllers/aiKnowledge.controller');
const { requireAuth, requireRole } = require('../middlewares/auth.middleware');

// Hanya Divisi Teknis (dan Super Admin) yang boleh mengubah aturan & pengetahuan AI
router.use(requireAuth, requireRole('Divisi Teknis', 'Teknis', 'Super Admin'));

router.get('/', AIKnowledgeController.listEntries);
router.get('/preview', AIKnowledgeController.previewPrompt);
router.post('/', AIKnowledgeController.createEntry);
router.post('/restore-defaults', AIKnowledgeController.restoreDefaults);
router.put('/:id', AIKnowledgeController.updateEntry);
router.patch('/:id/status', AIKnowledgeController.toggleEntry);
router.delete('/:id', AIKnowledgeController.deleteEntry);

module.exports = router;
