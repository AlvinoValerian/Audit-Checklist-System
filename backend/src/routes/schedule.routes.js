const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/schedule.controller');
const { requireAuth, requireRole } = require('../middlewares/auth.middleware');
const { requireActiveSubscription } = require('../middlewares/subscriptionGuard.middleware');

router.use(requireAuth, requireRole('Super Admin', 'Admin', 'Area Admin', 'Divisi Teknis', 'Teknis'));

// GET /api/schedules - Daftar seluruh jadwal audit
router.get('/', scheduleController.getAllSchedules);

// GET /api/schedules/:id - Detail jadwal audit
router.get('/:id', scheduleController.getScheduleById);

// POST /api/schedules - Buat jadwal baru (single atau batch)
router.post('/', requireActiveSubscription({ blockWhenOverQuota: true }), scheduleController.createSchedule);

// PUT /api/schedules/:id - Update jadwal audit
router.put('/:id', requireActiveSubscription({ allowDeactivate: true }), scheduleController.updateSchedule);

// DELETE /api/schedules/:id - Hapus / Batalkan jadwal audit (soft delete default, ?permanent=true untuk hapus permanen)
router.delete('/:id', requireActiveSubscription({ allowDeactivate: true }), scheduleController.deleteSchedule);

module.exports = router;
