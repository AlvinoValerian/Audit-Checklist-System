const prisma = require('../config/prisma');
const { isTeknisUser } = require('../utils/teknisScope');
const { isSuperAdminRole } = require('../utils/tenantScope');
const {
  getTenantQuotaSnapshot,
  resolveTenantSuperAdminId,
  isAiEnabledForQuotaSnapshot,
} = require('../utils/planLimits');

/**
 * Middleware penjaga status langganan & kuota paket pada endpoint mutasi operasional.
 * - Divisi Teknis otomatis melewati pembatasan.
 * - Penonaktifan data (status inactive / DELETE) tetap diizinkan saat allowDeactivate=true
 *   agar tenant yang over-quota tetap bisa menonaktifkan kelebihan cabang.
 */
function requireActiveSubscription(options = {}) {
  const { blockWhenOverQuota = false, allowDeactivate = false, requireAiAccess = false } = options;

  return async (req, res, next) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({
          success: false,
          status: 'error',
          message: 'Autentikasi diperlukan.',
        });
      }

      if (isTeknisUser(user)) {
        return next();
      }

      if (allowDeactivate) {
        if (req.method === 'DELETE') {
          return next();
        }
        const reqStatus = req.body?.status;
        if (
          (req.method === 'PUT' || req.method === 'PATCH') &&
          (reqStatus === 'Nonaktif' || reqStatus === 'inactive')
        ) {
          return next();
        }
      }

      const explicitWsId =
        req.body?.workspaceId || req.headers['x-workspace-id'] || req.query?.workspaceId || null;
      const saId = await resolveTenantSuperAdminId(user, explicitWsId);

      if (!saId) {
        return next();
      }

      const snapshot = await getTenantQuotaSnapshot(prisma, saId, { syncExpired: true });
      if (!snapshot) {
        return next();
      }

      req.tenantQuota = snapshot;
      const { subscription, plan, usage } = snapshot;

      if (!subscription.isPaid) {
        const isSa = isSuperAdminRole(user);
        let code = 'SUBSCRIPTION_INACTIVE';
        let message = isSa
          ? 'Akun Anda belum memiliki paket aktif. Silakan selesaikan pembayaran atau ajukan Demo 7 Hari terlebih dahulu.'
          : 'Akun perusahaan Anda belum memiliki paket langganan aktif. Hubungi Super Admin/Owner Anda.';

        if (subscription.isPendingDemoApproval) {
          code = 'DEMO_PENDING_APPROVAL';
          message = isSa
            ? 'Pengajuan Demo 7 Hari Anda masih menunggu persetujuan Divisi Teknis.'
            : 'Akun perusahaan sedang menunggu persetujuan Demo 7 Hari dari Divisi Teknis.';
        } else if (subscription.isDemoRejected) {
          code = 'DEMO_REJECTED';
          message = isSa
            ? 'Pengajuan Demo 7 Hari sebelumnya tidak disetujui. Silakan berlangganan paket berbayar untuk melanjutkan.'
            : 'Pengajuan Demo 7 Hari perusahaan tidak disetujui. Hubungi Super Admin/Owner untuk berlangganan.';
        } else if (subscription.isExpired) {
          code = 'SUBSCRIPTION_EXPIRED';
          message = isSa
            ? 'Masa aktif paket langganan Anda telah berakhir (Kadaluarsa). Silakan perpanjang paket untuk melanjutkan operasional.'
            : 'Masa aktif langganan perusahaan Anda telah berakhir. Hubungi Super Admin/Owner untuk memperpanjang paket.';
        }

        return res.status(403).json({
          success: false,
          status: 'error',
          code,
          paymentStatus: subscription.paymentStatus,
          message,
        });
      }

      if (requireAiAccess && !isAiEnabledForQuotaSnapshot(snapshot)) {
        const isSa = isSuperAdminRole(user);
        const isTrial = subscription.isDemo || subscription.isFreeTier;
        const planLabel = isTrial ? (subscription.isDemo ? 'Demo 7 Hari' : 'Free Tier') : plan.displayName;
        const message = isSa
          ? `Fitur Tanya AI tidak tersedia pada paket ${planLabel}. Silakan upgrade ke Standard Plan atau Enterprise untuk menggunakan AI Audit Assistant.`
          : `Fitur Tanya AI tidak tersedia pada paket ${planLabel}. Hubungi Super Admin/Owner untuk upgrade ke Standard Plan atau Enterprise.`;

        return res.status(403).json({
          success: false,
          status: 'error',
          code: 'AI_PLAN_RESTRICTED',
          currentPlan: planLabel,
          paymentStatus: subscription.paymentStatus,
          message,
        });
      }

      if (blockWhenOverQuota && snapshot.isOverQuota) {
        const isSa = isSuperAdminRole(user);
        const message = isSa
          ? `Paket ${plan.displayName} maksimal ${usage.maxWorkspaces} workspace dan ${usage.maxStores} toko aktif (saat ini: ${usage.activeWorkspaces} workspace, ${usage.activeStores} toko aktif). Upgrade paket atau nonaktifkan kelebihan cabang untuk kembali membuat jadwal maupun cabang baru.`
          : `Operasional cabang melebihi batas paket ${plan.displayName} (${usage.activeWorkspaces}/${usage.maxWorkspaces} workspace, ${usage.activeStores}/${usage.maxStores} toko aktif). Pembuatan jadwal baru dibatasi hingga Super Admin/Owner melakukan upgrade atau menonaktifkan kelebihan cabang.`;

        return res.status(403).json({
          success: false,
          status: 'error',
          code: 'PLAN_OVER_QUOTA',
          currentPlan: plan.displayName,
          usage,
          message,
        });
      }

      return next();
    } catch (err) {
      console.error('❌ [subscriptionGuard Error]:', err);
      return res.status(500).json({
        success: false,
        status: 'error',
        message: 'Gagal memverifikasi status langganan akun.',
      });
    }
  };
}

module.exports = {
  requireActiveSubscription,
};
