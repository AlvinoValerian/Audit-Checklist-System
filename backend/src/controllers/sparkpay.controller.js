const crypto = require('crypto');
const https = require('https');
const prisma = require('../config/prisma');
const { isSuperAdminRole, isTeknisRole, sendSafeError } = require('../utils/tenantScope');
const { extractWebhookSignature, verifyWebhookSignature, markSuperAdminAsPaid } = require('../utils/sparkpayBilling');

const {
  resolveSuperAdminSubscription,
  syncExpiredSuperAdmins,
} = require('../utils/subscriptionStatus');
const {
  PLAN_QUOTAS,
  DEMO_DURATION_DAYS,
  ensureDemoColumns,
  normalizePlanKey,
  attachDemoMetaToSuperAdmins,
  evaluateDemoEligibility,
} = require('../utils/planLimits');


// In-memory store untuk mencatat event webhook terbaru (maksimal 50 event)
const recentWebhookEvents = [];

/**
 * Step 1 — POST /api/payment-links (Buat Payment Link ke SparkPay Sandbox)
 */
exports.createPaymentLink = async (req, res) => {
  try {
    const customServerKey = req.headers['x-sparkpay-server-key'];
    let serverKey = (process.env.SPARKPAY_SERVER_KEY || '').trim();
    if (
      customServerKey &&
      typeof customServerKey === 'string' &&
      customServerKey.trim() &&
      isTeknisRole(req.user)
    ) {
      serverKey = customServerKey.trim();
    }
    if (!serverKey) {
      return res.status(500).json({
        status: 'error',
        message: 'Konfigurasi SPARKPAY_SERVER_KEY belum diatur di environment (.env) server.'
      });
    }
    const env = process.env.SPARKPAY_ENV || 'sandbox';
    const baseUrl = env === 'production' 
      ? 'https://snap.sparkpay.id' 
      : 'https://snap.sandbox.sparkpay.id';

    const {
      external_reference,
      customer,
      title,
      amount,
      currency,
      description,
      products
    } = req.body;

    if (!external_reference || !customer?.name || !customer?.email || !customer?.phone) {
      return res.status(400).json({
        status: 'error',
        message: 'Field external_reference dan customer (name, email, phone) wajib diisi sesuai dokumentasi SparkPay.'
      });
    }

    const payload = JSON.stringify({
      external_reference,
      customer,
      title: title || 'Testing Audit Pro Sandbox',
      amount: amount || 25000,
      currency: currency || 'IDR',
      description: description || 'Pembayaran Sandbox via Snap.js',
      ...(products && Array.isArray(products) && products.length > 0 ? { products } : {})
    });

    const parsedUrl = new URL(`${baseUrl}/api/payment-links`);

    const sparkpayReq = https.request({
      hostname: parsedUrl.hostname,
      port: 443,
      path: parsedUrl.pathname,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${serverKey}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (sparkpayRes) => {
      let body = '';
      sparkpayRes.on('data', chunk => body += chunk);
      sparkpayRes.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          return res.status(sparkpayRes.statusCode).json(parsed);
        } catch (e) {
          return res.status(sparkpayRes.statusCode).send(body);
        }
      });
    });

    sparkpayReq.on('error', (err) => {
      console.error('[SparkPay API Error]:', err);
      return res.status(502).json({
        status: 'error',
        message: 'Gagal terhubung ke SparkPay Server: ' + err.message
      });
    });

    sparkpayReq.write(payload);
    sparkpayReq.end();
  } catch (err) {
    console.error('[createPaymentLink Error]:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error: ' + err.message
    });
  }
};

/**
 * Step 3 — POST /api/payment-callback (Menerima Webhook Callback Server-to-Server)
 */
