const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { requireAuth, requireRole } = require('../middlewares/auth.middleware');
const { requireActiveSubscription } = require('../middlewares/subscriptionGuard.middleware');

router.use(requireAuth, requireRole('Super Admin', 'Divisi Teknis', 'Teknis'));

// Admin Routes
router.get('/', adminController.getAllAdmins);
router.get('/:id', adminController.getAdminById);
router.post('/', requireActiveSubscription(), adminController.createAdmin);
router.put('/:id', requireActiveSubscription({ allowDeactivate: true }), adminController.updateAdmin);
router.delete('/:id', requireActiveSubscription({ allowDeactivate: true }), adminController.deleteAdmin);

module.exports = router;
