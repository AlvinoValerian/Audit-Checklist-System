const prisma = require('../config/prisma');
const {
  resolveSuperAdminSubscription,
  syncExpiredSuperAdmins,
} = require('./subscriptionStatus');

const PLAN_QUOTAS = {
  free: {
    key: 'free',
    displayName: 'Free / Demo',
    maxWorkspaces: 1,
    maxStores: 1,
    monthly: 0,
    yearly: 0,
    unlimited: false,
  },
  lite: {
    key: 'lite',
    displayName: 'Lite Plan',
    maxWorkspaces: 1,
    maxStores: 3,
    monthly: 79000,
    yearly: 758400,
    unlimited: false,
  },
  standard: {
    key: 'standard',
    displayName: 'Standard Plan',
    maxWorkspaces: 2,
    maxStores: 10,
    monthly: 199000,
    yearly: 1910400,
    unlimited: false,
  },
  enterprise: {
    key: 'enterprise',
    displayName: 'Enterprise',
    maxWorkspaces: 3,
    maxStores: 20,
    monthly: 399000,
    yearly: 3830400,
    unlimited: false,
  },
  internal: {
    key: 'internal',
    displayName: 'Internal Teknis',
    maxWorkspaces: null,
    maxStores: null,
    monthly: 0,
    yearly: 0,
    unlimited: true,
  },
};

const DEMO_DURATION_DAYS = 7;
const NEW_ACCOUNT_DEMO_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

let demoColumnsEnsured = false;
let demoColumnsEnsuringPromise = null;

/**
 * Self-healing: pastikan kolom metadata demo tersedia di tabel super_admin
 * tanpa merusak schema Prisma statik yang sudah ada.
 */