exports.handleWebhookCallback = async (req, res) => {
  try {
    const webhookSecret = (process.env.SPARKPAY_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      return res.status(500).json({
        status: 'error',
        message: 'Konfigurasi SPARKPAY_WEBHOOK_SECRET belum diatur di environment (.env) server.'
      });
    }

    const { headerName: signatureHeaderName, value: signatureHeader } = extractWebhookSignature(req);
    // Ambil raw body yang ditangkap express.json verify hook (atau fallback JSON stringify)
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const isVerified = verifyWebhookSignature(rawBody, signatureHeader, webhookSecret);

    const eventRecord = {
      id: 'WH-' + Date.now(),
      timestamp: new Date().toISOString(),
      event: req.body?.event || 'UNKNOWN',
      external_reference: req.body?.external_reference || null,
      slug: req.body?.slug || null,
      amount: req.body?.amount || null,
      currency: req.body?.currency || 'IDR',
      signature_valid: isVerified,
      signature_header: signatureHeader ? `[PRESENT:${signatureHeaderName}]` : null,
      payload: req.body
    };

    recentWebhookEvents.unshift(eventRecord);
    if (recentWebhookEvents.length > 50) recentWebhookEvents.pop();

    console.log(`[SparkPay Webhook] Event: ${eventRecord.event} | Ref: ${eventRecord.external_reference} | Verified: ${isVerified}`, !isVerified ? { headerNames: Object.keys(req.headers || {}) } : '');

    if (!isVerified) {
      return res.status(401).json({
        status: 'error',
        verified: false,
        message: 'Signature webhook SparkPay tidak valid atau tidak disertakan.'
      });
    }

    // Jika event PAID dan signature terverifikasi, simpan otomatis status Lunas ke database super_admin
    if (req.body?.event === 'PAID') {
      try {
        await markSuperAdminAsPaid({
          email: req.body.customer?.email,
          invoiceNumber: req.body.external_reference,
          paymentMethod: req.body.payment_method || 'QRIS SparkPay'
        });
      } catch (e) {
        console.error('[Webhook DB Update Error]:', e);
      }
    }

    // Sesuai dokumentasi SparkPay, wajib balas HTTP 200 OK
    return res.status(200).json({
      status: 'success',
      message: 'Webhook received',
      verified: true
    });
  } catch (err) {
    return sendSafeError(res, err, 'Gagal memproses webhook SparkPay.');
  }
};

/**
 * GET /api/payment-callback/events - Ambil riwayat event webhook untuk live console di frontend
 */
exports.getWebhookEvents = (req, res) => {
  return res.status(200).json({
    status: 'success',
    total: recentWebhookEvents.length,
    events: recentWebhookEvents
  });
};

/**
 * POST /api/payment-callback/simulate - Simulasi kirim webhook (untuk testing lokal)
 */
exports.simulateWebhook = async (req, res) => {
  try {
    const webhookSecret = (process.env.SPARKPAY_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      return res.status(500).json({
        status: 'error',
        message: 'Konfigurasi SPARKPAY_WEBHOOK_SECRET belum diatur di environment (.env) server.'
      });
    }
    const { event, external_reference, slug, amount } = req.body;

    const payloadObj = {
      event: event || 'PAID',
      external_reference: external_reference || 'INV-2026-07-001',
      slug: slug || 'P30Ilifo_KWE1qTPuZz9MO5SG2zkt9_s',
      amount: String(amount || 25000),
      currency: 'IDR',
      paid_at: new Date().toISOString(),
      timestamp: new Date().toISOString()
    };

    const rawBody = JSON.stringify(payloadObj);
    const signature = 'sha256=' + crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    const eventRecord = {
      id: 'SIM-' + Date.now(),
      timestamp: new Date().toISOString(),
      event: payloadObj.event,
      external_reference: payloadObj.external_reference,
      slug: payloadObj.slug,
      amount: payloadObj.amount,
      currency: payloadObj.currency,
      signature_valid: true,
      signature_header: signature,
      payload: payloadObj,
      simulated: true
    };

    recentWebhookEvents.unshift(eventRecord);
    if (recentWebhookEvents.length > 50) recentWebhookEvents.pop();

    if (payloadObj.event === 'PAID') {
      try {
        await markSuperAdminAsPaid({
          invoiceNumber: payloadObj.external_reference,
          paymentMethod: 'QRIS SparkPay'
        });
      } catch (e) {
        console.error('[Simulate DB Update Error]:', e);
      }
    }

    return res.status(200).json({
      status: 'success',
      message: `Simulasi webhook ${payloadObj.event} berhasil ditambahkan!`,
      signature,
      event: eventRecord
    });
  } catch (err) {
    return res.status(500).json({ status: 'error', message: err.message });
  }
};

