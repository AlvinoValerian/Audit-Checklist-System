const prisma = require('../config/prisma');

/**
 * Menentukan status langganan efektif Super Admin berdasarkan flag bebas bayar,
 * paket aktif, status pembayaran di DB, dan perbandingan expiry_date terhadap waktu sekarang.
 */
function resolveSuperAdminSubscription(sa) {
  if (!sa) {
    return {
      noPaymentRequired: false,
      isDateExpired: false,
      isExpired: false,
      isFreeTier: false,
      isDemo: false,
      hasUsedDemo: false,
      isPendingDemoApproval: false,
      isDemoRejected: false,
      hasPaidBefore: false,
      canClaimFreeTier: false,
      paymentStatus: 'Menunggu Bayar',
      isPaid: false,
      billingCycle: 'Bulanan',
    };
  }

  const normalizedPkg = String(sa.payment_package || '').trim().toLowerCase();
  const isFreeTier =
    normalizedPkg === 'free tier' || normalizedPkg.includes('free tier');
  const isDemo =
    normalizedPkg === 'demo' ||
    normalizedPkg.includes('demo 7 hari') ||
    normalizedPkg.includes('demo');

  let billingCycle = isDemo || isFreeTier ? '7 Hari' : 'Bulanan';
  if (!isDemo && !isFreeTier && sa.paid_at && sa.expiry_date) {
    const diffMs = new Date(sa.expiry_date).getTime() - new Date(sa.paid_at).getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    billingCycle = diffDays > 60 ? 'Tahunan' : 'Bulanan';
  }

  const noPaymentRequired =
    sa.requires_payment === false ||
    sa.payment_status === 'Tidak Perlu Bayar' ||
    sa.email === 'teknis.internal@auditcorp.system' ||
    sa.created_by_teknis === true;

  const rawStatus = sa.payment_status || 'Menunggu Bayar';
  const expiryMs = sa.expiry_date ? new Date(sa.expiry_date).getTime() : NaN;
  const isDateExpired = Number.isFinite(expiryMs) && expiryMs <= Date.now();
  const hasPaidBefore = Boolean(sa.paid_at);

  const isExpired =
    !noPaymentRequired &&
    (rawStatus === 'Kadaluarsa' ||
      (isDateExpired && (rawStatus === 'Lunas' || hasPaidBefore)));

  const paymentStatus = noPaymentRequired
    ? 'Tidak Perlu Bayar'
    : isExpired
      ? 'Kadaluarsa'
      : rawStatus;

  const isPendingDemoApproval = !noPaymentRequired && paymentStatus === 'Menunggu ACC Demo';
  const isDemoRejected = !noPaymentRequired && paymentStatus === 'Demo Ditolak';
  const hasUsedDemo = Boolean(sa.has_used_demo || isDemo);

  const isPaid = noPaymentRequired || (!isExpired && rawStatus === 'Lunas');

  // Free Tier (7 hari) tersedia 1x setiap akhir siklus paket berbayar (Bulanan/Tahunan) yang telah kadaluarsa.
  // Tidak diberikan setelah Demo 7 Hari berakhir tanpa pembayaran paket berbayar.
  const canClaimFreeTier =
    !noPaymentRequired &&
    isExpired &&
    hasPaidBefore &&
    !isFreeTier &&
    !isDemo;

  return {
    noPaymentRequired,
    isDateExpired,
    isExpired,
    isFreeTier,
    isDemo,
    hasUsedDemo,
    isPendingDemoApproval,
    isDemoRejected,
    hasPaidBefore,
    canClaimFreeTier,
    paymentStatus,
    isPaid,
    billingCycle,
  };
}

/**
 * Menyinkronkan baris super_admin yang masa aktifnya sudah melewati expiry_date
 * agar payment_status di PostgreSQL ikut berubah menjadi 'Kadaluarsa'.
 */
async function syncExpiredSuperAdmins(records) {
  const list = Array.isArray(records) ? records : records ? [records] : [];
  const expiredIds = [];

  for (const sa of list) {
    if (!sa || sa.super_admin_id === undefined || sa.super_admin_id === null) continue;
    const sub = resolveSuperAdminSubscription(sa);
    if (!sub.noPaymentRequired && sa.payment_status === 'Lunas' && sub.isDateExpired) {
      expiredIds.push(sa.super_admin_id);
      sa.payment_status = 'Kadaluarsa';
    }
  }

  if (expiredIds.length === 0) return 0;

  try {
    const result = await prisma.super_admin.updateMany({
      where: {
        super_admin_id: { in: expiredIds },
        payment_status: 'Lunas',
      },
      data: {
        payment_status: 'Kadaluarsa',
        updated_at: new Date(),
      },
    });
    return result.count || 0;
  } catch (err) {
    console.warn('⚠️ [syncExpiredSuperAdmins]:', err.message);
    return 0;
  }
}

module.exports = {
  resolveSuperAdminSubscription,
  syncExpiredSuperAdmins,
};
