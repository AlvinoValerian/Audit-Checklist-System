const crypto = require('crypto');
const prisma = require('../config/prisma');

const SUBSCRIPTION_PLANS = {
  lite: { name: 'Lite Plan', monthly: 79000, yearly: 758400 },
  standard: { name: 'Standard Plan', monthly: 199000, yearly: 1910400 },
  enterprise: { name: 'Enterprise', monthly: 399000, yearly: 3830400 },
};

/**
 * Resolve canonical subscription package & server-side locked price (.md Step 1)
 */
function resolveServerSubscriptionOrder({ packageName, billingCycle, title, products }) {
  const pkgSource = String(packageName || products?.[0]?.name || title || '').toLowerCase();
  const cycleSource = String(billingCycle || products?.[0]?.name || title || '').toLowerCase();

  let plan = null;
  if (pkgSource.includes('lite')) {
    plan = SUBSCRIPTION_PLANS.lite;
  } else if (pkgSource.includes('enterprise') || pkgSource.includes('pro')) {
    plan = SUBSCRIPTION_PLANS.enterprise;
  } else if (pkgSource.includes('standard')) {
    plan = SUBSCRIPTION_PLANS.standard;
  }

  if (!plan) return null;

  const isYearly =
    cycleSource.includes('tahun') ||
    cycleSource.includes('year') ||
    cycleSource.includes('12');
  const amount = isYearly ? plan.yearly : plan.monthly;
  const cycleLabel = isYearly ? 'Tahunan' : 'Bulanan';

  return {
    planName: plan.name,
    cycleLabel,
    amount,
    itemName: `Paket ${plan.name} (${cycleLabel})`,
  };
}

const WEBHOOK_SIGNATURE_HEADERS = [
  'x-sparkpay-signature',
  'x-spark-signature',
  'x-webhook-signature',
  'x-callback-signature',
  'x-signature',
  'signature',
];

/**
 * Ambil header signature webhook (mendukung beberapa variasi nama header gateway)
 */
function extractWebhookSignature(req) {
  const headers = req?.headers || {};
  for (const key of WEBHOOK_SIGNATURE_HEADERS) {
    const val = headers[key];
    if (typeof val === 'string' && val.trim()) {
      return { headerName: key, value: val.trim() };
    }
  }
  return { headerName: null, value: null };
}

/**
 * Verifikasi tanda tangan digital HMAC SHA-256 sesuai Step 3 pada .md
 */
function verifyWebhookSignature(rawBody, signatureHeader, webhookSecret) {
  if (!signatureHeader || typeof signatureHeader !== 'string' || !webhookSecret) {
    return false;
  }

  const normalizedReceived = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalizedReceived)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody || '{}')
    .digest('hex');

  try {
    const sigBuf = Buffer.from(normalizedReceived, 'hex');
    const expBuf = Buffer.from(expectedHex, 'hex');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

/**
 * Helper untuk menandai Super Admin sebagai Lunas di database PostgreSQL
 */
async function markSuperAdminAsPaid({
  superAdminId,
  email,
  invoiceNumber,
  packageName,
  paymentMethod,
  billingCycle,
  nominal,
}) {
  let target = null;
  if (superAdminId) {
    const cleanId = String(superAdminId).replace(/^sa-/, '').trim();
    if (/^\d+$/.test(cleanId)) {
      target = await prisma.super_admin.findUnique({
        where: { super_admin_id: BigInt(cleanId) },
      });
    }
  }
  if (!target && email) {
    target = await prisma.super_admin.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }
  if (!target && invoiceNumber) {
    const match =
      invoiceNumber.match(/INV-(\d+)-\d{10,}-\d+/) ||
      invoiceNumber.match(/INV-\d+-\d+-(\d{2})(\d{2})/) ||
      invoiceNumber.match(/INV-\d+-\d+-0*(\d+)/);
    if (match && match[1]) {
      const saIdNum = parseInt(match[1], 10);
      if (!isNaN(saIdNum)) {
        target = await prisma.super_admin.findUnique({
          where: { super_admin_id: BigInt(saIdNum) },
        });
      }
    }
  }

  const cycleStr = String(billingCycle || '').toLowerCase();
  const isExplicitMonthly =
    cycleStr.includes('bulan') ||
    cycleStr.includes('month') ||
    cycleStr === '1' ||
    cycleStr === '30';

  const isYearly =
    !isExplicitMonthly &&
    (cycleStr.includes('tahun') ||
      cycleStr.includes('year') ||
      cycleStr.includes('12') ||
      cycleStr === '365' ||
      (nominal && Number(nominal) >= 700000));
  const durationDays = isYearly ? 365 : 30;
  const expiryDate = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);

  if (target) {
    let finalPackageName = packageName || target.payment_package || 'Standard Plan';
    if (
      finalPackageName.toLowerCase().includes('enterprise') ||
      finalPackageName.toLowerCase().includes('pro')
    ) {
      finalPackageName = 'Enterprise';
    } else if (finalPackageName.toLowerCase().includes('lite')) {
      finalPackageName = 'Lite Plan';
    } else if (finalPackageName.toLowerCase().includes('standard')) {
      finalPackageName = 'Standard Plan';
    }

    const updated = await prisma.super_admin.update({
      where: { super_admin_id: target.super_admin_id },
      data: {
        payment_status: 'Lunas',
        payment_package: finalPackageName,
        payment_method: paymentMethod || 'QRIS SparkPay',
        paid_at: new Date(),
        expiry_date: expiryDate,
        updated_at: new Date(),
      },
    });
    console.log(
      `[SparkPay] Berhasil mengupdate status pembayaran Super Admin ${updated.name} (ID: ${updated.super_admin_id}) menjadi LUNAS (${isYearly ? 'Tahunan - 365 hari' : 'Bulanan - 30 hari'}) di database.`
    );
    return updated;
  }
  return null;
}

/**
 * Menyusun URL Webhook SparkPay secara dinamis sesuai environment Railway/server aktif.
 */
function resolvePublicWebhookUrl(req) {
  const explicit = (process.env.SPARKPAY_WEBHOOK_URL || '').trim();
  if (explicit) return explicit;

  const backendBase = (process.env.BACKEND_URL || process.env.PUBLIC_BACKEND_URL || '').trim();
  if (backendBase) {
    return `${backendBase.replace(/\/+$/, '')}/api/payment-callback`;
  }

  const railwayDomain = (
    process.env.RAILWAY_PUBLIC_DOMAIN ||
    process.env.RAILWAY_STATIC_URL ||
    ''
  ).trim();
  if (railwayDomain) {
    const normalized = railwayDomain.startsWith('http')
      ? railwayDomain
      : `https://${railwayDomain}`;
    return `${normalized.replace(/\/+$/, '')}/api/payment-callback`;
  }

  const host = req?.get?.('x-forwarded-host') || req?.get?.('host');
  if (host) {
    const proto =
      req?.get?.('x-forwarded-proto')?.split(',')[0]?.trim() ||
      req?.protocol ||
      'https';
    return `${proto}://${host}/api/payment-callback`;
  }

  return 'http://localhost:5000/api/payment-callback';
}

module.exports = {
  SUBSCRIPTION_PLANS,
  resolveServerSubscriptionOrder,
  extractWebhookSignature,
  verifyWebhookSignature,
  markSuperAdminAsPaid,
  resolvePublicWebhookUrl,
};