/**
 * Helper untuk memverifikasi status pembayaran langsung ke API SparkPay (wajib pada mode production)
 */
function fetchSparkPayPaymentStatus(slug) {
  return new Promise((resolve) => {
    const serverKey = (process.env.SPARKPAY_SERVER_KEY || '').trim();
    if (!serverKey || !slug) return resolve({ ok: false, status: null });

    const env = (process.env.SPARKPAY_ENV || 'sandbox').toLowerCase();
    const baseUrl = env === 'production'
      ? 'https://snap.sparkpay.id'
      : 'https://snap.sandbox.sparkpay.id';

    const parsedUrl = new URL(`${baseUrl}/api/payment-links/${encodeURIComponent(slug)}`);
    const req = https.request(
      {
        hostname: parsedUrl.hostname,
        port: 443,
        path: parsedUrl.pathname,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${serverKey}`,
          Accept: 'application/json',
        },
        timeout: 8000,
      },
      (apiRes) => {
        let body = '';
        apiRes.on('data', (chunk) => {
          body += chunk;
        });
        apiRes.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            const paymentStatus = String(parsed?.data?.status || '').toUpperCase();
            return resolve({
              ok: apiRes.statusCode >= 200 && apiRes.statusCode < 300,
              status: paymentStatus,
              data: parsed?.data || null,
            });
          } catch {
            return resolve({ ok: false, status: null });
          }
        });
      }
    );

    req.on('error', () => resolve({ ok: false, status: null }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: null });
    });
    req.end();
  });
}

/**
 * POST /api/sparkpay/confirm-payment - Konfirmasi pembayaran & simpan status Lunas ke database super_admin
 * Terisolasi: Super Admin hanya bisa mengonfirmasi akunnya sendiri (dan di production wajib status PAID dari SparkPay)
 */
exports.confirmPayment = async (req, res) => {
  try {
    const authUser = req.user;
    const isTeknis = isTeknisRole(authUser);
    const isSuperAdmin = isSuperAdminRole(authUser);

    if (!authUser || (!isTeknis && !isSuperAdmin)) {
      return res.status(403).json({
        status: 'error',
        message: 'Akses ditolak: Anda tidak memiliki izin untuk mengonfirmasi pembayaran.',
      });
    }

    const { superAdminId, email, invoiceNumber, packageName, nominal, paymentMethod, billingCycle, slug } = req.body || {};

    // Pada mode production, konfirmasi mandiri Super Admin wajib terverifikasi PAID langsung dari SparkPay
    const sparkpayEnv = (process.env.SPARKPAY_ENV || 'sandbox').toLowerCase();
    if (!isTeknis && sparkpayEnv === 'production') {
      const check = await fetchSparkPayPaymentStatus(slug);
      if (!check.ok || check.status !== 'PAID') {
        return res.status(403).json({
          status: 'error',
          message: 'Status pembayaran belum terkonfirmasi PAID oleh server SparkPay.',
        });
      }
    }

    // Super Admin mutlak terkunci ke identitas akunnya sendiri dari JWT (cegah modifikasi akun lain)
    const targetSaId = isTeknis ? superAdminId : authUser.rawId;
    const targetEmail = isTeknis ? email : authUser.email;
    const targetInvoice = isTeknis ? invoiceNumber : undefined;

    const updated = await markSuperAdminAsPaid({
      superAdminId: targetSaId,
      email: targetEmail,
      invoiceNumber: targetInvoice,
      packageName,
      paymentMethod,
      billingCycle,
      nominal
    });

    if (!updated) {
      return res.status(404).json({
        status: 'error',
        message: 'Super Admin tidak ditemukan untuk konfirmasi pembayaran.'
      });
    }

    return res.status(200).json({
      status: 'success',
      message: `Status pembayaran untuk Super Admin ${updated.name} berhasil disimpan ke database sebagai LUNAS!`,
      data: {
        superAdminId: updated.super_admin_id.toString(),
        name: updated.name,
        email: updated.email,
        payment_status: updated.payment_status,
        payment_package: updated.payment_package,
        payment_method: updated.payment_method,
        paid_at: updated.paid_at,
        expiry_date: updated.expiry_date
      }
    });
  } catch (err) {
    return sendSafeError(res, err, 'Gagal menyimpan status pembayaran ke database.');
  }
};

/**
 * GET /api/sparkpay/config - Status konfigurasi kredensial (tanpa mengekspos full key)
 */
exports.getConfig = (req, res) => {
  const serverKey = (process.env.SPARKPAY_SERVER_KEY || '').trim();
  const webhookSecret = (process.env.SPARKPAY_WEBHOOK_SECRET || '').trim();
  const env = process.env.SPARKPAY_ENV || 'sandbox';

  const maskedKey = serverKey ? `${serverKey.substring(0, 12)}...${serverKey.substring(serverKey.length - 8)}` : 'Belum diatur';

  return res.status(200).json({
    status: 'success',
    data: {
      environment: env,
      baseUrl: env === 'production' ? 'https://snap.sparkpay.id' : 'https://snap.sandbox.sparkpay.id',
      scriptUrl: env === 'production' ? 'https://snap.sparkpay.id/snap/snap.js' : 'https://snap.sandbox.sparkpay.id/snap/snap.js',
      maskedServerKey: maskedKey,
      hasWebhookSecret: Boolean(webhookSecret),
      webhookEndpoint: 'http://localhost:5000/api/payment-callback'
    }
  });
};

/**
 * GET /api/sparkpay/user-subscriptions - Mengambil data seluruh Super Admin (yang membayar) & paket langganan dari PostgreSQL
 */
exports.getUserSubscriptions = async (req, res) => {
  try {
    // Ambil SEMUA Super Admin dari database beserta workspace & toko di bawah naungannya
    const superAdmins = await prisma.super_admin.findMany({
      include: {
        workspace: {
          include: {
            store: true,
            admin: true
          },
          orderBy: { workspace_id: 'asc' }
        }
      },
      orderBy: { super_admin_id: 'asc' }
    });

    if (!superAdmins || superAdmins.length === 0) {
      return res.status(200).json({
        status: 'success',
        data: {
          users: [],
          totalNominal: 0,
          totalSuperAdmins: 0,
          pendingDemoCount: 0,
        }
      });
    }

    await attachDemoMetaToSuperAdmins(superAdmins);
    await syncExpiredSuperAdmins(superAdmins);

    const subscriptions = [];
    let pendingDemoCount = 0;

    // Loop setiap Super Admin yang terdaftar di database
    superAdmins.forEach((sa) => {
      const sub = resolveSuperAdminSubscription(sa);
      const isPaid = sub.isPaid;
      const status = sub.paymentStatus;
      if (sub.isPendingDemoApproval) {
        pendingDemoCount += 1;
      }

      let expiryDateStr = '-';
      if (sa.expiry_date) {
        expiryDateStr = new Date(sa.expiry_date).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });
      } else if (isPaid) {
        expiryDateStr = '15 Jan 2027';
      }

      let lastPaymentDateStr = undefined;
      if (sa.paid_at) {
        lastPaymentDateStr = new Date(sa.paid_at).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }) + ' WIB';
      } else if (sub.isPendingDemoApproval && sa.demo_requested_at) {
        lastPaymentDateStr = new Date(sa.demo_requested_at).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }) + ' WIB';
      } else if (isPaid && !sub.isDemo) {
        lastPaymentDateStr = '15 Nov 2026, 09:30 WIB';
      }

      const paymentMethod = isPaid ? (sa.payment_method || 'QRIS SparkPay') : undefined;

      const resolveRowPackageAndNominal = () => {
        if (sub.isDemo) {
          return { packageName: 'Demo 7 Hari', nominal: 0 };
        }
        if (sub.isFreeTier) {
          return { packageName: 'Free Tier', nominal: 0 };
        }
        const rawPkg = sa.payment_package || 'Starter';
        const lowerPkg = rawPkg.toLowerCase();
        if (lowerPkg === 'starter' && status === 'Menunggu Bayar') {
          return { packageName: 'Starter', nominal: 0 };
        }
        const planKey = normalizePlanKey(rawPkg);
        const planMeta = PLAN_QUOTAS[planKey] || PLAN_QUOTAS.standard;
        const unitPrice = sub.billingCycle === 'Tahunan' ? planMeta.yearly : planMeta.monthly;
        return {
          packageName: planMeta.displayName,
          nominal: status === 'Lunas' || status === 'Kadaluarsa' ? unitPrice : unitPrice,
        };
      };

      const { packageName, nominal } = resolveRowPackageAndNominal();

      if (sa.workspace && sa.workspace.length > 0) {
        sa.workspace.forEach((w) => {
          subscriptions.push({
            id: `SUB-${sa.super_admin_id}-${w.workspace_id}`,
            superAdminId: sa.super_admin_id.toString(),
            name: sa.name,
            email: sa.email,
            role: 'Super Admin',
            company: sa.company_name || w.company_name || 'Perusahaan Retail',
            phone: sa.phone_number || '081234567890',
            workspaceName: w.company_name,
            packageName,
            nominal,
            billingCycle: sub.billingCycle,
            status,
            paymentMethod,
            expiryDate: expiryDateStr,
            invoiceNumber: `INV-2026-11-${sa.super_admin_id.toString().padStart(2, '0')}${w.workspace_id.toString().padStart(2, '0')}`,
            lastPaymentDate: lastPaymentDateStr,
            proportion: 20.0,
            hasUsedDemo: Boolean(sa.has_used_demo),
            isPendingDemoApproval: sub.isPendingDemoApproval,
            demoRequestedAt: sa.demo_requested_at || null,
            demoStoreEstimate: sa.demo_store_estimate || null,
            demoNotes: sa.demo_notes || null,
          });
        });
      } else {
        subscriptions.push({
          id: `SUB-${sa.super_admin_id}-default`,
          superAdminId: sa.super_admin_id.toString(),
          name: sa.name,
          email: sa.email,
          role: 'Super Admin',
          company: sa.company_name || 'Perusahaan Retail',
          phone: sa.phone_number || '081234567890',
          workspaceName: sa.company_name || `${sa.name}'s Workspace`,
          packageName,
          nominal,
          billingCycle: sub.billingCycle,
          status,
          paymentMethod,
          expiryDate: expiryDateStr,
          invoiceNumber: `INV-2026-11-${sa.super_admin_id.toString().padStart(4, '0')}`,
          lastPaymentDate: lastPaymentDateStr,
          proportion: 10.0,
          hasUsedDemo: Boolean(sa.has_used_demo),
          isPendingDemoApproval: sub.isPendingDemoApproval,
          demoRequestedAt: sa.demo_requested_at || null,
          demoStoreEstimate: sa.demo_store_estimate || null,
          demoNotes: sa.demo_notes || null,
        });
      }
    });

    // Hitung proporsi dinamis
    const totalNominal = subscriptions.reduce((sum, s) => sum + s.nominal, 0);
    subscriptions.forEach((s) => {
      s.proportion = totalNominal > 0 ? Number(((s.nominal / totalNominal) * 100).toFixed(1)) : 0;
    });

    const primaryPayer = superAdmins[0];

    return res.status(200).json({
      status: 'success',
      data: {
        payer: {
          id: primaryPayer.super_admin_id.toString(),
          name: primaryPayer.name,
          email: primaryPayer.email,
          role: 'Super Admin',
          company: primaryPayer.company_name || 'PT Pesta Pora Abadi',
          phone: primaryPayer.phone_number || '081234567890'
        },
        users: subscriptions,
        totalNominal: totalNominal,
        totalSuperAdmins: superAdmins.length,
        totalSubscriptions: subscriptions.length,
        pendingDemoCount,
      }
    });
  } catch (err) {
    console.error('[getUserSubscriptions Error]:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data user subscriptions: ' + err.message
    });
  }
};