async function ensureDemoColumns() {
  if (demoColumnsEnsured) return;
  if (demoColumnsEnsuringPromise) return demoColumnsEnsuringPromise;

  demoColumnsEnsuringPromise = (async () => {
    try {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE super_admin ADD COLUMN IF NOT EXISTS has_used_demo BOOLEAN NOT NULL DEFAULT false;
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE super_admin ADD COLUMN IF NOT EXISTS demo_requested_at TIMESTAMPTZ;
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE super_admin ADD COLUMN IF NOT EXISTS demo_store_estimate VARCHAR(50);
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE super_admin ADD COLUMN IF NOT EXISTS demo_notes TEXT;
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE super_admin ADD COLUMN IF NOT EXISTS demo_rejected_at TIMESTAMPTZ;
      `);
      demoColumnsEnsured = true;
    } catch (err) {
      console.warn('⚠️ [ensureDemoColumns]:', err.message);
    } finally {
      demoColumnsEnsuringPromise = null;
    }
  })();

  return demoColumnsEnsuringPromise;
}

/**
 * Normalisasi variasi nama paket ke 4 tier resmi ('free' | 'lite' | 'standard' | 'enterprise').
 */
function normalizePlanKey(rawPackageName) {
  const pkg = String(rawPackageName || '').trim().toLowerCase();
  if (pkg.includes('enterprise') || pkg.includes('pro')) return 'enterprise';
  if (pkg.includes('standard')) return 'standard';
  if (pkg.includes('lite')) return 'lite';
  return 'free';
}

/**
 * Ambil metadata demo untuk daftar super_admin_id secara batch (menghindari N+1 query).
 */
async function getSuperAdminDemoMetaMap(superAdminIds, dbClient = prisma) {
  await ensureDemoColumns();
  const client = dbClient || prisma;
  const ids = (Array.isArray(superAdminIds) ? superAdminIds : [superAdminIds])
    .filter((id) => id !== undefined && id !== null)
    .map((id) => BigInt(id));

  const map = new Map();
  if (ids.length === 0) return map;

  try {
    const placeholders = ids.map((_, idx) => `$${idx + 1}`).join(', ');
    const rows = await client.$queryRawUnsafe(
      `SELECT super_admin_id, COALESCE(has_used_demo, false) AS has_used_demo, demo_requested_at, demo_store_estimate, demo_notes, demo_rejected_at
       FROM super_admin
       WHERE super_admin_id IN (${placeholders})`,
      ...ids
    );
    for (const row of rows || []) {
      map.set(row.super_admin_id.toString(), {
        has_used_demo: Boolean(row.has_used_demo),
        demo_requested_at: row.demo_requested_at || null,
        demo_store_estimate: row.demo_store_estimate || null,
        demo_notes: row.demo_notes || null,
        demo_rejected_at: row.demo_rejected_at || null,
      });
    }
  } catch (err) {
    console.warn('⚠️ [getSuperAdminDemoMetaMap]:', err.message);
  }
  return map;
}

/**
 * Lampirkan metadata demo ke objek super_admin secara in-place dan kembalikan list/objeknya.
 */
async function attachDemoMetaToSuperAdmins(records, dbClient = prisma) {
  const isArray = Array.isArray(records);
  const list = isArray ? records : records ? [records] : [];
  if (list.length === 0) return records;

  const metaMap = await getSuperAdminDemoMetaMap(
    list.map((sa) => sa?.super_admin_id).filter((id) => id !== undefined && id !== null),
    dbClient
  );

  for (const sa of list) {
    if (!sa || sa.super_admin_id === undefined || sa.super_admin_id === null) continue;
    const meta = metaMap.get(sa.super_admin_id.toString());
    sa.has_used_demo = meta ? meta.has_used_demo : Boolean(sa.has_used_demo);
    sa.demo_requested_at = meta ? meta.demo_requested_at : sa.demo_requested_at || null;
    sa.demo_store_estimate = meta ? meta.demo_store_estimate : sa.demo_store_estimate || null;
    sa.demo_notes = meta ? meta.demo_notes : sa.demo_notes || null;
    sa.demo_rejected_at = meta ? meta.demo_rejected_at : sa.demo_rejected_at || null;
  }

  return records;
}

/**
 * Tentukan kuota paket efektif untuk 1 record super_admin.
 * Jika paket belum dibayar atau kadaluarsa, kuota efektif turun ke 'free' (1 workspace, 1 toko).
 */
function resolvePlanQuotaForSuperAdmin(sa) {
  const sub = resolveSuperAdminSubscription(sa);
  if (sub.noPaymentRequired) {
    return PLAN_QUOTAS.internal;
  }
  if (!sub.isPaid) {
    return PLAN_QUOTAS.free;
  }
  const key = normalizePlanKey(sa?.payment_package);
  return PLAN_QUOTAS[key] || PLAN_QUOTAS.free;
}

/**
 * Cek kelayakan akun Super Admin untuk mengajukan Demo 7 Hari (hanya akun baru).
 */
async function evaluateDemoEligibility(dbClient, sa) {
  if (!sa) {
    return { eligible: false, reason: 'Akun Super Admin tidak ditemukan.' };
  }

  await attachDemoMetaToSuperAdmins(sa, dbClient);
  const sub = resolveSuperAdminSubscription(sa);

  if (sub.noPaymentRequired) {
    return { eligible: false, reason: 'Akun internal teknis tidak memerlukan pengajuan demo.' };
  }
  if (Boolean(sa.has_used_demo) || sub.isDemo) {
    return {
      eligible: false,
      reason: 'Akun ini sudah pernah menggunakan jatah Demo 7 Hari sebelumnya.',
    };
  }
  if (sub.hasPaidBefore || sa.paid_at) {
    return {
      eligible: false,
      reason: 'Akun yang sudah pernah berlangganan tidak dapat mengajukan Demo 7 Hari. Silakan pilih paket berbayar.',
    };
  }
  if (sub.paymentStatus === 'Menunggu ACC Demo') {
    return {
      eligible: false,
      reason: 'Pengajuan Demo 7 Hari Anda sedang menunggu persetujuan Divisi Teknis.',
    };
  }
  if (sub.paymentStatus !== 'Menunggu Bayar') {
    return {
      eligible: false,
      reason: 'Status akun saat ini tidak memenuhi syarat pengajuan Demo 7 Hari.',
    };
  }

  const createdMs = sa.created_at ? new Date(sa.created_at).getTime() : NaN;
  if (!Number.isFinite(createdMs) || Date.now() - createdMs > NEW_ACCOUNT_DEMO_WINDOW_MS) {
    return {
      eligible: false,
      reason: 'Akun lama yang sudah terdaftar sebelumnya tidak dapat mengajukan Demo 7 Hari. Silakan lakukan pembayaran paket.',
    };
  }

  const client = dbClient || prisma;
  const [wsCount, storeCount] = await Promise.all([
    client.workspace.count({ where: { super_admin_id: sa.super_admin_id } }),
    client.store.count({ where: { workspace: { super_admin_id: sa.super_admin_id } } }),
  ]);

  if (storeCount > 0 || wsCount > 1) {
    return {
      eligible: false,
      reason: 'Akun yang sudah memiliki toko atau data operasional lama tidak dapat mengajukan Demo 7 Hari.',
    };
  }

  if (sa.phone_number) {
    const cleanPhone = String(sa.phone_number).trim();
    if (cleanPhone) {
      const dupRows = await client.$queryRawUnsafe(
        `SELECT super_admin_id FROM super_admin
         WHERE phone_number = $1
           AND super_admin_id <> $2
           AND (COALESCE(has_used_demo, false) = true OR payment_status = 'Menunggu ACC Demo')
         LIMIT 1`,
        cleanPhone,
        sa.super_admin_id
      );
      if (dupRows && dupRows.length > 0) {
        return {
          eligible: false,
          reason: 'Nomor HP/WhatsApp ini sudah pernah digunakan untuk pengajuan Demo 7 Hari pada akun lain.',
        };
      }
    }
  }

  return { eligible: true, reason: null };
}

/**
 * Ambil snapshot penggunaan kuota dan status langganan untuk satu tenant (super_admin_id).
 */
async function getTenantQuotaSnapshot(dbClient, superAdminId, options = {}) {
  const client = dbClient || prisma;
  const { syncExpired = false } = options;

  if (!superAdminId) return null;
  const saId = BigInt(superAdminId);

  const sa = await client.super_admin.findUnique({
    where: { super_admin_id: saId },
  });
  if (!sa) return null;

  await attachDemoMetaToSuperAdmins(sa, client);
  if (syncExpired) {
    await syncExpiredSuperAdmins([sa]);
  }

  const sub = resolveSuperAdminSubscription(sa);
  const plan = resolvePlanQuotaForSuperAdmin(sa);

  const countRows = await client.$queryRawUnsafe(
    `SELECT
       (SELECT COUNT(*)::int FROM workspace WHERE super_admin_id = $1 AND status <> 'inactive') AS active_workspaces,
       (SELECT COUNT(*)::int FROM workspace WHERE super_admin_id = $1) AS total_workspaces,
       (SELECT COUNT(*)::int FROM store s INNER JOIN workspace w ON w.workspace_id = s.workspace_id WHERE w.super_admin_id = $1 AND w.status <> 'inactive' AND s.status <> 'inactive') AS active_stores,
       (SELECT COUNT(*)::int FROM store s INNER JOIN workspace w ON w.workspace_id = s.workspace_id WHERE w.super_admin_id = $1) AS total_stores`,
    saId
  );
  const counts = countRows && countRows[0] ? countRows[0] : {};
  const activeWorkspaces = Number(counts.active_workspaces || 0);
  const totalWorkspaces = Number(counts.total_workspaces || 0);
  const activeStores = Number(counts.active_stores || 0);
  const totalStores = Number(counts.total_stores || 0);

  const isWorkspaceLimitReached = !plan.unlimited && activeWorkspaces >= plan.maxWorkspaces;
  const isStoreLimitReached = !plan.unlimited && activeStores >= plan.maxStores;
  const isWorkspaceOverQuota = !plan.unlimited && activeWorkspaces > plan.maxWorkspaces;
  const isStoreOverQuota = !plan.unlimited && activeStores > plan.maxStores;

  return {
    superAdminId: sa.super_admin_id.toString(),
    superAdmin: sa,
    subscription: sub,
    plan,
    usage: {
      activeWorkspaces,
      totalWorkspaces,
      maxWorkspaces: plan.maxWorkspaces,
      activeStores,
      totalStores,
      maxStores: plan.maxStores,
    },
    isWorkspaceLimitReached,
    isStoreLimitReached,
    isWorkspaceOverQuota,
    isStoreOverQuota,
    isOverQuota: isWorkspaceOverQuota || isStoreOverQuota,
  };
}

/**
 * Helper: resolves super_admin_id pemilik dari user (Super Admin / Admin / Staff) atau workspaceId target.
 */
async function resolveTenantSuperAdminId(user, explicitWorkspaceId = null) {
  if (!user) return null;

  const roleLower = String(user.role || '').trim().toLowerCase();
  if (roleLower === 'super admin' && user.rawId && /^\d+$/.test(String(user.rawId).replace(/^sa-/, ''))) {
    return BigInt(String(user.rawId).replace(/^sa-/, ''));
  }

  const wsCandidate = explicitWorkspaceId || user.workspaceId;
  if (wsCandidate && /^\d+$/.test(String(wsCandidate).replace(/^ws-/, ''))) {
    const ws = await prisma.workspace.findUnique({
      where: { workspace_id: BigInt(String(wsCandidate).replace(/^ws-/, '')) },
      select: { super_admin_id: true },
    });
    if (ws?.super_admin_id) return ws.super_admin_id;
  }

  if ((roleLower === 'staff' || roleLower === 'auditor lapangan' || roleLower.includes('staff') || roleLower.includes('auditor')) && user.storeId) {
    const cleanStore = String(user.storeId).replace(/^(st|str|toko)-/, '');
    if (/^\d+$/.test(cleanStore)) {
      const st = await prisma.store.findUnique({
        where: { store_id: BigInt(cleanStore) },
        select: { workspace: { select: { super_admin_id: true } } },
      });
      if (st?.workspace?.super_admin_id) return st.workspace.super_admin_id;
    }
  }

  return null;
}

/**
 * Evaluasi aturan kuota dan status langganan untuk aksi pembuatan / re-aktivasi workspace atau toko.
 */
function evaluateQuotaAction(
  snapshot,
  { addWorkspaces = 0, addStores = 0, actionVerb = 'melanjutkan aksi ini' } = {}
) {
  if (!snapshot) return { blocked: false };

  const { subscription, plan, usage } = snapshot;
  if (!subscription.isPaid) {
    return {
      blocked: true,
      statusCode: 403,
      code: subscription.isExpired ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_INACTIVE',
      message: subscription.isExpired
        ? `Masa aktif paket langganan telah berakhir (Kadaluarsa). Silakan perpanjang paket untuk ${actionVerb}.`
        : `Akun perusahaan belum memiliki paket langganan aktif untuk ${actionVerb}.`,
    };
  }

  if (!plan.unlimited) {
    if (addWorkspaces > 0 && usage.activeWorkspaces + addWorkspaces > plan.maxWorkspaces) {
      return {
        blocked: true,
        statusCode: 403,
        code: 'PLAN_LIMIT_EXCEEDED',
        resource: 'workspace',
        currentPlan: plan.displayName,
        currentCount: usage.activeWorkspaces,
        maxLimit: plan.maxWorkspaces,
        message: `Paket ${plan.displayName} maksimal ${plan.maxWorkspaces} workspace aktif (saat ini: ${usage.activeWorkspaces} workspace aktif). Silakan upgrade paket atau nonaktifkan workspace lain terlebih dahulu.`,
      };
    }

    if (addStores > 0 && usage.activeStores + addStores > plan.maxStores) {
      return {
        blocked: true,
        statusCode: 403,
        code: 'PLAN_LIMIT_EXCEEDED',
        resource: 'store',
        currentPlan: plan.displayName,
        currentCount: usage.activeStores,
        maxLimit: plan.maxStores,
        message: `Paket ${plan.displayName} maksimal ${plan.maxStores} toko aktif lintas semua workspace (saat ini: ${usage.activeStores} toko aktif). Silakan upgrade paket atau nonaktifkan cabang lain terlebih dahulu.`,
      };
    }
  }

  return { blocked: false };
}

/**
 * Mengirim respons HTTP error terstandar ketika kuota paket atau status langganan menolak mutasi.
 */
function sendQuotaBlockedResponse(res, result) {
  return res.status(result.statusCode || 403).json({
    success: false,
    status: 'error',
    code: result.code,
    resource: result.resource,
    currentPlan: result.currentPlan,
    currentCount: result.currentCount,
    maxLimit: result.maxLimit,
    message: result.message,
  });
}

/**
 * Menentukan apakah tenant berhak mengakses fitur Tanya AI.
 * Hanya paket berbayar Standard Plan, Enterprise, Custom, atau Internal Teknis yang diizinkan.
 * Lite Plan, Demo 7 Hari, Free Tier, dan status belum bayar/kadaluarsa diblokir.
 */
function isAiEnabledForQuotaSnapshot(snapshot) {
  if (!snapshot) return false;
  const { subscription, plan } = snapshot;
  if (plan?.key === 'internal') return true;
  if (!subscription?.isPaid) return false;
  if (subscription.isDemo || subscription.isFreeTier) return false;
  return !['free', 'demo', 'lite'].includes(String(plan?.key || '').toLowerCase());
}

module.exports = {
  PLAN_QUOTAS,
  DEMO_DURATION_DAYS,
  NEW_ACCOUNT_DEMO_WINDOW_MS,
  ensureDemoColumns,
  normalizePlanKey,
  getSuperAdminDemoMetaMap,
  attachDemoMetaToSuperAdmins,
  resolvePlanQuotaForSuperAdmin,
  evaluateDemoEligibility,
  getTenantQuotaSnapshot,
  resolveTenantSuperAdminId,
  evaluateQuotaAction,
  sendQuotaBlockedResponse,
  isAiEnabledForQuotaSnapshot,
};
