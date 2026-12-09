const axios = require('axios');
const { isTeknisRole } = require('../utils/tenantScope');
const {
  resolveServerSubscriptionOrder,
  extractWebhookSignature,
  verifyWebhookSignature,
  markSuperAdminAsPaid,
} = require('../utils/sparkpayBilling');

// In-memory store untuk menyimpan data transaksi sandbox jika DB sedang offline
const transactionStore = new Map();

/**
 * Helper untuk menentukan Base URL SparkPay sesuai Environment
 */
const getSparkPayBaseUrl = () => {
  const env = (process.env.SPARKPAY_ENV || 'sandbox').toLowerCase();
  return env === 'production'
    ? 'https://snap.sparkpay.id'
    : 'https://snap.sandbox.sparkpay.id';
};

/**
 * GET /api/payment-config
 * Mengembalikan URL script snap.js sesuai environment aktif tanpa mengekspos Server Key
 */
exports.getClientConfig = (req, res) => {
  const env = (process.env.SPARKPAY_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const baseUrl = getSparkPayBaseUrl();
  return res.status(200).json({
    status: 'success',
    data: {
      environment: env,
      scriptUrl: `${baseUrl}/snap/snap.js`,
    },
  });
};

/**
 * POST /api/payment-links atau POST /api/checkout
 * Step 1 — Buat Payment Link (Sisi Backend Server)
 * Mengunci nominal harga dan mengembalikan token pembayaran (slug) ke client
 */
exports.createPaymentLink = async (req, res) => {
  try {
    const {
      external_reference,
      customer,
      title,
      amount,
      currency = 'IDR',
      description,
      products,
      packageName,
      billingCycle,
    } = req.body;

    // 1. Validasi External Reference (Wajib, min 8 karakter)
    if (!external_reference || typeof external_reference !== 'string' || external_reference.trim().length < 8) {
      return res.status(400).json({
        status: 'error',
        message: 'Field external_reference wajib diisi dan minimal 8 karakter.',
      });
    }

    // 2. Validasi Customer (Wajib: name, email, phone)
    if (!customer || !customer.name || !customer.email || !customer.phone) {
      return res.status(400).json({
        status: 'error',
        message: 'Objek customer wajib menyertakan name, email, dan phone.',
      });
    }

    const isTeknis = isTeknisRole(req.user);

    // 3. Validasi & Kalkulasi Nominal (Amount) di sisi server
    let finalAmount = 0;
    let finalItems = [];
    let resolvedTitle = title;

    if (!isTeknis) {
      const serverOrder = resolveServerSubscriptionOrder({
        packageName,
        billingCycle,
        title,
        products,
      });

      if (!serverOrder) {
        return res.status(400).json({
          status: 'error',
          message: 'Paket langganan tidak valid atau tidak dikenali.',
        });
      }

      finalAmount = serverOrder.amount;
      finalItems = [
        {
          id: `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: serverOrder.itemName,
          quantity: 1,
          price: serverOrder.amount,
        },
      ];
      resolvedTitle = `Langganan ${serverOrder.planName} (${serverOrder.cycleLabel}) - ${customer.name.trim()}`;
    } else if (Array.isArray(products) && products.length > 0) {
      for (const p of products) {
        if (!p.name || typeof p.quantity !== 'number' || typeof p.price !== 'number') {
          return res.status(400).json({
            status: 'error',
            message: 'Setiap item dalam products harus memiliki name, quantity (number), dan price (number).',
          });
        }
        finalAmount += p.quantity * p.price;
        finalItems.push({
          id: `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: p.name,
          quantity: p.quantity,
          price: p.price,
        });
      }
    } else {
      if (!amount || typeof amount !== 'number' || amount <= 0) {
        return res.status(400).json({
          status: 'error',
          message: 'Field amount wajib diisi dengan nominal positif jika products kosong.',
        });
      }
      finalAmount = amount;
    }

    const finalTitle =
      resolvedTitle ||
      (finalItems.length > 0
        ? `${finalItems[0].name}${finalItems.length > 1 ? ` (+${finalItems.length - 1} item lainnya)` : ` (x${finalItems[0].quantity})`}`
        : 'Pembayaran SparkPay');

    // 4. Kredensial Server Key (baca dari .env; izinkan override sandbox key khusus Divisi Teknis via x-sparkpay-server-key)
    const customServerKey = req.headers['x-sparkpay-server-key'];
    let serverKey = (process.env.SPARKPAY_SERVER_KEY || '').trim();
    if (
      customServerKey &&
      typeof customServerKey === 'string' &&
      customServerKey.trim() &&
      isTeknis
    ) {
      serverKey = customServerKey.trim();
    }

    if (!serverKey) {
      return res.status(500).json({
        status: 'error',
        message: 'SPARKPAY_SERVER_KEY belum dikonfigurasi di .env backend.',
      });
    }

    const payload = {
      external_reference: external_reference.trim(),
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        phone: customer.phone.trim(),
      },
      title: finalTitle,
      amount: finalAmount,
      currency: currency || 'IDR',
      description: description || '',
      products: finalItems.length > 0 ? finalItems : undefined,
    };

    // 5. Hubungi API SparkPay (Step 1 .md)
    const baseUrl = getSparkPayBaseUrl();
    const envName = (process.env.SPARKPAY_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
    const scriptUrl = `${baseUrl}/snap/snap.js`;

    try {
      const response = await axios.post(`${baseUrl}/api/payment-links`, payload, {
        headers: {
          Authorization: `Bearer ${serverKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });

      if (response.data && response.data.data) {
        transactionStore.set(response.data.data.slug, {
          ...response.data.data,
          _billingMeta: {
            superAdminId: req.user?.rawId || null,
            email: customer.email.trim().toLowerCase(),
            packageName: resolvedTitle ? resolvedTitle.replace(/^Langganan\s+|\s+\([^)]+\).*$/g, '') : packageName,
            billingCycle: billingCycle || (finalAmount >= 700000 ? 'Tahunan' : 'Bulanan'),
            nominal: finalAmount,
          },
        });
        return res.status(201).json({
          ...response.data,
          token: response.data.data.slug,
          environment: envName,
          scriptUrl,
        });
      }
    } catch (apiErr) {
      // Jika SparkPay merespons dengan status error spesifik (misal 400 Duplicate external_reference, 401 Invalid Key)
      if (apiErr.response) {
        console.warn('⚠️ [SparkPay Gateway Note]:', apiErr.response.data?.message || apiErr.message);
        return res.status(apiErr.response.status).json(
          apiErr.response.data || {
            status: 'error',
            message: apiErr.response.data?.message || apiErr.message,
          }
        );
      }

      console.warn('⚠️ [SparkPay Gateway Network/Offline]:', apiErr.message);
    }

    if (!isTeknis) {
      return res.status(502).json({
        status: 'error',
        message: 'Tidak dapat terhubung ke server SparkPay. Silakan coba lagi sebentar lagi.',
      });
    }

    // 6. Fallback Sandbox Simulator Engine (Khusus Divisi Teknis jika server SparkPay tidak terjangkau)
    const randomChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let generatedSlug = '';
    for (let i = 0; i < 28; i++) {
      generatedSlug += randomChars.charAt(Math.floor(Math.random() * randomChars.length));
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const mockResponseData = {
      id: `clx_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      slug: generatedSlug,
      title: finalTitle,
      amount: finalAmount,
      currency: currency || 'IDR',
      status: 'ACTIVE',
      external_reference: external_reference.trim(),
      expires_at: expiresAt.toISOString(),
      created_at: now.toISOString(),
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        phone: customer.phone.trim(),
      },
      items: finalItems,
    };

    transactionStore.set(generatedSlug, mockResponseData);

    return res.status(201).json({
      status: 'success',
      message: 'Payment link berhasil dibuat.',
      data: mockResponseData,
      token: generatedSlug,
      environment: envName,
      scriptUrl,
      mock: true,
    });
  } catch (error) {
    console.error('❌ Error in createPaymentLink:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal membuat sesi pembayaran SparkPay.',
      error: error.message,
    });
  }
};

/**
 * POST /api/payment-callback atau POST /api/webhook/sparkpay
 * Step 3 — Menerima Webhook Callback (Server-to-Server)
 * Memverifikasi tanda tangan digital HMAC SHA-256
 */
exports.handleWebhookCallback = async (req, res) => {
  try {
    const { headerName: signatureHeaderName, value: signatureHeader } = extractWebhookSignature(req);
    const webhookSecret = (process.env.SPARKPAY_WEBHOOK_SECRET || '').trim();

    if (!webhookSecret) {
      return res.status(500).json({
        status: 'error',
        message: 'Konfigurasi SPARKPAY_WEBHOOK_SECRET belum diatur di environment server.',
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawBody =
      req.rawBody ||
      (typeof req.body === 'string'
        ? req.body
        : req.body
        ? JSON.stringify(req.body)
        : '{}');

    const isValid = verifyWebhookSignature(rawBody, signatureHeader, webhookSecret);

    console.log('📥 [SparkPay Webhook Callback Received]:', {
      signatureHeaderName,
      signatureHeader: signatureHeader ? '[PRESENT]' : null,
      headerNames: !isValid ? Object.keys(req.headers || {}) : undefined,
      isValid,
      event: body.event || 'UNKNOWN',
    });

    if (!isValid) {
      // Izinkan ping verifikasi URL dari tombol "Test" Dashboard SparkPay tanpa mutasi status/DB
      const isTestPing =
        String(body.event || '').toUpperCase() === 'TEST' && !signatureHeader;
      if (isTestPing) {
        return res.status(200).json({
          status: 'success',
          message: 'Webhook test ping diterima oleh server.',
          verified: false,
          data: {
            event: 'TEST',
            processed_at: new Date().toISOString(),
          },
        });
      }

      return res.status(401).json({
        status: 'error',
        verified: false,
        message: 'Signature webhook SparkPay tidak valid atau tidak disertakan.',
      });
    }

    const { event, external_reference, slug, amount } = body;
    let storedMeta = null;

    if (slug && transactionStore.has(slug)) {
      const existing = transactionStore.get(slug);
      storedMeta = existing?._billingMeta || null;
      existing.status = event === 'PAID' ? 'PAID' : event === 'CANCELLED' ? 'CANCELLED' : 'EXPIRED';
      existing.paid_at = event === 'PAID' ? new Date().toISOString() : null;
      transactionStore.set(slug, existing);
    }

    if (event === 'PAID') {
      try {
        await markSuperAdminAsPaid({
          superAdminId: storedMeta?.superAdminId,
          email: body.customer?.email || storedMeta?.email,
          invoiceNumber: external_reference,
          packageName: storedMeta?.packageName,
          paymentMethod: body.payment_method || body.paymentMethod || 'QRIS SparkPay',
          billingCycle: storedMeta?.billingCycle,
          nominal: amount ?? storedMeta?.nominal,
        });
      } catch (dbErr) {
        console.error('[Webhook DB Update Error]:', dbErr);
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Webhook callback diterima & diproses oleh server.',
      verified: isValid,
      data: {
        event: event || 'TEST',
        external_reference: external_reference || null,
        slug: slug || null,
        amount: amount || null,
        processed_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('❌ Error in handleWebhookCallback:', error);
    return res.status(400).json({
      status: 'error',
      message: 'Gagal memproses webhook callback.',
      error: error.message,
    });
  }
};

/**
 * GET /api/payment-links/:slug
 * Cek status transaksi pembayaran berdasarkan token (slug)
 */
exports.getPaymentStatus = async (req, res) => {
  try {
    const { slug } = req.params;
    if (transactionStore.has(slug)) {
      const { _billingMeta, ...publicData } = transactionStore.get(slug) || {};
      return res.status(200).json({
        status: 'success',
        data: publicData,
      });
    }

    return res.status(404).json({
      status: 'error',
      message: 'Token pembayaran tidak ditemukan di sesi backend.',
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memeriksa status pembayaran.',
      error: error.message,
    });
  }
};