/**
 * POST /api/sparkpay/activate-free-tier
 * Mengaktifkan masa tenggang Free Tier (7 hari) untuk Super Admin yang paket berbayarnya telah kadaluarsa.
 * Tersedia 1x per siklus paket berbayar (Bulanan atau Tahunan).
 */
exports.activateFreeTier = async (req, res) => {
  try {
    const authUser = req.user;
    if (!authUser || !isSuperAdminRole(authUser) || !authUser.rawId) {
      return res.status(403).json({
        status: 'error',
        message: 'Hanya Super Admin yang dapat mengaktifkan masa tenggang Free Tier.',
      });
    }

    const sa = await prisma.super_admin.findUnique({
      where: { super_admin_id: BigInt(authUser.rawId) },
    });

    if (!sa) {
      return res.status(404).json({
        status: 'error',
        message: 'Akun Super Admin tidak ditemukan.',
      });
    }

    await attachDemoMetaToSuperAdmins([sa]);
    await syncExpiredSuperAdmins([sa]);
    const sub = resolveSuperAdminSubscription(sa);

    if (!sub.canClaimFreeTier) {
      let reasonMessage = 'Akun ini belum memenuhi syarat aktivasi Free Tier 7 hari.';
      if (sub.isDemo && sub.isExpired) {
        reasonMessage =
          'Masa Demo 7 Hari telah berakhir. Jatah Free Tier 7 hari hanya tersedia sebagai masa tenggang setelah Anda berlangganan paket berbayar.';
      } else if (sub.isFreeTier && sub.isExpired) {
        reasonMessage =
          'Jatah Free Tier 7 hari untuk siklus ini sudah digunakan. Silakan perpanjang paket berbayar (Bulanan atau Tahunan) untuk kembali mengakses dan membuka jatah Free Tier siklus berikutnya.';
      } else if (!sub.hasPaidBefore) {
        reasonMessage =
          'Free Tier 7 hari hanya tersedia sebagai perpanjangan masa tenggang setelah paket berbayar berakhir.';
      } else if (!sub.isExpired) {
        reasonMessage = 'Paket langganan Anda saat ini masih aktif.';
      }

      return res.status(400).json({
        status: 'error',
        message: reasonMessage,
      });
    }

    const paidAt = new Date();
    const expiryDate = new Date(paidAt.getTime() + 7 * 24 * 60 * 60 * 1000);

    const updated = await prisma.super_admin.update({
      where: { super_admin_id: sa.super_admin_id },
      data: {
        payment_status: 'Lunas',
        payment_package: 'Free Tier',
        payment_method: 'Free Tier (7 Hari)',
        paid_at: paidAt,
        expiry_date: expiryDate,
        updated_at: paidAt,
      },
    });

    const updatedSub = resolveSuperAdminSubscription(updated);

    return res.status(200).json({
      status: 'success',
      message: 'Free Tier 7 hari berhasil diaktifkan! Akses dashboard kembali terbuka selama 7 hari.',
      data: {
        user: {
          id: `sa-${updated.super_admin_id.toString()}`,
          rawId: updated.super_admin_id.toString(),
          fullName: updated.name,
          email: updated.email,
          phone: updated.phone_number || '-',
          companyName: updated.company_name || 'Audit Pro System',
          role: 'Super Admin',
          status: 'Aktif',
          profilePicture: updated.profile_picture || null,
          requiresPayment: !updatedSub.noPaymentRequired,
          paymentStatus: updatedSub.paymentStatus,
          paymentPackage: updated.payment_package,
          billingCycle: updatedSub.billingCycle,
          paidAt: updated.paid_at,
          expiryDate: updated.expiry_date,
          isPaid: updatedSub.isPaid,
          isFreeTier: updatedSub.isFreeTier,
          canClaimFreeTier: updatedSub.canClaimFreeTier,
        },
      },
    });
  } catch (err) {
    return sendSafeError(res, err, 'Gagal mengaktifkan Free Tier 7 hari.');
  }
};

/**
 * Helper: cari record super_admin berdasarkan superAdminId atau email (untuk Teknis ACC/Tolak Demo)
 */
async function resolveTargetSuperAdmin({ superAdminId, email }) {
  if (superAdminId !== undefined && superAdminId !== null) {
    const cleanId = String(superAdminId).replace(/^sa-/, '').trim();
    if (/^\d+$/.test(cleanId)) {
      const byId = await prisma.super_admin.findUnique({
        where: { super_admin_id: BigInt(cleanId) },
      });
      if (byId) return byId;
    }
  }
  if (email && typeof email === 'string' && email.trim()) {
    return prisma.super_admin.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }
  return null;
}

/**
 * POST /api/sparkpay/request-demo
 * Mengajukan permintaan akun Demo 7 Hari (khusus Super Admin baru yang belum pernah berlangganan/demo).
 */
exports.requestDemo = async (req, res) => {
  try {
    const authUser = req.user;
    if (!authUser || !isSuperAdminRole(authUser) || !authUser.rawId) {
      return res.status(403).json({
        status: 'error',
        message: 'Hanya Super Admin baru yang dapat mengajukan akun Demo 7 Hari.',
      });
    }

    await ensureDemoColumns();
    const saId = BigInt(String(authUser.rawId).replace(/^sa-/, ''));
    const sa = await prisma.super_admin.findUnique({
      where: { super_admin_id: saId },
    });

    const eligibility = await evaluateDemoEligibility(prisma, sa);
    if (!eligibility.eligible) {
      return res.status(403).json({
        status: 'error',
        code: 'DEMO_NOT_ELIGIBLE',
        message: eligibility.reason,
      });
    }

    const rawEstimate = req.body?.storeEstimate || req.body?.demoStoreEstimate || '';
    const rawNotes = req.body?.notes || req.body?.demoNotes || req.body?.reason || '';
    const storeEstimate = String(rawEstimate).trim().slice(0, 50) || null;
    const notes = String(rawNotes).trim().slice(0, 300) || null;

    const updatedCount = await prisma.$executeRawUnsafe(
      `UPDATE super_admin
       SET payment_status = 'Menunggu ACC Demo',
           payment_package = 'Demo 7 Hari',
           demo_requested_at = NOW(),
           demo_store_estimate = $2,
           demo_notes = $3,
           updated_at = NOW()
       WHERE super_admin_id = $1
         AND payment_status = 'Menunggu Bayar'
         AND paid_at IS NULL
         AND COALESCE(has_used_demo, false) = false`,
      sa.super_admin_id,
      storeEstimate,
      notes
    );

    if (!updatedCount) {
      return res.status(409).json({
        status: 'error',
        code: 'DEMO_NOT_ELIGIBLE',
        message: 'Status akun Anda telah berubah dan tidak dapat mengajukan Demo ulang.',
      });
    }

    return res.status(200).json({
      status: 'success',
      message: 'Pengajuan Demo 7 Hari berhasil dikirim! Menunggu persetujuan Divisi Teknis.',
      data: {
        paymentStatus: 'Menunggu ACC Demo',
        paymentPackage: 'Demo 7 Hari',
        canRequestDemo: false,
        isPendingDemoApproval: true,
        demoStoreEstimate: storeEstimate,
        demoNotes: notes,
      },
    });
  } catch (err) {
    return sendSafeError(res, err, 'Gagal mengajukan permintaan Demo 7 Hari.');
  }
};

/**
 * POST /api/sparkpay/approve-demo
 * Menyetujui pengajuan Demo 7 Hari oleh Divisi Teknis (kuota efektif 1 workspace, 1 toko selama 7 hari).
 */
exports.approveDemo = async (req, res) => {
  try {
    await ensureDemoColumns();
    const target = await resolveTargetSuperAdmin(req.body || {});
    if (!target) {
      return res.status(404).json({
        status: 'error',
        message: 'Akun Super Admin pengaju demo tidak ditemukan.',
      });
    }

    await attachDemoMetaToSuperAdmins(target);
    const sub = resolveSuperAdminSubscription(target);

    if (sub.hasPaidBefore || target.paid_at) {
      return res.status(400).json({
        status: 'error',
        message: 'Akun ini sudah pernah berlangganan berbayar sebelumnya dan tidak dapat diaktifkan sebagai Demo.',
      });
    }

    if (target.payment_status !== 'Menunggu ACC Demo') {
      return res.status(400).json({
        status: 'error',
        message: `Pengajuan Demo tidak dalam status Menunggu ACC Demo (status saat ini: ${target.payment_status || 'Menunggu Bayar'}).`,
      });
    }

    const now = new Date();
    const expiryDate = new Date(now.getTime() + DEMO_DURATION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.$executeRawUnsafe(
      `UPDATE super_admin
       SET payment_status = 'Lunas',
           payment_package = 'Demo 7 Hari',
           payment_method = 'Demo 7 Hari (ACC Teknis)',
           expiry_date = $2,
           has_used_demo = true,
           demo_rejected_at = NULL,
           updated_at = NOW()
       WHERE super_admin_id = $1`,
      target.super_admin_id,
      expiryDate
    );

    return res.status(200).json({
      status: 'success',
      message: `Demo 7 Hari untuk ${target.name} berhasil disetujui dan aktif hingga ${expiryDate.toLocaleDateString('id-ID')}.`,
      data: {
        superAdminId: target.super_admin_id.toString(),
        email: target.email,
        paymentStatus: 'Lunas',
        paymentPackage: 'Demo 7 Hari',
        expiryDate,
        hasUsedDemo: true,
      },
    });
  } catch (err) {
    return sendSafeError(res, err, 'Gagal menyetujui pengajuan Demo 7 Hari.');
  }
};

/**
 * POST /api/sparkpay/reject-demo
 * Menolak pengajuan Demo 7 Hari oleh Divisi Teknis (menandai has_used_demo agar tidak diajukan berulang).
 */
exports.rejectDemo = async (req, res) => {
  try {
    await ensureDemoColumns();
    const target = await resolveTargetSuperAdmin(req.body || {});
    if (!target) {
      return res.status(404).json({
        status: 'error',
        message: 'Akun Super Admin pengaju demo tidak ditemukan.',
      });
    }

    if (target.payment_status !== 'Menunggu ACC Demo') {
      return res.status(400).json({
        status: 'error',
        message: 'Hanya pengajuan berstatus Menunggu ACC Demo yang dapat ditolak.',
      });
    }

    const rejectReason = String(req.body?.reason || '').trim().slice(0, 300);

    await prisma.$executeRawUnsafe(
      `UPDATE super_admin
       SET payment_status = 'Demo Ditolak',
           has_used_demo = true,
           demo_rejected_at = NOW(),
           demo_notes = COALESCE(NULLIF($2, ''), demo_notes),
           updated_at = NOW()
       WHERE super_admin_id = $1`,
      target.super_admin_id,
      rejectReason
    );

    return res.status(200).json({
      status: 'success',
      message: `Pengajuan Demo 7 Hari untuk ${target.name} telah ditolak.`,
      data: {
        superAdminId: target.super_admin_id.toString(),
        email: target.email,
        paymentStatus: 'Demo Ditolak',
        hasUsedDemo: true,
      },
    });
  } catch (err) {
    return sendSafeError(res, err, 'Gagal menolak pengajuan Demo 7 Hari.');
  }
};

