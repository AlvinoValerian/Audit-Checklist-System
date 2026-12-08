const prisma = require('../config/prisma');
const bcrypt = require('bcrypt');
const { extractUser, bumpTokenVersion } = require('../middlewares/auth.middleware');
const { encryptImageData, decryptImageData } = require('../utils/imageCrypto');
const { encryptBinaryAttachment } = require('../utils/binaryImageCrypto');
const { syncExpiredSchedulesToDb } = require('../utils/scheduleSync');
const {
  resolveStoreTimezone,
  getStoreDateParts,
  formatTimeStringInTz,
  formatDateStringInTz,
} = require('../utils/storeTimezone');
const { toBigIntSafe, isTeknisUser } = require('../utils/teknisScope');
const {
  getTenantQuotaSnapshot,
  resolveTenantSuperAdminId,
} = require('../utils/planLimits');
const {
  sendSafeError,
  assertWorkspaceAccess,
  resolveScopedWorkspaceContext,
  assertStoreAccess,
  isStaffRole,
} = require('../utils/tenantScope');
const { findEmailConflict } = require('../utils/emailUniqueness');

/**
 * Self-healing: Pastikan kolom position dan deleted_at selalu tersedia di PostgreSQL
 */
const ensureStaffColumns = async () => {
  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS position VARCHAR(100) DEFAULT 'Auditor Lapangan';
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
    `);
  } catch (err) {
    console.warn('⚠️ [ensureStaffColumns]:', err.message);
  }
};

// Jalankan self-healing saat file dimuat
ensureStaffColumns();

/**
 * Memeriksa apakah langganan tenant pemilik gerai sedang nonaktif/kedaluwarsa.
 * Over-quota tidak memblokir pekerjaan Staff (Opsi A), hanya status belum bayar/expired/demo pending/ditolak.
 */
async function resolveStaffSubscriptionStatus(user, workspaceId) {
  if (!user || isTeknisUser(user)) {
    return { blocked: false };
  }
  const saId = await resolveTenantSuperAdminId(user, workspaceId || null);
  if (!saId) return { blocked: false };

  const snapshot = await getTenantQuotaSnapshot(prisma, saId, { syncExpired: true });
  if (!snapshot || snapshot.subscription.isPaid) {
    return { blocked: false };
  }

  const { subscription } = snapshot;
  let code = 'SUBSCRIPTION_INACTIVE';
  let message =
    'Akun perusahaan belum memiliki paket langganan aktif. Pengerjaan audit dikunci hingga Super Admin mengaktifkan paket.';

  if (subscription.isPendingDemoApproval) {
    code = 'DEMO_PENDING_APPROVAL';
    message =
      'Pengajuan Demo 7 Hari perusahaan masih menunggu persetujuan Divisi Teknis. Pengerjaan audit baru dibuka setelah demo disetujui.';
  } else if (subscription.isDemoRejected) {
    code = 'DEMO_REJECTED';
    message =
      'Pengajuan Demo 7 Hari perusahaan tidak disetujui. Hubungi Super Admin untuk mengaktifkan paket berbayar.';
  } else if (subscription.isExpired) {
    code = 'SUBSCRIPTION_EXPIRED';
    message =
      'Masa aktif langganan perusahaan Anda telah berakhir. Pengerjaan audit baru dikunci hingga Super Admin memperpanjang paket.';
  }

  return {
    blocked: true,
    code,
    paymentStatus: subscription.paymentStatus,
    message,
  };
}

/**
 * Format entitas staff PostgreSQL ke interface Frontend StaffUser
 */
const formatStaff = (row) => {
  const isInactive = row.status === 'inactive' || row.status === 'Nonaktif';

  let loc = row.city;
  if (!loc && row.address) {
    if (row.address.includes('Malang')) loc = 'Kota Malang';
    else if (row.address.includes('Surabaya')) loc = 'Kota Surabaya';
    else if (row.address.includes('Bandung')) loc = 'Kota Bandung';
    else if (row.address.includes('Jakarta')) loc = 'DKI Jakarta';
    else loc = row.address.split(',').pop()?.trim() || 'Indonesia';
  }
  if (!loc) loc = 'Indonesia';

  return {
    id: row.staff_id ? row.staff_id.toString() : '',
    rawId: row.staff_id ? row.staff_id.toString() : '',
    fullName: row.name || '',
    email: row.email || '',
    storeId: row.store_id ? row.store_id.toString() : undefined,
    storeName: row.store_name || 'Belum Ditugaskan',
    storeLocation: loc,
    position: row.position || 'Auditor Lapangan',
    status: isInactive ? 'Nonaktif' : 'Aktif',
    rawStatus: row.status || 'active',
    phone: row.phone_number || '-',
    joinDate: row.assigned_at || row.created_at
      ? new Date(row.assigned_at || row.created_at).toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '-',
    photo: row.photo || null,
    profilePicture: row.photo || null,
    storeAddress: row.address || '-',
    workspaceId: row.workspace_id ? row.workspace_id.toString() : undefined,
    workspaceName: row.workspace_name || 'Mie Gacoan Indonesia',
    adminId: row.admin_id ? row.admin_id.toString() : undefined,
    adminName: row.admin_name || null,
    deletedAt: row.deleted_at ? new Date(row.deleted_at).toISOString() : undefined,
  };
};

/**
 * GET /api/staff
 * Mengambil daftar staf dengan join store dan admin, filter workspace, search, status
 */
exports.getAllStaff = async (req, res) => {
  try {
    await ensureStaffColumns();

    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const { workspaceId, storeId, status, search } = req.query;
    const headerWsId = req.headers['x-workspace-id'];
    const requestedWsId = workspaceId || headerWsId;

    const scope = await resolveScopedWorkspaceContext(user, requestedWsId, {
      teknisUseSingleDefaultOnAll: true,
    });
    if (!scope.ok) {
      return res.status(scope.status).json({ status: 'error', message: scope.message });
    }
    if (scope.workspaceIds.length === 0) {
      return res.status(200).json({ status: 'success', total: 0, data: [] });
    }

    let query = `
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE st.workspace_id = ANY($1::bigint[])
    `;
    const params = [scope.workspaceIds];

    // Filter storeId (tervalidasi kepemilikan store)
    if (storeId && storeId !== 'all' && storeId !== 'Semua Toko') {
      const storeAccess = await assertStoreAccess(user, storeId);
      if (!storeAccess.ok) {
        return res.status(storeAccess.status).json({
          status: 'error',
          message: storeAccess.message,
        });
      }
      params.push(storeAccess.storeId);
      query += ` AND s.store_id = $${params.length}`;
    }

    // Filter status
    if (status && status !== 'Semua') {
      if (status === 'Aktif' || status === 'active') {
        query += ` AND (s.status = 'active' OR s.status = 'Aktif' OR s.status IS NULL)`;
      } else if (status === 'Nonaktif' || status === 'inactive') {
        query += ` AND (s.status = 'inactive' OR s.status = 'Nonaktif')`;
      }
    }

    // Search term
    if (search && search.trim() !== '') {
      params.push(`%${search.trim()}%`);
      const pIdx = params.length;
      query += ` AND (
        s.name ILIKE $${pIdx} 
        OR s.email ILIKE $${pIdx} 
        OR st.store_name ILIKE $${pIdx} 
        OR st.city ILIKE $${pIdx} 
        OR st.address ILIKE $${pIdx}
      )`;
    }

    query += ` ORDER BY s.staff_id ASC`;

    const rows = await prisma.$queryRawUnsafe(query, ...params);
    const data = rows.map(formatStaff);

    return res.status(200).json({
      status: 'success',
      total: data.length,
      data,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memuat data staf');
  }
};

/**
 * GET /api/staff/:id
 * Mengambil detail staf berdasarkan staff_id
 */
exports.getStaffById = async (req, res) => {
  try {
    await ensureStaffColumns();
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const { id } = req.params;
    const cleanId = toBigIntSafe(id, ['staff-']);
    if (!cleanId) {
      return res.status(400).json({
        status: 'error',
        message: 'Format ID staf tidak valid',
      });
    }

    const query = `
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE s.staff_id = $1
      LIMIT 1
    `;

    const rows = await prisma.$queryRawUnsafe(query, cleanId);
    if (!rows || rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Data staf tidak ditemukan',
      });
    }

    const access = await assertWorkspaceAccess(user, rows[0].workspace_id);
    if (!access.ok) {
      return res.status(access.status === 400 ? 403 : access.status).json({
        status: 'error',
        message: access.message || 'Anda tidak memiliki akses ke data staf milik tenant lain',
      });
    }

    return res.status(200).json({
      status: 'success',
      data: formatStaff(rows[0]),
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memuat detail staf');
  }
};

/**
 * POST /api/staff
 * Menambahkan staf baru ke database PostgreSQL
 */
exports.createStaff = async (req, res) => {
  try {
    await ensureStaffColumns();

    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }

    const {
      fullName,
      email,
      storeId,
      storeName,
      position = 'Auditor Lapangan',
      status = 'Aktif',
      phone,
      password,
      workspaceId,
    } = req.body;

    if (!fullName || !fullName.trim()) {
      return res.status(400).json({
        status: 'error',
        message: 'Nama lengkap staf wajib diisi',
      });
    }

    if (!email || !email.trim()) {
      return res.status(400).json({
        status: 'error',
        message: 'Email staf wajib diisi',
      });
    }

    const rawPassword = typeof password === 'string' ? password.trim() : '';
    if (!rawPassword || rawPassword.length < 6) {
      return res.status(400).json({
        status: 'error',
        message: 'Password staf wajib diisi minimal 6 karakter',
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Cek duplikasi email lintas tabel staff, admin, dan super_admin
    const emailConflict = await findEmailConflict(cleanEmail);

    if (emailConflict) {
      return res.status(400).json({
        status: 'error',
        message:
          emailConflict.table === 'staff'
            ? `Email "${cleanEmail}" sudah terdaftar untuk staf lain.`
            : `Email "${cleanEmail}" sudah terdaftar dalam sistem (${emailConflict.role}). Gunakan email lain.`,
      });
    }

    const rawActiveWsId = workspaceId || req.headers['x-workspace-id'] || req.query.workspaceId;
    const scope = await resolveScopedWorkspaceContext(user, rawActiveWsId, {
      teknisUseSingleDefaultOnAll: true,
    });
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }

    const storeScopeFilter = scope.prismaWorkspaceWhere.workspace_id
      ? { workspace_id: scope.prismaWorkspaceWhere.workspace_id }
      : { workspace: scope.prismaWorkspaceWhere };

    // Resolusi Store STRICTLY dalam ruang lingkup tenant milik user
    let resolvedStore = null;
    if (storeId) {
      const storeAccess = await assertStoreAccess(user, storeId);
      if (!storeAccess.ok) {
        return res.status(storeAccess.status).json({
          status: 'error',
          message: storeAccess.message,
        });
      }
      resolvedStore = storeAccess.store;
    }

    if (!resolvedStore && storeName && scope.workspaceIds.length > 0) {
      resolvedStore = await prisma.store.findFirst({
        where: {
          store_name: { equals: storeName.trim(), mode: 'insensitive' },
          ...(scope.targetWorkspaceId ? { workspace_id: scope.targetWorkspaceId } : storeScopeFilter),
        },
      });
    }

    if (!resolvedStore && scope.workspaceIds.length > 0) {
      resolvedStore = await prisma.store.findFirst({
        where: scope.targetWorkspaceId ? { workspace_id: scope.targetWorkspaceId } : storeScopeFilter,
        orderBy: { store_id: 'asc' },
      });
    }

    if (!resolvedStore) {
      return res.status(400).json({
        status: 'error',
        message: 'Toko penempatan belum tersedia pada workspace ini. Harap tambahkan toko terlebih dahulu.',
      });
    }

    // Validasi Workspace: jika workspace dinonaktifkan, hentikan penambahan staf
    if (resolvedStore && resolvedStore.workspace_id) {
      const ws = await prisma.workspace.findUnique({
        where: { workspace_id: resolvedStore.workspace_id },
        select: { status: true },
      });
      if (ws && (ws.status === 'inactive' || ws.status === 'Nonaktif')) {
        return res.status(403).json({
          status: 'error',
          message: 'Workspace ini sedang dinonaktifkan. Seluruh sistem operasional dan penambahan staf diberhentikan.',
        });
      }
    }

    // Pastikan store memiliki admin_id valid dalam workspace yang sama
    let targetAdminId = resolvedStore.admin_id;
    if (!targetAdminId && resolvedStore.workspace_id) {
      const wsAdmin = await prisma.admin.findFirst({
        where: { workspace_id: resolvedStore.workspace_id },
        select: { admin_id: true },
      });
      if (wsAdmin) targetAdminId = wsAdmin.admin_id;
    }

    if (!targetAdminId) {
      return res.status(400).json({
        status: 'error',
        message: 'Admin penanggung jawab toko belum tersedia pada workspace ini.',
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    const dbStatus = (status === 'Nonaktif' || status === 'inactive') ? 'inactive' : 'active';
    const cleanPhone = phone ? phone.trim() : null;

    // Insert menggunakan SQL Raw agar kolom position & deleted_at terisi aman
    const insertQuery = `
      INSERT INTO staff (
        store_id, admin_id, email, name, phone_number, password, status, position, assigned_at, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW(), NOW())
      RETURNING *
    `;

    const insertedRows = await prisma.$queryRawUnsafe(
      insertQuery,
      resolvedStore.store_id,
      targetAdminId,
      cleanEmail,
      fullName.trim(),
      cleanPhone,
      hashedPassword,
      dbStatus,
      position || 'Auditor Lapangan'
    );

    const inserted = insertedRows[0];

    // Ambil full dengan join store
    const fullRows = await prisma.$queryRawUnsafe(`
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE s.staff_id = $1
    `, inserted.staff_id);

    const formatted = formatStaff(fullRows[0]);

    return res.status(201).json({
      status: 'success',
      message: `Staf ${formatted.fullName} berhasil ditambahkan`,
      data: formatted,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal menambahkan staf baru');
  }
};

/**
 * PUT /api/staff/:id
 * Mengupdate data staf
 */
exports.updateStaff = async (req, res) => {
  try {
    await ensureStaffColumns();
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const { id } = req.params;
    const cleanId = toBigIntSafe(id, ['staff-']);
    if (!cleanId) {
      return res.status(400).json({
        status: 'error',
        message: 'Format ID staf tidak valid',
      });
    }

    const {
      fullName,
      email,
      storeId,
      storeName,
      position,
      status,
      phone,
      password,
      photo,
    } = req.body;

    // Cek keberadaan staf
    const existing = await prisma.staff.findUnique({
      where: { staff_id: cleanId },
      include: { store: { select: { workspace_id: true } } },
    });

    if (!existing) {
      return res.status(404).json({
        status: 'error',
        message: 'Data staf tidak ditemukan',
      });
    }

    const access = await assertWorkspaceAccess(user, existing.store?.workspace_id);
    if (!access.ok) {
      return res.status(access.status === 400 ? 403 : access.status).json({
        status: 'error',
        message: access.message || 'Anda tidak memiliki akses untuk mengubah data staf milik tenant lain.',
      });
    }

    // Jika email diisi/diubah, pastikan tidak bentrok lintas tabel (staff, admin, super_admin)
    if (email && email.trim()) {
      const nextEmail = email.trim().toLowerCase();
      const emailConflict = await findEmailConflict(nextEmail, { staffId: cleanId });
      if (emailConflict) {
        return res.status(400).json({
          status: 'error',
          message:
            emailConflict.table === 'staff'
              ? `Email "${email.trim()}" sudah digunakan staf lain.`
              : `Email "${email.trim()}" sudah digunakan oleh akun ${emailConflict.role} lain di sistem.`,
        });
      }
    }

    // Resolusi Store baru jika disediakan (ketat dalam ruang lingkup tenant milik user)
    let resolvedStoreId = existing.store_id;
    let resolvedAdminId = existing.admin_id;

    if (storeId) {
      const storeAccess = await assertStoreAccess(user, storeId);
      if (!storeAccess.ok) {
        return res.status(storeAccess.status).json({
          status: 'error',
          message: storeAccess.message,
        });
      }
      resolvedStoreId = storeAccess.store.store_id;
      resolvedAdminId = storeAccess.store.admin_id || resolvedAdminId;
    } else if (storeName && existing.store?.workspace_id) {
      const s = await prisma.store.findFirst({
        where: {
          store_name: { equals: storeName.trim(), mode: 'insensitive' },
          workspace_id: existing.store.workspace_id,
        },
      });
      if (s) {
        resolvedStoreId = s.store_id;
        resolvedAdminId = s.admin_id || resolvedAdminId;
      }
    }

    const newName = fullName !== undefined ? fullName.trim() : existing.name;
    const newEmail = email !== undefined ? email.trim().toLowerCase() : existing.email;
    const newPhone = phone !== undefined ? phone.trim() : existing.phone_number;
    const newPosition = position !== undefined ? position : (existing.position || 'Auditor Lapangan');

    let newStatus = existing.status;
    let newDeletedAt = existing.deleted_at;
    if (status !== undefined) {
      if (status === 'Nonaktif' || status === 'inactive') {
        newStatus = 'inactive';
        newDeletedAt = new Date();
      } else {
        newStatus = 'active';
        newDeletedAt = null;
      }
    }

    let passwordClause = '';
    const params = [
      resolvedStoreId,
      resolvedAdminId,
      newName,
      newEmail,
      newPhone,
      newStatus,
      newPosition,
      newDeletedAt,
    ];

    let photoClause = '';
    if (photo !== undefined) {
      const encryptedPhoto = photo ? encryptImageData(photo) : null;
      params.push(encryptedPhoto);
      photoClause = `, photo = $${params.length}`;
    }

    let hasPasswordChange = false;
    if (password && password.trim() !== '') {
      const cleanPass = password.trim();
      if (cleanPass.length < 6) {
        return res.status(400).json({
          status: 'error',
          message: 'Password baru minimal 6 karakter',
        });
      }
      const hashed = await bcrypt.hash(cleanPass, 10);
      params.push(hashed);
      passwordClause = `, password = $${params.length}`;
      hasPasswordChange = true;
    }

    params.push(cleanId);
    const idIdx = params.length;

    const updateQuery = `
      UPDATE staff
      SET 
        store_id = $1,
        admin_id = $2,
        name = $3,
        email = $4,
        phone_number = $5,
        status = $6,
        position = $7,
        deleted_at = $8,
        updated_at = NOW()
        ${photoClause}
        ${passwordClause}
      WHERE staff_id = $${idIdx}
    `;

    await prisma.$executeRawUnsafe(updateQuery, ...params);

    if (newStatus === 'inactive' || hasPasswordChange) {
      await bumpTokenVersion({ rawId: cleanId.toString(), role: 'Staff' });
    }

    // Ambil full hasil update
    const fullRows = await prisma.$queryRawUnsafe(`
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE s.staff_id = $1
    `, cleanId);

    const formatted = formatStaff(fullRows[0]);

    return res.status(200).json({
      status: 'success',
      message: `Data staf ${formatted.fullName} berhasil diperbarui`,
      data: formatted,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memperbarui data staf');
  }
};

/**
 * PATCH /api/staff/:id/restore
 * Mengaktifkan kembali staf yang dinonaktifkan
 */
exports.restoreStaff = async (req, res) => {
  try {
    await ensureStaffColumns();
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const { id } = req.params;
    const cleanId = toBigIntSafe(id, ['staff-']);
    if (!cleanId) {
      return res.status(400).json({
        status: 'error',
        message: 'Format ID staf tidak valid',
      });
    }

    const existingRows = await prisma.$queryRawUnsafe(`
      SELECT s.staff_id, st.workspace_id
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      WHERE s.staff_id = $1
      LIMIT 1
    `, cleanId);

    if (!existingRows || existingRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Staf tidak ditemukan',
      });
    }

    const access = await assertWorkspaceAccess(user, existingRows[0].workspace_id);
    if (!access.ok) {
      return res.status(access.status === 400 ? 403 : access.status).json({
        status: 'error',
        message: access.message || 'Anda tidak memiliki akses untuk memulihkan staf milik tenant lain.',
      });
    }

    await prisma.$executeRawUnsafe(`
      UPDATE staff
      SET status = 'active', deleted_at = NULL, updated_at = NOW()
      WHERE staff_id = $1
    `, cleanId);

    const fullRows = await prisma.$queryRawUnsafe(`
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE s.staff_id = $1
    `, cleanId);

    const formatted = formatStaff(fullRows[0]);

    return res.status(200).json({
      status: 'success',
      message: `Staf ${formatted.fullName} berhasil diaktifkan kembali`,
      data: formatted,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal mengaktifkan kembali staf');
  }
};

/**
 * DELETE /api/staff/:id
 * Soft delete (menonaktifkan) staf atau permanent delete
 */
exports.deleteStaff = async (req, res) => {
  try {
    await ensureStaffColumns();
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const { id } = req.params;
    const cleanId = toBigIntSafe(id, ['staff-']);
    if (!cleanId) {
      return res.status(400).json({
        status: 'error',
        message: 'Format ID staf tidak valid',
      });
    }
    const isPermanent = req.query.permanent === 'true';

    const existingRows = await prisma.$queryRawUnsafe(`
      SELECT s.staff_id, st.workspace_id
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      WHERE s.staff_id = $1
      LIMIT 1
    `, cleanId);

    if (!existingRows || existingRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Staf tidak ditemukan',
      });
    }

    const access = await assertWorkspaceAccess(user, existingRows[0].workspace_id);
    if (!access.ok) {
      return res.status(access.status === 400 ? 403 : access.status).json({
        status: 'error',
        message: access.message || 'Anda tidak memiliki akses untuk menonaktifkan staf milik tenant lain.',
      });
    }

    if (isPermanent) {
      await prisma.$executeRawUnsafe(`
        DELETE FROM staff WHERE staff_id = $1
      `, cleanId);

      return res.status(200).json({
        status: 'success',
        message: 'Data staf berhasil dihapus permanen',
      });
    }

    // Soft delete: status = 'inactive', deleted_at = NOW()
    await prisma.$executeRawUnsafe(`
      UPDATE staff
      SET status = 'inactive', deleted_at = NOW(), updated_at = NOW()
      WHERE staff_id = $1
    `, cleanId);

    await bumpTokenVersion({ rawId: cleanId.toString(), role: 'Staff' });

    const fullRows = await prisma.$queryRawUnsafe(`
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE s.staff_id = $1
    `, cleanId);

    const formatted = fullRows && fullRows.length > 0 ? formatStaff(fullRows[0]) : null;

    return res.status(200).json({
      status: 'success',
      message: `Staf ${formatted ? formatted.fullName : ''} berhasil dinonaktifkan`,
      data: formatted,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal menonaktifkan staf');
  }
};

/**
 * PATCH /api/staff/:id/status
 * Toggle status staf (Aktif <-> Nonaktif)
 */
exports.toggleStatus = async (req, res) => {
  try {
    await ensureStaffColumns();
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const { id } = req.params;
    const cleanId = toBigIntSafe(id, ['staff-']);
    if (!cleanId) {
      return res.status(400).json({
        status: 'error',
        message: 'Format ID staf tidak valid',
      });
    }

    const rows = await prisma.$queryRawUnsafe(`
      SELECT s.status, st.workspace_id
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      WHERE s.staff_id = $1
    `, cleanId);
    if (!rows || rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Staf tidak ditemukan',
      });
    }

    const access = await assertWorkspaceAccess(user, rows[0].workspace_id);
    if (!access.ok) {
      return res.status(access.status === 400 ? 403 : access.status).json({
        status: 'error',
        message: access.message || 'Anda tidak memiliki akses untuk mengubah status staf milik tenant lain.',
      });
    }

    const currentStatus = rows[0].status;
    const nextStatus = (currentStatus === 'inactive' || currentStatus === 'Nonaktif') ? 'active' : 'inactive';
    const nextDeletedAt = nextStatus === 'inactive' ? new Date() : null;

    await prisma.$executeRawUnsafe(`
      UPDATE staff
      SET status = $1, deleted_at = $2, updated_at = NOW()
      WHERE staff_id = $3
    `, nextStatus, nextDeletedAt, cleanId);

    if (nextStatus === 'inactive') {
      await bumpTokenVersion({ rawId: cleanId.toString(), role: 'Staff' });
    }

    const fullRows = await prisma.$queryRawUnsafe(`
      SELECT 
        s.*,
        st.store_name,
        st.city,
        st.address,
        st.workspace_id,
        a.name AS admin_name,
        w.company_name AS workspace_name
      FROM staff s
      LEFT JOIN store st ON s.store_id = st.store_id
      LEFT JOIN admin a ON s.admin_id = a.admin_id
      LEFT JOIN workspace w ON st.workspace_id = w.workspace_id
      WHERE s.staff_id = $1
    `, cleanId);

    const formatted = formatStaff(fullRows[0]);

    return res.status(200).json({
      status: 'success',
      message: `Status staf ${formatted.fullName} diubah menjadi ${formatted.status}`,
      data: formatted,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal mengubah status staf');
  }
};

const formatTimeString = (time, rawTimeZone = 'Asia/Jakarta') =>
  formatTimeStringInTz(time, rawTimeZone);

const formatDateString = (date, rawTimeZone = 'Asia/Jakarta') =>
  formatDateStringInTz(date, rawTimeZone);

/**
 * Helper untuk mengambil kolom tambahan staff (position, deleted_at)
 * yang belum didefinisikan pada Prisma schema statik
 */
const getStaffExtra = async (staffId) => {
  if (!staffId) return {};
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT staff_id, position, deleted_at FROM staff WHERE staff_id = $1 LIMIT 1`,
      staffId
    );
    return rows && rows[0] ? rows[0] : {};
  } catch (e) {
    return {};
  }
};

const getStaffExtrasMap = async (staffIds = []) => {
  const map = new Map();
  const uniqueIds = Array.from(new Set(staffIds.filter(Boolean).map((id) => id.toString())));
  if (uniqueIds.length === 0) return map;
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT staff_id, position, deleted_at FROM staff WHERE staff_id = ANY($1::bigint[])`,
      uniqueIds.map((id) => BigInt(id))
    );
    for (const r of rows || []) {
      map.set(r.staff_id.toString(), r);
    }
  } catch (e) {}
  return map;
};

const getWibDateParts = (date = new Date(), rawTimeZone = 'Asia/Jakarta') =>
  getStoreDateParts(date, rawTimeZone);

const DAY_NAME_SHORT_MAP = {
  senin: 'Sen',
  sen: 'Sen',
  selasa: 'Sel',
  sel: 'Sel',
  rabu: 'Rab',
  rab: 'Rab',
  kamis: 'Kam',
  kam: 'Kam',
  jumat: 'Jum',
  "jum'at": 'Jum',
  jum: 'Jum',
  sabtu: 'Sab',
  sab: 'Sab',
  minggu: 'Min',
  min: 'Min',
};

const normalizeDayToken = (day) => {
  const key = String(day || '').trim().toLowerCase();
  return DAY_NAME_SHORT_MAP[key] || String(day || '').trim();
};

const parseSelectedDays = (selectedDaysRaw) => {
  if (!selectedDaysRaw) return [];
  if (Array.isArray(selectedDaysRaw)) return selectedDaysRaw.map(normalizeDayToken).filter(Boolean);
  if (typeof selectedDaysRaw === 'string') {
    try {
      const parsed = JSON.parse(selectedDaysRaw);
      if (Array.isArray(parsed)) return parsed.map(normalizeDayToken).filter(Boolean);
    } catch {}
    return selectedDaysRaw.split(',').map(normalizeDayToken).filter(Boolean);
  }
  return [];
};

const normalizeRecurrence = (repeatTime) => {
  const val = (repeatTime || '').toString().trim().toLowerCase();
  if (val === 'daily' || val === 'setiap hari' || val === 'harian') return 'daily';
  if (val === 'custom' || val === 'weekly' || val === 'hari tertentu' || val === 'mingguan') return 'custom';
  return 'once';
};

const isRecurringSchedule = (schedule) => normalizeRecurrence(schedule?.repeat_time) !== 'once';

const doesScheduleApplyOnDate = (schedule, targetDateStr, targetDayShort) => {
  if (!schedule) return false;
  const scheduleDateStr = formatDateString(schedule.start_date);
  if (scheduleDateStr && scheduleDateStr > targetDateStr) return false;

  const rec = normalizeRecurrence(schedule.repeat_time);
  const isRec = rec !== 'once';

  if (schedule.end_date) {
    const scheduleEndDateStr = formatDateString(schedule.end_date);
    if (scheduleEndDateStr && (!isRec || scheduleEndDateStr > scheduleDateStr) && scheduleEndDateStr < targetDateStr) {
      return false;
    }
  }

  if (rec === 'daily') return true;
  if (rec === 'custom') {
    const selectedDays = parseSelectedDays(schedule.selected_days);
    if (selectedDays.length === 0) return true;
    return selectedDays.some((d) => d.toLowerCase() === targetDayShort.toLowerCase());
  }
  return scheduleDateStr === targetDateStr;
};

const getActiveHolidaysOnDate = async (targetDateStr, workspaceIds = null) => {
  try {
    if (Array.isArray(workspaceIds) && workspaceIds.length > 0) {
      return await prisma.$queryRawUnsafe(`
        SELECT * FROM store_holiday
        WHERE deleted_at IS NULL
          AND status != 'Dibatalkan'
          AND start_date <= $1::date
          AND end_date >= $1::date
          AND workspace_id = ANY($2::bigint[])
      `, targetDateStr, workspaceIds);
    }
    return await prisma.$queryRawUnsafe(`
      SELECT * FROM store_holiday
      WHERE deleted_at IS NULL
        AND status != 'Dibatalkan'
        AND start_date <= $1::date
        AND end_date >= $1::date
    `, targetDateStr);
  } catch (e) {
    return [];
  }
};

const evaluateHolidayForSchedule = (schedule, targetDateStr, storeHolidays = [], fallbackStoreName = '') => {
  if (!schedule) return { isHoliday: false, reason: null, matchedStoreHoliday: null, matchedException: null };
  const sIdStr = schedule.schedule_id.toString();
  const sStoreId = schedule.store_id ? schedule.store_id.toString() : '';
  const sWorkspaceId = schedule.store?.workspace_id ? schedule.store.workspace_id.toString() : '';
  const sStoreName = (schedule.store?.store_name || fallbackStoreName || '').trim().toLowerCase();

  const matchedException = (schedule.schedule_exception || []).find((e) => {
    if (e.is_skip === false) return false;
    const eStart = formatDateString(e.start_date);
    const eEnd = formatDateString(e.end_date);
    if (!eStart || !eEnd) return false;
    return targetDateStr >= eStart && targetDateStr <= eEnd;
  }) || null;

  const matchedStoreHoliday = (storeHolidays || []).find((h) => {
    const hStoreId = h.store_id ? h.store_id.toString() : '';
    const hWorkspaceId = h.workspace_id ? h.workspace_id.toString() : '';
    const hStoreName = (h.store_name || '').trim().toLowerCase();
    const sameWorkspace = Boolean(hWorkspaceId && sWorkspaceId && hWorkspaceId === sWorkspaceId);
    const storeMatches =
      (hStoreId && hStoreId === sStoreId) ||
      (sameWorkspace && !hStoreId && hStoreName && hStoreName === sStoreName);
    if (!storeMatches) return false;

    const lType = h.libur_type || 'full';
    if (lType === 'full') return true;

    let hSchedules = [];
    if (Array.isArray(h.schedules)) hSchedules = h.schedules.map((id) => String(id).replace(/^sch-/, ''));
    else if (typeof h.schedules === 'string') {
      try {
        hSchedules = JSON.parse(h.schedules).map((id) => String(id).replace(/^sch-/, ''));
      } catch {
        hSchedules = [];
      }
    }
    return hSchedules.includes(sIdStr);
  }) || null;

  const isStatusHoliday = schedule.status === 'Libur' || Boolean(schedule.notes?.toLowerCase().includes('libur'));
  const isHoliday = Boolean(matchedException) || Boolean(matchedStoreHoliday) || isStatusHoliday;
  const reason = matchedStoreHoliday?.reason || matchedException?.note || matchedException?.reason || schedule.notes || 'Toko Sedang Libur';

  return { isHoliday, reason, matchedStoreHoliday, matchedException };
};

/**
 * GET /api/staff/my-schedules
 * Mengambil jadwal audit & checklist harian untuk staf lapangan yang sedang login
 * Terhubung langsung secara real-time ke tabel PostgreSQL `schedule`
 */
exports.getMySchedules = async (req, res) => {
  try {
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }

    let staffId = null;
    let storeId = null;
    let targetWorkspaceId = null;
    let activeStore = null;
    let staffName = user.fullName || 'Staf Lapangan';
    let storeName = 'Toko Cabang';
    let storeLocation = 'Kota Malang';
    let storeCode = 'ST-01';
    let staffPosition = user.position || 'Auditor Lapangan';
    let staffPhoto = user.profilePicture || null;

    const isStaffUser = isStaffRole(user);

    const storeLiteSelect = {
      store_id: true,
      store_name: true,
      address: true,
      city: true,
      workspace_id: true,
      time_zone: true,
    };

    // 1. Jika Staff: identifikasi STRICT dari JWT/DB user.rawId, tolak cross-store spoofing
    if (isStaffUser) {
      const cleanStaffId = toBigIntSafe(user.rawId, ['staff-']);
      if (!cleanStaffId) {
        return res.status(403).json({ status: 'error', message: 'Identitas staf tidak valid.' });
      }
      const st = await prisma.staff.findUnique({
        where: { staff_id: cleanStaffId },
        select: {
          staff_id: true,
          name: true,
          status: true,
          store_id: true,
          photo: true,
          store: { select: storeLiteSelect },
        },
      });
      if (!st) {
        return res.status(404).json({ status: 'error', message: 'Akun staf tidak ditemukan.' });
      }
      const extra = await getStaffExtra(st.staff_id);
      if (extra.deleted_at || st.status === 'inactive' || st.status === 'Nonaktif') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_INACTIVE',
          message: 'Akun staf Anda berstatus Nonaktif atau telah dihapus. Hubungi Admin untuk mengaktifkan kembali.',
        });
      }

      if (req.query.storeId) {
        const reqStoreId = toBigIntSafe(req.query.storeId, ['str-', 'st-', 'toko-']);
        if (!reqStoreId || (st.store_id && reqStoreId !== st.store_id)) {
          return res.status(403).json({
            status: 'error',
            message: 'Anda hanya diperbolehkan mengakses jadwal gerai penugasan Anda sendiri.',
          });
        }
      }

      staffId = st.staff_id;
      storeId = st.store_id;
      activeStore = st.store || null;
      targetWorkspaceId = st.store?.workspace_id || null;
      staffName = st.name;
      staffPosition = extra.position || 'Auditor Lapangan';
      staffPhoto = st.photo || staffPhoto;
      if (st.store) {
        storeName = st.store.store_name;
        storeLocation = st.store.address || st.store.city || 'Cabang';
        storeCode = `ST-${st.store.store_id.toString()}`;
      }
    } else {
      // Manager Preview (Admin / Super Admin / Divisi Teknis): Wajib dalam cakupan workspace tenant user
      if (req.query.staffId) {
        const cleanStaffId = toBigIntSafe(req.query.staffId, ['staff-']);
        if (!cleanStaffId) {
          return res.status(400).json({ status: 'error', message: 'Format ID staf tidak valid.' });
        }
        const st = await prisma.staff.findUnique({
          where: { staff_id: cleanStaffId },
          select: {
            staff_id: true,
            name: true,
            store_id: true,
            photo: true,
            store: { select: storeLiteSelect },
          },
        });
        if (!st) {
          return res.status(404).json({ status: 'error', message: 'Staf tidak ditemukan.' });
        }
        const access = await assertWorkspaceAccess(user, st.store?.workspace_id);
        if (!access.ok) {
          return res.status(access.status === 400 ? 403 : access.status).json({
            status: 'error',
            message: access.message,
          });
        }
        const extra = await getStaffExtra(st.staff_id);
        staffId = st.staff_id;
        storeId = st.store_id;
        activeStore = st.store || null;
        targetWorkspaceId = st.store?.workspace_id || null;
        staffName = st.name;
        staffPosition = extra.position || 'Auditor Lapangan';
        staffPhoto = st.photo || null;
        if (st.store) {
          storeName = st.store.store_name;
          storeLocation = st.store.address || st.store.city || 'Cabang';
          storeCode = `ST-${st.store.store_id.toString()}`;
        }
      } else if (req.query.storeId || req.headers['x-store-id']) {
        const stAccess = await assertStoreAccess(user, req.query.storeId || req.headers['x-store-id']);
        if (!stAccess.ok) {
          return res.status(stAccess.status).json({ status: 'error', message: stAccess.message });
        }
        storeId = stAccess.store.store_id;
        targetWorkspaceId = stAccess.store.workspace_id;
      } else {
        const scope = await resolveScopedWorkspaceContext(
          user,
          req.query.workspaceId || req.headers['x-workspace-id'],
          { teknisUseSingleDefaultOnAll: true }
        );
        if (!scope.ok) {
          return res.status(scope.status).json({ status: 'error', message: scope.message });
        }
        if (scope.workspaceIds.length > 0) {
          const storeScopeFilter = scope.prismaWorkspaceWhere.workspace_id
            ? { workspace_id: scope.prismaWorkspaceWhere.workspace_id }
            : { workspace: scope.prismaWorkspaceWhere };
          const firstScopedStore = await prisma.store.findFirst({
            where: scope.targetWorkspaceId ? { workspace_id: scope.targetWorkspaceId } : storeScopeFilter,
            select: storeLiteSelect,
            orderBy: { store_id: 'asc' },
          });
          if (firstScopedStore) {
            storeId = firstScopedStore.store_id;
            targetWorkspaceId = firstScopedStore.workspace_id;
            activeStore = firstScopedStore;
          }
        }
      }
    }

    const targetStoreId = storeId;
    if (!targetStoreId) {
      return res.status(200).json({
        status: 'success',
        data: {
          staff: {
            name: staffName,
            shift: staffPosition || 'Auditor Lapangan',
            dateFormatted: getWibDateParts(new Date()).formattedDateLong,
            photo: staffPhoto || null,
          },
          store: null,
          progress: {
            completed: 0,
            total: 0,
            expired: 0,
            late: 0,
            percentage: 0,
            label: 'Belum ada gerai yang ditugaskan',
          },
          schedules: [],
        },
      });
    }

    // Ambil data toko hanya jika belum didapat dari langkah otorisasi
    if (!activeStore || activeStore.store_id !== targetStoreId) {
      activeStore = await prisma.store.findUnique({
        where: { store_id: targetStoreId },
        select: storeLiteSelect,
      });
    }
    const activeStoreRawTz = activeStore?.time_zone || null;
    const activeStoreTz = resolveStoreTimezone(activeStoreRawTz);
    if (activeStore) {
      storeId = activeStore.store_id;
      targetWorkspaceId = activeStore.workspace_id;
      storeName = activeStore.store_name;
      storeLocation = activeStore.address || activeStore.city || 'Cabang';
      storeCode = `ST-${activeStore.store_id.toString()}`;
    }

    // 2. Kriteria pencarian jadwal dari database: HANYA untuk toko yang dinaungi
    const where = {
      deleted_at: null,
      status: { notIn: ['cancelled', 'inactive', 'Dibatalkan', 'Nonaktif'] },
      store_id: targetStoreId,
    };

    // Jalankan auto-sync kedaluwarsa di background agar tampilan jadwal hari ini langsung terbuka cepat
    syncExpiredSchedulesToDb({ storeId: targetStoreId, staffId }).catch((err) => {
      console.warn('⚠️ [getMySchedules sync]:', err.message);
    });

    // 3. Query schedule ringkas dulu (tanpa blob attachment / store_picture), baru tarik detail hari ini secara paralel
    const schedules = await prisma.schedule.findMany({
      where,
      select: {
        schedule_id: true,
        store_id: true,
        template_id: true,
        title: true,
        notes: true,
        status: true,
        start_date: true,
        end_date: true,
        start_time: true,
        end_time: true,
        repeat_time: true,
        selected_days: true,
        schedule_exception: {
          select: {
            start_date: true,
            end_date: true,
            is_skip: true,
            note: true,
          },
        },
      },
      orderBy: [
        { start_date: 'desc' },
        { start_time: 'asc' },
      ],
    });

    // Waktu realtime saat ini mengikuti zona waktu toko masing-masing (WIB / WITA / WIT)
    const now = new Date();
    const headerTzNow = getStoreDateParts(now, activeStoreTz.iana);
    const todayFormatted = headerTzNow.formattedDateLong;

    // 4. Filter HANYA jadwal yang berlaku hari ini (realtime sesuai zona waktu toko)
    const todaySchedules = schedules.filter((s) =>
      doesScheduleApplyOnDate(s, headerTzNow.dateStr, headerTzNow.dayOfWeekShort)
    );

    const todayScheduleIds = todaySchedules.map((s) => s.schedule_id);
    const todayTemplateIds = [
      ...new Set(todaySchedules.map((s) => s.template_id).filter(Boolean)),
    ];
    const recentReportCutoff = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

    // Ambil template, laporan hari ini (tanpa file_url Bytes!), libur toko, dan status langganan secara paralel
    const [templatesList, recentReportsList, todayStoreHolidays, subscriptionLock] = await Promise.all([
      todayTemplateIds.length > 0
        ? prisma.checklist_template.findMany({
            where: { template_id: { in: todayTemplateIds } },
            select: {
              template_id: true,
              template_name: true,
              description: true,
              template_category: {
                orderBy: { sort_order: 'asc' },
                select: {
                  template_task: {
                    orderBy: { sort_order: 'asc' },
                    select: {
                      task_id: true,
                      task_description: true,
                      is_photo_required: true,
                      priority: true,
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      todayScheduleIds.length > 0
        ? prisma.checklist_report.findMany({
            where: {
              schedule_id: { in: todayScheduleIds },
              OR: [
                { completed_at: { gte: recentReportCutoff } },
                { created_at: { gte: recentReportCutoff } },
              ],
            },
            select: {
              report_id: true,
              schedule_id: true,
              status: true,
              completed_at: true,
              created_at: true,
              staff: { select: { name: true } },
              attachment: {
                where: {
                  OR: [{ file_type: 'signature' }, { signer_name: { not: null } }],
                },
                select: { file_type: true, signer_name: true },
              },
            },
            orderBy: { created_at: 'desc' },
          })
        : Promise.resolve([]),
      getActiveHolidaysOnDate(
        headerTzNow.dateStr,
        targetWorkspaceId ? [targetWorkspaceId] : null
      ),
      resolveStaffSubscriptionStatus(user, targetWorkspaceId),
    ]);

    const templateMap = new Map(templatesList.map((t) => [t.template_id.toString(), t]));
    const reportsByScheduleMap = new Map();
    for (const rep of recentReportsList) {
      const k = rep.schedule_id.toString();
      if (!reportsByScheduleMap.has(k)) reportsByScheduleMap.set(k, []);
      reportsByScheduleMap.get(k).push(rep);
    }

    todaySchedules.forEach((s) => {
      s.store = activeStore;
      s.checklist_template = s.template_id ? templateMap.get(s.template_id.toString()) || null : null;
      s.checklist_report = reportsByScheduleMap.get(s.schedule_id.toString()) || [];
    });

    // 5. Transformasi data jadwal real hari ini dari database
    const resolveAdminInstruction = (schedule) => {
      const scheduleNotes = typeof schedule?.notes === 'string' ? schedule.notes.trim() : '';
      if (scheduleNotes) return scheduleNotes;
      const templateDesc =
        typeof schedule?.checklist_template?.description === 'string'
          ? schedule.checklist_template.description.trim()
          : '';
      return templateDesc;
    };

    const scheduleItems = todaySchedules.map((s) => {
      const storeTz = resolveStoreTimezone(s.store?.time_zone || activeStoreRawTz);
      const tzNow = getStoreDateParts(now, storeTz.iana);
      const todayStr = tzNow.dateStr;
      const currentMinutes = tzNow.currentMinutes;

      const startTimeStr = formatTimeString(s.start_time, storeTz.iana);
      const endTimeStr = formatTimeString(s.end_time, storeTz.iana);
      const timeRange = `${startTimeStr} - ${endTimeStr} ${storeTz.abbr}`;

      const taskList = s.checklist_template?.template_category?.flatMap(cat => cat.template_task || []) || [];
      const taskCount = taskList.length;
      const templateName = s.checklist_template?.template_name || 'Standar SOP';
      const checklistInfo = taskCount > 0
        ? `${taskCount} Item Checklist • ${templateName}`
        : templateName;

      // Cek laporan penyelesaian (termasuk status terlambat dan filter hari ini untuk jadwal berulang)
      const reports = s.checklist_report || [];
      const isRecurring = isRecurringSchedule(s);
      const completedReport = reports.find(r => {
        const isFinished =
          r.status === 'submitted' ||
          r.status === 'completed' ||
          r.status === 'terlambat' ||
          r.status === 'late' ||
          r.status === 'submitted_late';
        if (!isFinished) return false;
        if (isRecurring) {
          const rDateStr = formatDateString(r.completed_at || r.submitted_at || r.created_at, storeTz.iana);
          return rDateStr === todayStr;
        }
        return true;
      });

      const uncompletedReport = reports.find(r => {
        const isUndone = r.status === 'tidak_mengerjakan' || r.status === 'tidak_patuh';
        if (!isUndone) return false;
        if (isRecurring) {
          const rDateStr = formatDateString(r.completed_at || r.submitted_at || r.created_at, storeTz.iana);
          return rDateStr === todayStr;
        }
        return true;
      });

      // Cek pengecualian / libur dari tabel schedule_exception atau store_holiday
      const holidayEval = evaluateHolidayForSchedule(s, todayStr, todayStoreHolidays, storeName);
      const hasHolidayException = holidayEval.isHoliday;

      const [sH, sM] = startTimeStr.split(':').map(v => parseInt(v, 10));
      const [eH, eM] = endTimeStr.split(':').map(v => parseInt(v, 10));
      const startMinutes = (isNaN(sH) ? 0 : sH) * 60 + (isNaN(sM) ? 0 : sM);
      const endMinutes = (isNaN(eH) ? 23 : eH) * 60 + (isNaN(eM) ? 59 : eM);

      // Toleransi keterlambatan 1 jam setelah jadwal akhir selesai (+60 menit)
      const toleranceMinutes = endMinutes + 60;
      const tolH = Math.floor(toleranceMinutes / 60) % 24;
      const tolM = toleranceMinutes % 60;
      const toleranceTimeStr = `${String(tolH).padStart(2, '0')}:${String(tolM).padStart(2, '0')}`;

      let status = 'Siap Dimulai';
      let statusBadge = 'Siap Dimulai';
      let submittedInfo;
      let canStart = false;
      let isCompleted = false;
      let isHighlighted = false;
      let isHoliday = false;
      let isLocked = false;
      let isLate = false;
      let isExpired = false;
      let isNonCompliant = false;
      let hasDetail = false;
      let actionText;
      let infoNote;
      let exemptionText;
      let unlockText;
      let resolvedSubmitterName = null;

      const adminInstruction = resolveAdminInstruction(s);

      if (completedReport) {
        status = 'Selesai';
        const isLateSubmission =
          completedReport.status === 'terlambat' ||
          completedReport.status === 'late' ||
          completedReport.status === 'submitted_late';
        statusBadge = isLateSubmission ? 'Selesai (Terlambat)' : 'Selesai';
        const repTime = completedReport.submitted_at || completedReport.completed_at || completedReport.created_at;
        const timeStr = repTime ? formatTimeString(repTime, storeTz.iana) : startTimeStr;
        const sigAttachment = completedReport.attachment?.find((a) => a.file_type === 'signature' || a.signer_name);
        resolvedSubmitterName = sigAttachment?.signer_name || completedReport.staff?.name || staffName;
        submittedInfo = `Diserahkan pukul ${timeStr} ${storeTz.abbr} oleh ${resolvedSubmitterName}${isLateSubmission ? ' (Terlambat)' : ''}`;
        isCompleted = true;
        isLate = isLateSubmission;
        hasDetail = true;
        canStart = false;
      } else if (subscriptionLock?.blocked) {
        status = 'Terkunci';
        statusBadge =
          subscriptionLock.code === 'SUBSCRIPTION_EXPIRED'
            ? 'Langganan Berakhir'
            : 'Akses Terkunci';
        unlockText =
          subscriptionLock.code === 'SUBSCRIPTION_EXPIRED'
            ? 'Terkunci • Langganan Perusahaan Berakhir'
            : 'Terkunci • Langganan Belum Aktif';
        infoNote = subscriptionLock.message;
        isLocked = true;
        canStart = false;
      } else if (hasHolidayException) {
        status = 'Libur';
        statusBadge = 'Libur';
        const exReason = holidayEval.reason;
        infoNote = `Toko Diliburkan / ${exReason}`;
        exemptionText = `Bebas Tugas: ${exReason}`;
        isHoliday = true;
        canStart = false;
      } else if (currentMinutes < startMinutes) {
        status = 'Terkunci';
        statusBadge = 'Terkunci';
        unlockText = `Terbuka Pukul ${startTimeStr} ${storeTz.abbr}`;
        isLocked = true;
        canStart = false;
      } else if (currentMinutes > toleranceMinutes) {
        // Melewati batas toleransi keterlambatan 1 jam: Ditutup otomatis sebagai Tidak Patuh
        status = 'Kedaluwarsa';
        statusBadge = 'Tidak Patuh';
        canStart = false;
        isExpired = true;
        isLate = true;
        isNonCompliant = true;
        actionText = 'Audit Kedaluwarsa (Tidak Patuh)';
        infoNote = `Batas toleransi keterlambatan 1 jam telah berakhir (pukul ${toleranceTimeStr} ${storeTz.abbr}). Audit ditutup otomatis oleh sistem dan tercatat sebagai Tidak Mengerjakan / Tidak Patuh.`;
      } else if (currentMinutes > endMinutes) {
        // Masih dalam batas toleransi 1 jam: Diberikan keringanan dengan label Terlambat
        status = 'Terlambat';
        statusBadge = 'Terlambat';
        canStart = true;
        isLate = true;
        actionText = 'Kerjakan Checklist (Terlambat) →';
        infoNote = `Toleransi keterlambatan 1 jam diberikan hingga pukul ${toleranceTimeStr} ${storeTz.abbr}. Harap segera selesaikan sebelum audit ditutup otomatis sebagai Tidak Patuh.`;
      } else {
        status = 'Siap Dimulai';
        statusBadge = 'Siap Dimulai';
        canStart = true;
        actionText = 'Kerjakan Checklist →';
        if (adminInstruction) {
          infoNote = adminInstruction;
        }
      }

      const activeReport = completedReport || (isExpired ? uncompletedReport : null);

      return {
        id: s.schedule_id.toString(),
        timeRange,
        timezone: storeTz.label,
        tzAbbr: storeTz.abbr,
        title: s.title,
        checklistInfo,
        infoNote,
        notes: typeof s.notes === 'string' ? s.notes.trim() : '',
        adminInstruction: adminInstruction || null,
        status,
        statusBadge,
        submittedInfo,
        actionText,
        exemptionText,
        unlockText,
        canStart,
        isCompleted,
        isHighlighted,
        isHoliday,
        isLocked,
        isLate,
        isExpired,
        isNonCompliant,
        toleranceTime: toleranceTimeStr,
        hasDetail,
        templateId: s.template_id ? s.template_id.toString() : null,
        templateName: s.checklist_template?.template_name,
        storeId: s.store_id ? s.store_id.toString() : null,
        storeName: s.store ? s.store.store_name : null,
        tasks: taskList.map(t => ({
          id: t.task_id.toString(),
          name: t.task_description,
          description: t.task_description,
          isPhotoRequired: t.is_photo_required === true,
          priority: t.priority || 'Low',
        })),
        report: activeReport ? {
          reportId: activeReport.report_id.toString(),
          status: activeReport.status,
          submittedAt: activeReport.submitted_at || activeReport.completed_at,
          submittedBy: completedReport ? resolvedSubmitterName : null,
          notes: activeReport.notes,
        } : null,
      };
    });

    // Tandai jadwal aktif pertama yang siap dimulai sebagai highlighted
    let foundFirstReady = false;
    for (const item of scheduleItems) {
      if (item.status === 'Siap Dimulai' && !foundFirstReady) {
        item.isHighlighted = true;
        foundFirstReady = true;
      }
    }

    const nonHolidayTasks = scheduleItems.filter((t) => t.status !== 'Libur');
    const completedCount = scheduleItems.filter((t) => t.status === 'Selesai').length;
    const expiredCount = scheduleItems.filter((t) => t.status === 'Kedaluwarsa').length;
    const lateCount = scheduleItems.filter((t) => t.status === 'Terlambat').length;
    const totalCount = nonHolidayTasks.length;

    return res.status(200).json({
      status: 'success',
      data: {
        staff: {
          name: staffName,
          shift: staffPosition || 'Auditor Lapangan',
          dateFormatted: todayFormatted,
          photo: staffPhoto || null,
        },
        store: {
          id: storeId ? storeId.toString() : null,
          name: storeName,
          location: storeLocation,
          code: storeCode,
          timezone: activeStoreTz.label,
          tzAbbr: activeStoreTz.abbr,
        },
        progress: {
          completed: completedCount,
          total: totalCount,
          expired: expiredCount,
          late: lateCount,
          percentage: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
          label: `${completedCount} dari ${totalCount} Tugas Selesai${expiredCount > 0 ? ` • ${expiredCount} Tidak Patuh` : ''}`,
        },
        subscriptionLock: subscriptionLock?.blocked ? subscriptionLock : null,
        schedules: scheduleItems,
      },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memuat jadwal tugas staff');
  }
};

/**
 * GET /api/staff/schedules/:id
 * Mengambil detail satu jadwal audit beserta seluruh butir checklist real dari tabel template_task
 */
exports.getStaffScheduleDetail = async (req, res) => {
  try {
    const rawId = req.params.id.toString().replace(/^sch-/, '');
    if (!rawId || isNaN(Number(rawId))) {
      return res.status(400).json({
        status: 'error',
        message: 'ID jadwal audit tidak valid.',
      });
    }
    const scheduleId = BigInt(rawId);

    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const isStaffUser = isStaffRole(user);

    if (isStaffUser) {
      const cleanStaffId = toBigIntSafe(user.rawId, ['staff-']);
      const st = cleanStaffId
        ? await prisma.staff.findUnique({ where: { staff_id: cleanStaffId } })
        : null;
      if (!st) {
        return res.status(403).json({ status: 'error', message: 'Akun staf tidak ditemukan.' });
      }
      const extra = await getStaffExtra(st.staff_id);
      if (extra.deleted_at || st.status === 'inactive' || st.status === 'Nonaktif') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_INACTIVE',
          message: 'Akun staf Anda berstatus Nonaktif atau telah dihapus.',
        });
      }
    }

    const baseSchedule = await prisma.schedule.findUnique({
      where: { schedule_id: scheduleId },
      select: { schedule_id: true, store_id: true, deleted_at: true, status: true },
    });

    if (!baseSchedule || baseSchedule.deleted_at) {
      return res.status(404).json({
        status: 'error',
        message: 'Jadwal audit tidak ditemukan atau telah dihapus',
      });
    }

    if (['cancelled', 'inactive', 'Dibatalkan', 'Nonaktif'].includes(baseSchedule.status)) {
      return res.status(400).json({
        status: 'error',
        message: 'Jadwal audit ini berstatus Nonaktif atau telah dibatalkan.',
      });
    }

    const storeAccess = await assertStoreAccess(user, baseSchedule.store_id);
    if (!storeAccess.ok) {
      return res.status(storeAccess.status).json({
        status: 'error',
        message: storeAccess.message || 'Anda tidak memiliki akses ke jadwal cabang gerai lain.',
      });
    }

    if (isStaffUser) {
      const subscriptionLock = await resolveStaffSubscriptionStatus(
        user,
        storeAccess.store?.workspace_id || null
      );
      if (subscriptionLock.blocked) {
        return res.status(403).json({
          success: false,
          status: 'error',
          code: subscriptionLock.code,
          paymentStatus: subscriptionLock.paymentStatus,
          message: subscriptionLock.message,
        });
      }
    }

    // Sinkronkan status jadwal kedaluwarsa secara non-blocking agar detail checklist cepat terbuka
    syncExpiredSchedulesToDb({ storeId: baseSchedule.store_id }).catch((err) => {
      console.warn('⚠️ [getStaffScheduleDetail sync]:', err.message);
    });

    const recentReportCutoff = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    const currentSchedule = await prisma.schedule.findUnique({
      where: { schedule_id: scheduleId },
      select: {
        schedule_id: true,
        store_id: true,
        template_id: true,
        title: true,
        notes: true,
        status: true,
        deleted_at: true,
        start_date: true,
        end_date: true,
        start_time: true,
        end_time: true,
        repeat_time: true,
        selected_days: true,
        store: {
          select: {
            store_id: true,
            store_name: true,
            address: true,
            city: true,
            workspace_id: true,
            time_zone: true,
            latitude: true,
            longitude: true,
            location_radius_gps: true,
          },
        },
        checklist_template: {
          select: {
            template_name: true,
            description: true,
            template_category: {
              orderBy: { sort_order: 'asc' },
              select: {
                category_name: true,
                template_task: {
                  orderBy: { sort_order: 'asc' },
                  select: {
                    task_id: true,
                    task_description: true,
                    is_photo_required: true,
                    priority: true,
                  },
                },
              },
            },
          },
        },
        schedule_exception: {
          select: {
            start_date: true,
            end_date: true,
            is_skip: true,
            note: true,
          },
        },
        checklist_report: {
          where: {
            OR: [
              { completed_at: { gte: recentReportCutoff } },
              { created_at: { gte: recentReportCutoff } },
            ],
          },
          select: {
            report_id: true,
            status: true,
            completed_at: true,
            created_at: true,
            staff: { select: { name: true } },
            attachment: {
              where: {
                OR: [{ file_type: 'signature' }, { signer_name: { not: null } }],
              },
              select: { file_type: true, signer_name: true },
            },
          },
          orderBy: { created_at: 'desc' },
        },
      },
    });

    if (!currentSchedule || currentSchedule.deleted_at) {
      return res.status(404).json({
        status: 'error',
        message: 'Jadwal audit tidak ditemukan atau telah dihapus',
      });
    }

    const storeTz = resolveStoreTimezone(currentSchedule.store?.time_zone);
    const startTimeStr = formatTimeString(currentSchedule.start_time, storeTz.iana);
    const endTimeStr = formatTimeString(currentSchedule.end_time, storeTz.iana);
    const timeRange = `${startTimeStr} - ${endTimeStr} ${storeTz.abbr}`;

    const categories = currentSchedule.checklist_template?.template_category || [];
    let taskNumber = 0;
    const tasks = categories.flatMap((cat) => {
      const catTasks = cat.template_task || [];
      return catTasks.map((t) => {
        taskNumber++;
        const isCritical = t.priority === 'High' || t.priority === 'Critical';

        const descLower = t.task_description.toLowerCase();
        let standardSub = 'Kondisi area kerja bersih & higienis';
        let issueSub = 'Suhu chiller >4°C atau terdapat ketidaksesuaian';

        if (descLower.includes('lantai') || descLower.includes('licin') || descLower.includes('kering')) {
          standardSub = 'Kondisi area kerja bersih & higienis';
          issueSub = 'Lantai basah/licin atau terdapat genangan air';
        } else if (descLower.includes('chiller') || descLower.includes('suhu')) {
          standardSub = 'Suhu chiller stabil pada batas aman SOP';
          issueSub = 'Suhu chiller >4°C atau terdapat ketidaksesuaian';
        } else if (descLower.includes('pos') || descLower.includes('kasir') || descLower.includes('printer')) {
          standardSub = 'Perangkat POS normal dan modal kasir lengkap';
          issueSub = 'Perangkat POS kendala atau modal kasir tidak balance';
        } else if (descLower.includes('meja') || descLower.includes('grinder')) {
          standardSub = 'Kondisi meja bar bersih & higienis';
          issueSub = 'Terdapat sisa tumpahan bubuk kopi di meja bar';
        } else if (descLower.includes('pitcher') || descLower.includes('steam')) {
          standardSub = 'Peralatan steril dan higienis';
          issueSub = 'Terdapat kerak susu menumpuk atau tidak steril';
        } else if (descLower.includes('kalibrasi') || descLower.includes('espresso') || descLower.includes('ekstraksi')) {
          standardSub = 'Rasio ekstraksi dan crema optimal';
          issueSub = 'Ekstraksi under/over-extracted atau rasa asam/pahit';
        } else if (descLower.includes('es') || descLower.includes('air') || descLower.includes('ro')) {
          standardSub = 'Kondisi es higienis dan suplai air normal';
          issueSub = 'Es terkontaminasi atau tekanan air rendah';
        } else if (descLower.includes('fifo') || descLower.includes('sirup') || descLower.includes('susu')) {
          standardSub = 'Seluruh bahan baku fresh berlabel FIFO';
          issueSub = 'Bahan baku melewati batas masa pakai atau tanpa label';
        } else if (descLower.includes('sink') || descLower.includes('cuci')) {
          standardSub = 'Sink bersih dan saluran lancar';
          issueSub = 'Saluran mampet atau terdapat ampas kopi menumpuk';
        }

        return {
          id: Number(t.task_id),
          taskId: t.task_id.toString(),
          itemNumber: taskNumber,
          sopCode: `ITEM SOP #${String(taskNumber).padStart(2, '0')}`,
          category: cat.category_name,
          title: t.task_description,
          instruction: '',
          isCritical,
          isPhotoRequired: t.is_photo_required === true,
          priority: t.priority || 'Low',
          defaultStandard: 'Ya, Sesuai Standar',
          defaultStandardSub: standardSub,
          defaultIssue: 'Tidak / Bermasalah',
          defaultIssueSub: issueSub,
          defaultNA: 'Tidak Relevan / N/A',
          defaultNASub: 'Kondisi saat ini tidak relevan dengan butir ini',
        };
      });
    });

    const tzNow = getStoreDateParts(new Date(), storeTz.iana);
    const todayStr = tzNow.dateStr;
    const currentMinutes = tzNow.currentMinutes;

    const isRecurring = isRecurringSchedule(currentSchedule);
    const appliesToday = doesScheduleApplyOnDate(currentSchedule, todayStr, tzNow.dayOfWeekShort);

    const todayStoreHolidays = await getActiveHolidaysOnDate(
      todayStr,
      currentSchedule.store?.workspace_id ? [currentSchedule.store.workspace_id] : null
    );
    const holidayEval = evaluateHolidayForSchedule(currentSchedule, todayStr, todayStoreHolidays);

    const reports = currentSchedule.checklist_report || [];
    const completedReport = reports.find((r) => {
      const isFinished =
        r.status === 'submitted' ||
        r.status === 'completed' ||
        r.status === 'terlambat' ||
        r.status === 'late' ||
        r.status === 'submitted_late';
      if (!isFinished) return false;
      if (isRecurring) {
        const rDateStr = formatDateString(r.completed_at || r.submitted_at || r.created_at, storeTz.iana);
        return rDateStr === todayStr;
      }
      return true;
    });

    const uncompletedReport = reports.find((r) => {
      const isUndone = r.status === 'tidak_mengerjakan' || r.status === 'tidak_patuh';
      if (!isUndone) return false;
      if (isRecurring) {
        const rDateStr = formatDateString(r.completed_at || r.submitted_at || r.created_at, storeTz.iana);
        return rDateStr === todayStr;
      }
      return true;
    });

    const [sH, sM] = startTimeStr.split(':').map((v) => parseInt(v, 10));
    const [eH, eM] = endTimeStr.split(':').map((v) => parseInt(v, 10));
    const startMinutes = (isNaN(sH) ? 0 : sH) * 60 + (isNaN(sM) ? 0 : sM);
    const endMinutes = (isNaN(eH) ? 23 : eH) * 60 + (isNaN(eM) ? 59 : eM);

    // Toleransi keterlambatan 1 jam (+60 menit)
    const toleranceMinutes = endMinutes + 60;
    const tolH = Math.floor(toleranceMinutes / 60) % 24;
    const tolM = toleranceMinutes % 60;
    const toleranceTimeStr = `${String(tolH).padStart(2, '0')}:${String(tolM).padStart(2, '0')}`;

    const isHoliday = holidayEval.isHoliday;
    const isNotScheduledToday = !appliesToday;
    const isLocked = !completedReport && !isHoliday && !isNotScheduledToday && currentMinutes < startMinutes;
    const isExpired = !completedReport && !isHoliday && !isNotScheduledToday && currentMinutes > toleranceMinutes;
    const isLate = !completedReport && !isHoliday && !isNotScheduledToday && !isExpired && currentMinutes > endMinutes;
    const canStart = !completedReport && !isHoliday && !isNotScheduledToday && !isLocked && !isExpired;

    let scheduleStatus = 'Siap Dimulai';
    let scheduleBadge = 'Siap Dimulai';
    if (completedReport) {
      scheduleStatus = 'Selesai';
      const isRepLate = completedReport.status === 'terlambat' || completedReport.status === 'late' || completedReport.status === 'submitted_late';
      scheduleBadge = isRepLate ? 'Selesai (Terlambat)' : 'Selesai';
    } else if (isHoliday) {
      scheduleStatus = 'Libur';
      scheduleBadge = 'Libur';
    } else if (isNotScheduledToday) {
      scheduleStatus = 'Tidak Aktif Hari Ini';
      scheduleBadge = 'Tidak Berlaku Hari Ini';
    } else if (isExpired) {
      scheduleStatus = 'Kedaluwarsa';
      scheduleBadge = 'Tidak Patuh';
    } else if (isLate) {
      scheduleStatus = 'Terlambat';
      scheduleBadge = 'Terlambat';
    } else if (isLocked) {
      scheduleStatus = 'Terkunci';
      scheduleBadge = 'Terkunci';
    }

    const activeReport = completedReport || (isExpired ? uncompletedReport : null);
    const completedSig = completedReport?.attachment?.find((a) => a.file_type === 'signature' || a.signer_name);
    const scheduleNotes =
      typeof currentSchedule.notes === 'string' ? currentSchedule.notes.trim() : '';
    const templateDesc =
      typeof currentSchedule.checklist_template?.description === 'string'
        ? currentSchedule.checklist_template.description.trim()
        : '';
    const adminInstruction = scheduleNotes || templateDesc || null;

    return res.status(200).json({
      status: 'success',
      data: {
        id: currentSchedule.schedule_id.toString(),
        title: currentSchedule.title,
        timeRange,
        startTime: startTimeStr,
        endTime: endTimeStr,
        toleranceTime: toleranceTimeStr,
        timezone: storeTz.label,
        tzAbbr: storeTz.abbr,
        notes: scheduleNotes,
        adminInstruction,
        status: scheduleStatus,
        statusBadge: scheduleBadge,
        startDate: currentSchedule.start_date,
        templateId: currentSchedule.template_id ? currentSchedule.template_id.toString() : null,
        templateName: currentSchedule.checklist_template?.template_name || 'Standar SOP',
        store: {
          id: currentSchedule.store?.store_id?.toString() || '',
          name: currentSchedule.store?.store_name || 'Toko Cabang',
          address: currentSchedule.store?.address || '',
          city: currentSchedule.store?.city || '',
          code: `ST-${currentSchedule.store?.store_id?.toString() || '01'}`,
          timezone: storeTz.label,
          tzAbbr: storeTz.abbr,
          latitude: currentSchedule.store?.latitude != null ? Number(currentSchedule.store.latitude) : -7.9553,
          longitude: currentSchedule.store?.longitude != null ? Number(currentSchedule.store.longitude) : 112.6412,
          radius: currentSchedule.store?.location_radius_gps != null ? Number(currentSchedule.store.location_radius_gps) : 100,
          hasCoordinates: currentSchedule.store?.latitude != null && currentSchedule.store?.longitude != null,
        },
        totalQuestions: tasks.length,
        tasks,
        isCompleted: Boolean(completedReport),
        isHoliday,
        holidayReason: isHoliday ? holidayEval.reason : null,
        isNotScheduledToday,
        isNonCompliant: isExpired,
        isLate,
        isExpired,
        isLocked,
        canStart,
        report: activeReport
          ? {
              reportId: activeReport.report_id.toString(),
              status: activeReport.status,
              submittedAt: activeReport.submitted_at || activeReport.completed_at,
              submittedBy: completedReport ? (completedSig?.signer_name || completedReport.staff?.name || null) : null,
            }
          : null,
      },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memuat detail jadwal audit');
  }
};

/**
 * POST /api/staff/schedules/:id/submit
 * Menyerahkan laporan audit staf ke tabel PostgreSQL checklist_report dan checklist_answer
 */
exports.submitStaffAudit = async (req, res) => {
  try {
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }

    const rawId = req.params.id.toString().replace(/^sch-/, '');
    if (!rawId || isNaN(Number(rawId))) {
      return res.status(400).json({
        status: 'error',
        message: 'ID jadwal audit tidak valid.',
      });
    }
    const scheduleId = BigInt(rawId);

    const schedule = await prisma.schedule.findUnique({
      where: { schedule_id: scheduleId },
      include: {
        store: true,
        checklist_template: {
          include: {
            template_category: {
              include: { template_task: true },
            },
          },
        },
        schedule_exception: true,
        schedule_staff: true,
      },
    });

    if (!schedule || schedule.deleted_at) {
      return res.status(404).json({
        status: 'error',
        message: 'Jadwal audit tidak ditemukan atau telah dihapus.',
      });
    }

    if (['cancelled', 'inactive', 'Dibatalkan', 'Nonaktif'].includes(schedule.status)) {
      return res.status(400).json({
        status: 'error',
        message: 'Jadwal audit ini berstatus Nonaktif atau telah dibatalkan.',
      });
    }

    const storeAccess = await assertStoreAccess(user, schedule.store_id);
    if (!storeAccess.ok) {
      return res.status(storeAccess.status).json({
        status: 'error',
        message: storeAccess.message || 'Anda tidak dapat menyerahkan laporan audit untuk cabang gerai lain.',
      });
    }

    const isStaffUser = isStaffRole(user);

    let staffId = null;
    let resolvedStaff = null;
    let staffPosition = 'Auditor Lapangan';

    if (isStaffUser) {
      const cleanStaffId = toBigIntSafe(user.rawId, ['staff-']);
      resolvedStaff = cleanStaffId
        ? await prisma.staff.findUnique({ where: { staff_id: cleanStaffId } })
        : null;
      if (!resolvedStaff) {
        return res.status(403).json({ status: 'error', message: 'Akun staf tidak ditemukan.' });
      }
      const extra = await getStaffExtra(resolvedStaff.staff_id);
      if (extra.deleted_at || resolvedStaff.status === 'inactive' || resolvedStaff.status === 'Nonaktif') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_INACTIVE',
          message: 'Akun staf Anda berstatus Nonaktif atau telah dihapus.',
        });
      }
      if (resolvedStaff.store_id && resolvedStaff.store_id !== schedule.store_id) {
        return res.status(403).json({
          status: 'error',
          message: 'Anda tidak dapat menyerahkan laporan audit untuk cabang gerai lain.',
        });
      }
      staffId = resolvedStaff.staff_id;
      staffPosition = extra.position || 'Auditor Lapangan';
    } else {
      // Manager/Supervisor preview: hanya boleh menggunakan staf aktif di gerai tersebut (tanpa fallback lintas toko/tenant)
      const activeStoreStaff = await prisma.$queryRawUnsafe(`
        SELECT s.staff_id, s.name, s.position
        FROM staff s
        WHERE s.store_id = $1
          AND s.deleted_at IS NULL
          AND s.status IN ('active', 'Aktif')
        ORDER BY s.staff_id ASC
        LIMIT 1
      `, schedule.store_id);

      if (activeStoreStaff && activeStoreStaff[0]) {
        staffId = activeStoreStaff[0].staff_id;
        resolvedStaff = activeStoreStaff[0];
        staffPosition = activeStoreStaff[0].position || 'Auditor Lapangan';
      }
    }

    if (!staffId) {
      return res.status(400).json({
        status: 'error',
        message: 'Tidak dapat mengidentifikasi staf pelapor aktif pada gerai ini.',
      });
    }

    const {
      answers = [], // array of { taskId, answer: 'standard' | 'na' | 'issue', note, photo }
      notes,
      selfiePhoto,
      signature,
      signerName,
      signerRole,
      startedAt,
    } = req.body;

    const totalQuestions = answers.length;
    const answeredCount = answers.filter((a) => a.answer).length;
    const photoCount = answers.filter((a) => a.photo).length + (selfiePhoto ? 1 : 0);

    if (totalQuestions === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Jawaban butir checklist wajib diisi sebelum menyerahkan laporan.',
      });
    }

    const now = new Date();
    const storeTz = resolveStoreTimezone(schedule.store?.time_zone);
    const tzNow = getStoreDateParts(now, storeTz.iana);
    const todayDateStr = tzNow.dateStr;

    // Cek apakah jadwal berlaku hari ini mengikuti zona waktu toko
    if (!doesScheduleApplyOnDate(schedule, todayDateStr, tzNow.dayOfWeekShort)) {
      return res.status(400).json({
        status: 'error',
        message: 'Jadwal audit ini tidak berlaku atau belum dijadwalkan untuk hari ini.',
      });
    }

    // Cek apakah toko / jadwal sedang berstatus LIBUR hari ini terisolasi per workspace
    const storeHolidays = await getActiveHolidaysOnDate(
      todayDateStr,
      schedule.store?.workspace_id ? [schedule.store.workspace_id] : null
    );
    const holidayEval = evaluateHolidayForSchedule(schedule, todayDateStr, storeHolidays);

    if (holidayEval.isHoliday) {
      return res.status(400).json({
        status: 'error',
        message: `Laporan audit tidak dapat diserahkan karena gerai sedang libur (${holidayEval.reason}).`,
      });
    }

    // Sinkronkan status kedaluwarsa & cek apakah laporan sudah pernah ada hari ini
    await syncExpiredSchedulesToDb({ storeId: schedule.store_id });
    const existingReports = await prisma.checklist_report.findMany({
      where: { schedule_id: scheduleId },
      orderBy: { created_at: 'desc' },
    });
    const isRecurring = isRecurringSchedule(schedule);

    const existingCompleted = existingReports.find((r) => {
      const isFinished =
        r.status === 'submitted' ||
        r.status === 'completed' ||
        r.status === 'terlambat' ||
        r.status === 'late' ||
        r.status === 'submitted_late';
      if (!isFinished) return false;
      if (isRecurring) {
        return formatDateString(r.completed_at || r.submitted_at || r.created_at, storeTz.iana) === todayDateStr;
      }
      return true;
    });

    if (existingCompleted) {
      return res.status(409).json({
        status: 'error',
        message: 'Jadwal audit ini sudah selesai dikerjakan dan dilaporkan ke database.',
      });
    }

    const existingNonCompliant = existingReports.find((r) => {
      const isUndone = r.status === 'tidak_mengerjakan' || r.status === 'tidak_patuh';
      if (!isUndone) return false;
      if (isRecurring) {
        return formatDateString(r.completed_at || r.submitted_at || r.created_at, storeTz.iana) === todayDateStr;
      }
      return true;
    });

    const isNonCompliantForCurrentSchedule = Boolean(
      existingNonCompliant &&
        (!schedule.updated_at ||
          !existingNonCompliant.created_at ||
          new Date(existingNonCompliant.created_at).getTime() >= new Date(schedule.updated_at).getTime())
    );

    if (isNonCompliantForCurrentSchedule) {
      return res.status(400).json({
        status: 'error',
        message: 'Jadwal audit ini telah ditutup otomatis sebagai Tidak Patuh dan tidak dapat diserahkan.',
      });
    }

    let isLate = false;
    if (schedule?.start_time || schedule?.end_time) {
      const startTimeStr = formatTimeString(schedule.start_time, storeTz.iana);
      const endTimeStr = formatTimeString(schedule.end_time, storeTz.iana);
      const [sH, sM] = startTimeStr.split(':').map(Number);
      const [eH, eM] = endTimeStr.split(':').map(Number);
      const startMinutes = (isNaN(sH) ? 0 : sH) * 60 + (isNaN(sM) ? 0 : sM);
      const endMinutes = (isNaN(eH) ? 23 : eH) * 60 + (isNaN(eM) ? 0 : eM);
      const currentMinutes = tzNow.currentMinutes;
      const toleranceMinutes = endMinutes + 60;
      const tolH = Math.floor(toleranceMinutes / 60) % 24;
      const tolM = toleranceMinutes % 60;
      const toleranceTimeStr = `${String(tolH).padStart(2, '0')}:${String(tolM).padStart(2, '0')}`;

      if (currentMinutes < startMinutes) {
        return res.status(400).json({
          status: 'error',
          message: `Jadwal audit belum dimulai. Jadwal baru dibuka pukul ${startTimeStr} ${storeTz.abbr}.`,
        });
      }

      // Tolak penyerahan jika sudah melewati batas toleransi 1 jam
      if (currentMinutes > toleranceMinutes) {
        return res.status(400).json({
          status: 'error',
          message: `Batas toleransi keterlambatan 1 jam telah berakhir (pukul ${toleranceTimeStr} ${storeTz.abbr}). Jadwal audit telah ditutup sebagai Tidak Patuh dan tidak dapat diserahkan.`,
        });
      }

      if (currentMinutes > endMinutes) {
        isLate = true;
      }
    }

    const reportStatus = isLate ? 'terlambat' : 'submitted';

    // Hitung skor aktual kepatuhan dari jawaban checklist (bukan hardcoded 100%)
    const noAnswers = answers.filter(a => a.answer === 'no' || a.answer === 'tidak' || a.answer === 'temuan' || a.answer === 'issue');
    const naAnswers = answers.filter(a => a.answer === 'na' || a.answer === 'N/A' || a.answer === 'tidak relevan');
    const applicableTotal = Math.max(1, totalQuestions - naAnswers.length);
    const compliancePercent = Math.max(0, Math.min(100, Math.round(((applicableTotal - noAnswers.length) / applicableTotal) * 100)));
    const calculatedScoreText = `${compliancePercent}%`;

    const startDateObj = startedAt && !isNaN(new Date(startedAt).getTime()) ? new Date(startedAt) : now;
    const durationMinute = Math.max(1, Math.min(1440, Math.round((now.getTime() - startDateObj.getTime()) / 60000)));

    const resolvedSignerName = (signerName || '').trim() || resolvedStaff?.name || user?.fullName || 'Staf Lapangan';
    const resolvedSignerRole = (signerRole || '').trim() || staffPosition || user?.position || 'Auditor Lapangan';

    const report = await prisma.checklist_report.create({
      data: {
        schedule_id: scheduleId,
        staff_id: staffId,
        started_at: startDateObj,
        completed_at: now,
        duration_minute: durationMinute,
        status: reportStatus, // Simpan status terlambat di database jika melewati jam akhir
        total_questions: totalQuestions,
        answered_questions: answeredCount,
        skipped_questions: Math.max(0, totalQuestions - answeredCount),
        total_attachments: photoCount,
      },
    });

    // Ambil task fallback jika task_id dari client tidak cocok dengan foreign key template_task
    const fallbackTemplateTask = await prisma.template_task.findFirst({
      where: schedule?.template_id ? {
        template_category: { template_id: schedule.template_id }
      } : {},
      select: { task_id: true }
    });

    for (const ans of answers) {
      if (!ans.taskId) continue;
      const parsedNum = ans.taskId.toString().replace(/\D/g, '');
      const rawTaskId = parsedNum ? BigInt(parsedNum) : null;
      if (!rawTaskId) continue;

      let validTaskId = rawTaskId;
      try {
        const taskExists = await prisma.template_task.findFirst({
          where: {
            task_id: rawTaskId,
            ...(schedule?.template_id ? { template_category: { template_id: schedule.template_id } } : {}),
          },
          select: { task_id: true }
        });
        if (!taskExists && fallbackTemplateTask) {
          validTaskId = fallbackTemplateTask.task_id;
        }
      } catch (chkErr) {
        if (fallbackTemplateTask) validTaskId = fallbackTemplateTask.task_id;
      }

      let normalizedAnswer = 'yes';
      if (ans.answer === 'na' || ans.answer === 'N/A' || ans.answer === 'tidak relevan') {
        normalizedAnswer = 'N/A';
      } else if (ans.answer === 'no' || ans.answer === 'tidak' || ans.answer === 'temuan' || ans.answer === 'issue') {
        normalizedAnswer = 'no';
      } else {
        normalizedAnswer = 'yes';
      }

      let createdAnswer = null;
      try {
        createdAnswer = await prisma.checklist_answer.create({
          data: {
            report_id: report.report_id,
            task_id: validTaskId,
            answer: normalizedAnswer,
            comment: ans.note || null,
            answered_at: now,
          },
        });
      } catch (ansErr) {
        console.warn('⚠️ Gagal menyimpan checklist_answer item:', ansErr.message);
      }

      if (createdAnswer && ans.photo && typeof ans.photo === 'string') {
        try {
          const encryptedPhoto = encryptBinaryAttachment(ans.photo);
          await prisma.attachment.create({
            data: {
              report_id: report.report_id,
              answer_id: createdAnswer.answer_id,
              caption: `Bukti Foto Task #${validTaskId}`,
              file_url: encryptedPhoto,
              file_type: 'task_photo',
            },
          });
        } catch (attErr) {
          console.warn('⚠️ Gagal menyimpan attachment:', attErr.message);
        }
      }
    }

    if (selfiePhoto && typeof selfiePhoto === 'string') {
      try {
        const encryptedSelfie = encryptBinaryAttachment(selfiePhoto);
        await prisma.attachment.create({
          data: {
            report_id: report.report_id,
            caption: 'Foto Verifikasi Kehadiran Bertugas',
            signer_name: resolvedSignerName,
            signer_role: resolvedSignerRole,
            file_url: encryptedSelfie,
            file_type: 'report_photo',
          },
        });
      } catch (selfieErr) {
        console.warn('⚠️ Gagal menyimpan selfie attachment:', selfieErr.message);
      }
    }

    if (signature && typeof signature === 'string') {
      try {
        const encryptedSig = encryptBinaryAttachment(signature, 'image/png');
        await prisma.attachment.create({
          data: {
            report_id: report.report_id,
            caption: 'Tanda Tangan Digital Verifikasi Staff',
            signer_name: resolvedSignerName,
            signer_role: resolvedSignerRole,
            file_url: encryptedSig,
            file_type: 'signature',
          },
        });
      } catch (sigErr) {
        console.warn('⚠️ Gagal menyimpan signature attachment:', sigErr.message);
      }
    }

    const reportNumber = `CHK-${todayDateStr.replace(/-/g, '')}-${report.report_id.toString().padStart(4, '0')}`;
    const submittedAtFormatted = tzNow.formattedDateTime;

    // Emit Realtime Event ke Dashboard & Monitoring Admin via SSE
    const wsId = schedule?.store?.workspace_id;
    if (wsId) {
      try {
        const { emitWorkspaceEvent } = require('../utils/realtimeEmitter');
        emitWorkspaceEvent(wsId, 'audit:submitted', {
          reportId: report.report_id.toString(),
          reportNumber,
          scheduleId: scheduleId.toString(),
          storeName: schedule?.store?.store_name || 'Outlet',
          status: reportStatus,
          signerName: resolvedSignerName,
        });
        emitWorkspaceEvent(wsId, 'schedule:updated', {
          scheduleId: scheduleId.toString(),
          action: 'submit',
        });
      } catch (sseErr) {
        console.warn('Realtime event emit error:', sseErr.message);
      }
    }

    return res.status(201).json({
      status: 'success',
      message: isLate
        ? 'Laporan audit berhasil diserahkan (Status: Terlambat).'
        : 'Laporan audit berhasil diserahkan ke Store Manager!',
      data: {
        reportId: report.report_id.toString(),
        reportNumber,
        status: reportStatus,
        isLate,
        totalQuestions,
        answeredQuestions: answeredCount,
        scoreText: calculatedScoreText,
        storeName: schedule?.store?.store_name || user?.storeName || 'Toko Cabang',
        storeCode: `ST-${schedule?.store?.store_id?.toString() || '01'}`,
        scheduleTitle: schedule?.title || schedule?.checklist_template?.template_name || 'Jadwal Audit Operasional Reguler',
        signerName: resolvedSignerName,
        signerRole: resolvedSignerRole,
        submittedAt: now.toISOString(),
        submittedAtFormatted,
      },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal menyerahkan laporan audit');
  }
};

/**
 * GET /api/staff/reports/:id
 * Mengambil detail hasil penyerahan laporan audit dari database PostgreSQL
 */
exports.getReportDetail = async (req, res) => {
  try {
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    const isStaffUser = isStaffRole(user);

    let viewerStaffId = null;
    let viewerStoreId = null;
    if (isStaffUser) {
      const cleanStaffId = toBigIntSafe(user.rawId, ['staff-']);
      const st = cleanStaffId
        ? await prisma.staff.findUnique({ where: { staff_id: cleanStaffId } })
        : null;
      if (!st) {
        return res.status(403).json({ status: 'error', message: 'Akun staf tidak ditemukan.' });
      }
      const extra = await getStaffExtra(st.staff_id);
      if (extra.deleted_at || st.status === 'inactive' || st.status === 'Nonaktif') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_INACTIVE',
          message: 'Akun staf Anda berstatus Nonaktif atau telah dihapus.',
        });
      }
      viewerStaffId = st.staff_id;
      viewerStoreId = st.store_id;
    }

    const rawParam = req.params.id ? req.params.id.toString() : '';
    const isLatestRequest = !rawParam || rawParam.toLowerCase() === 'latest';
    const rawId = !isLatestRequest ? rawParam.replace(/\D/g, '') : '';
    let report = null;

    if (!isLatestRequest) {
      if (!rawId) {
        return res.status(400).json({
          status: 'error',
          message: 'ID laporan audit tidak valid.',
        });
      }
      report = await prisma.checklist_report.findUnique({
        where: { report_id: BigInt(rawId) },
        include: {
          schedule: {
            include: {
              store: true,
              checklist_template: true,
            },
          },
          staff: true,
          checklist_answer: true,
          attachment: true,
        },
      });
      if (!report) {
        return res.status(404).json({
          status: 'error',
          message: 'Laporan audit tidak ditemukan di database.',
        });
      }
      const access = await assertStoreAccess(user, report.schedule?.store_id);
      if (!access.ok) {
        return res.status(access.status).json({
          status: 'error',
          message: access.message || 'Anda tidak memiliki akses ke laporan audit gerai/tenant lain.',
        });
      }
    } else {
      let latestWhere = null;
      if (isStaffUser) {
        latestWhere = viewerStoreId
          ? { schedule: { store_id: viewerStoreId } }
          : { staff_id: viewerStaffId };
      } else {
        const scope = await resolveScopedWorkspaceContext(
          user,
          req.query.workspaceId || req.headers['x-workspace-id'],
          { teknisUseSingleDefaultOnAll: true }
        );
        if (!scope.ok) {
          return res.status(scope.status).json({ status: 'error', message: scope.message });
        }
        if (scope.workspaceIds.length === 0) {
          return res.status(404).json({ status: 'error', message: 'Laporan audit tidak ditemukan di database.' });
        }
        const storeScopeFilter = scope.prismaWorkspaceWhere.workspace_id
          ? { workspace_id: scope.prismaWorkspaceWhere.workspace_id }
          : { workspace: scope.prismaWorkspaceWhere };
        latestWhere = { schedule: { store: storeScopeFilter } };
      }

      report = await prisma.checklist_report.findFirst({
        where: latestWhere,
        include: {
          schedule: {
            include: {
              store: true,
              checklist_template: true,
            },
          },
          staff: true,
          checklist_answer: true,
          attachment: true,
        },
        orderBy: [
          { completed_at: 'desc' },
          { created_at: 'desc' },
        ],
      });
    }

    if (!report) {
      return res.status(404).json({
        status: 'error',
        message: 'Laporan audit tidak ditemukan di database.',
      });
    }

    const dateObj = report.completed_at || report.created_at || new Date();
    const tzDateParts = getStoreDateParts(dateObj, report.schedule?.store?.time_zone);
    const submittedAtFormatted = tzDateParts.formattedDateTime;

    const isNonCompliant = report.status === 'tidak_mengerjakan' || report.status === 'tidak_patuh';
    const answersList = report.checklist_answer || [];
    const totalQuestions = report.total_questions || answersList.length || 0;
    const answeredCount = isNonCompliant ? 0 : (report.answered_questions ?? totalQuestions);

    let compliancePercent = 0;
    if (!isNonCompliant && totalQuestions > 0) {
      const noCount = answersList.filter((a) => a.answer === 'no').length;
      const naCount = answersList.filter((a) => a.answer === 'N/A' || a.answer === 'na').length;
      const applicableTotal = Math.max(1, totalQuestions - naCount);
      compliancePercent = Math.max(0, Math.min(100, Math.round(((applicableTotal - noCount) / applicableTotal) * 100)));
    }

    const repStaffExtra = await getStaffExtra(report.staff_id);
    const sigAttachment = report.attachment?.find(
      (a) => a.file_type === 'signature' || a.signer_name
    );
    const signerName = isNonCompliant
      ? '-'
      : (sigAttachment?.signer_name || report.staff?.name || 'Staf Lapangan');
    const signerRole = isNonCompliant
      ? null
      : (sigAttachment?.signer_role || repStaffExtra.position || 'Auditor Lapangan');

    const isLate =
      report.status === 'terlambat' ||
      report.status === 'late' ||
      report.status === 'submitted_late';
    const reportNumber = `CHK-${wibDateParts.dateStr.replace(/-/g, '')}-${report.report_id.toString().padStart(4, '0')}`;

    return res.status(200).json({
      status: 'success',
      data: {
        reportId: report.report_id.toString(),
        reportNumber,
        status: report.status || (isLate ? 'terlambat' : 'submitted'),
        isLate,
        isNonCompliant,
        totalQuestions,
        answeredQuestions: answeredCount,
        scoreText: `${compliancePercent}%`,
        storeName:
          report.schedule?.store?.store_name || 'Gerai',
        storeCode: report.schedule?.store?.store_id ? `ST-${report.schedule.store.store_id}` : '',
        storeLocation: report.schedule?.store?.city || 'Cabang Gerai',
        scheduleTitle:
          report.schedule?.title ||
          report.schedule?.checklist_template?.template_name ||
          'Jadwal Audit',
        signerName,
        signerRole,
        submittedAt: dateObj.toISOString(),
        submittedAtFormatted,
      },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal memuat detail laporan');
  }
};

/**
 * GET /api/staff/history
 * Mengambil riwayat laporan audit checklist staf yang tersimpan secara realtime di database
 */
exports.getMyHistory = async (req, res) => {
  try {
    const user = await extractUser(req);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Autentikasi diperlukan.' });
    }
    let staffId = null;
    let storeId = null;
    let managerScopeStoreFilter = null;

    const isStaffUser = isStaffRole(user);

    // 1. Jika Staff: identifikasi STRICT dari JWT/DB, tolak storeId lintas cabang
    if (isStaffUser) {
      const cleanStaffId = toBigIntSafe(user.rawId, ['staff-']);
      const st = cleanStaffId
        ? await prisma.staff.findUnique({ where: { staff_id: cleanStaffId } })
        : null;
      if (!st) {
        return res.status(403).json({ status: 'error', message: 'Akun staf tidak ditemukan.' });
      }
      const extra = await getStaffExtra(st.staff_id);
      if (extra.deleted_at || st.status === 'inactive' || st.status === 'Nonaktif') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_INACTIVE',
          message: 'Akun staf Anda berstatus Nonaktif atau telah dihapus.',
        });
      }
      if (req.query.storeId) {
        const reqStoreId = toBigIntSafe(req.query.storeId, ['str-', 'st-', 'toko-']);
        if (!reqStoreId || (st.store_id && reqStoreId !== st.store_id)) {
          return res.status(403).json({
            status: 'error',
            message: 'Anda hanya diperbolehkan mengakses riwayat gerai penugasan Anda sendiri.',
          });
        }
      }
      staffId = st.staff_id;
      storeId = st.store_id;
    } else {
      // Manager Preview (Admin / SA / Teknis)
      if (req.query.staffId) {
        const cleanStaffId = toBigIntSafe(req.query.staffId, ['staff-']);
        if (!cleanStaffId) {
          return res.status(400).json({ status: 'error', message: 'Format ID staf tidak valid.' });
        }
        const st = await prisma.staff.findUnique({
          where: { staff_id: cleanStaffId },
          include: { store: true },
        });
        if (!st) {
          return res.status(404).json({ status: 'error', message: 'Staf tidak ditemukan.' });
        }
        const access = await assertWorkspaceAccess(user, st.store?.workspace_id);
        if (!access.ok) {
          return res.status(access.status === 400 ? 403 : access.status).json({
            status: 'error',
            message: access.message,
          });
        }
        staffId = st.staff_id;
        storeId = st.store_id;
      } else if (req.query.storeId || req.headers['x-store-id']) {
        const stAccess = await assertStoreAccess(user, req.query.storeId || req.headers['x-store-id']);
        if (!stAccess.ok) {
          return res.status(stAccess.status).json({ status: 'error', message: stAccess.message });
        }
        storeId = stAccess.store.store_id;
      } else {
        const scope = await resolveScopedWorkspaceContext(
          user,
          req.query.workspaceId || req.headers['x-workspace-id'],
          { teknisUseSingleDefaultOnAll: true }
        );
        if (!scope.ok) {
          return res.status(scope.status).json({ status: 'error', message: scope.message });
        }
        if (scope.workspaceIds.length === 0) {
          return res.status(200).json({
            status: 'success',
            totalReports: 0,
            store: null,
            data: [],
          });
        }
        managerScopeStoreFilter = scope.prismaWorkspaceWhere.workspace_id
          ? { workspace_id: scope.prismaWorkspaceWhere.workspace_id }
          : { workspace: scope.prismaWorkspaceWhere };
      }
    }

    let activeStore = null;
    if (storeId) {
      activeStore = await prisma.store.findUnique({
        where: { store_id: storeId },
        select: {
          store_id: true,
          store_name: true,
          city: true,
          address: true,
          time_zone: true,
        },
      });
    }

    const whereClause = {};
    if (storeId) {
      whereClause.schedule = { store_id: storeId };
      await syncExpiredSchedulesToDb({ storeId, staffId });
    } else if (managerScopeStoreFilter) {
      whereClause.schedule = { store: managerScopeStoreFilter };
    } else {
      return res.status(200).json({
        status: 'success',
        totalReports: 0,
        store: null,
        data: [],
      });
    }

    // Filter rentang waktu langsung di PostgreSQL (?range=week|month) agar tidak menarik seluruh riwayat sepanjang masa
    const rangeParam = (req.query.range || '').toString().toLowerCase();
    if (rangeParam === 'week' || rangeParam === 'month') {
      const tzInfo = resolveStoreTimezone(activeStore?.time_zone);
      const nowParts = getStoreDateParts(new Date(), tzInfo.iana);
      let startDateStr = `${nowParts.dateStr.slice(0, 7)}-01`;
      if (rangeParam === 'week') {
        const localNoon = new Date(`${nowParts.dateStr}T12:00:00Z`);
        const daysSinceMonday = (localNoon.getUTCDay() + 6) % 7;
        const mondayLocal = new Date(localNoon.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000);
        startDateStr = mondayLocal.toISOString().slice(0, 10);
      }
      const startDateTime = new Date(`${startDateStr}T00:00:00${tzInfo.offsetString}`);
      whereClause.OR = [
        { completed_at: { gte: startDateTime } },
        { AND: [{ completed_at: null }, { created_at: { gte: startDateTime } }] },
      ];
    }

    const reports = await prisma.checklist_report.findMany({
      where: whereClause,
      select: {
        report_id: true,
        staff_id: true,
        status: true,
        completed_at: true,
        created_at: true,
        total_questions: true,
        answered_questions: true,
        duration_minute: true,
        schedule: {
          select: {
            title: true,
            end_time: true,
            store: {
              select: {
                store_id: true,
                store_name: true,
                time_zone: true,
                city: true,
                address: true,
              },
            },
            checklist_template: {
              select: { template_name: true },
            },
          },
        },
        staff: {
          select: { staff_id: true, name: true },
        },
        checklist_answer: {
          select: { task_id: true, answer: true, comment: true },
        },
        attachment: {
          where: {
            OR: [{ file_type: 'signature' }, { signer_name: { not: null } }],
          },
          select: { file_type: true, signer_name: true, signer_role: true },
        },
      },
      orderBy: [
        { completed_at: 'desc' },
        { created_at: 'desc' },
      ],
    });

    const staffExtrasMap = await getStaffExtrasMap(reports.map((r) => r.staff_id));
    const groupsMap = new Map();

    for (const r of reports) {
      const rStoreTz = resolveStoreTimezone(r.schedule?.store?.time_zone);
      const dateObj = r.completed_at || r.created_at || new Date();
      const dateKey = formatDateString(dateObj, rStoreTz.iana);

      const answersList = r.checklist_answer || [];
      const totalAnswers = r.total_questions || answersList.length || 0;
      const noAnswers = answersList.filter(a => a.answer === 'no');
      const naAnswers = answersList.filter(a => a.answer === 'N/A' || a.answer === 'na');
      const hasIssues = noAnswers.length > 0;
      const applicableTotal = Math.max(1, totalAnswers - naAnswers.length);

      const isNonCompliant = r.status === 'tidak_mengerjakan' || r.status === 'tidak_patuh';
      let scoreText = '100% Sesuai';
      if (isNonCompliant) {
        scoreText = '0% (Tidak Patuh)';
      } else if (totalAnswers > 0) {
        const compliantCount = Math.max(0, applicableTotal - noAnswers.length);
        const pct = Math.max(0, Math.min(100, Math.round((compliantCount / applicableTotal) * 100)));
        scoreText = `${pct}% Skor SOP`;
      } else {
        scoreText = '0% Skor SOP';
      }

      const isExplicitLate = r.status === 'terlambat' || r.status === 'late' || r.status === 'submitted_late';
      let isLate = isExplicitLate;
      if (!isNonCompliant && !isLate && r.schedule?.end_time && (r.completed_at || r.created_at)) {
        const schedEndTime = formatTimeString(r.schedule.end_time, rStoreTz.iana);
        const reportTime = formatTimeString(r.completed_at || r.created_at, rStoreTz.iana);
        const [eH, eM] = schedEndTime.split(':').map(Number);
        const [rH, rM] = reportTime.split(':').map(Number);
        if (!isNaN(eH) && !isNaN(rH) && (rH * 60 + rM > eH * 60 + eM)) {
          isLate = true;
        }
      }

      let statusType = 'selesai';
      let statusBadge = 'Selesai';
      let rightBadge = undefined;

      if (isNonCompliant) {
        statusType = 'tidak_patuh';
        statusBadge = 'Tidak Patuh';
        rightBadge = 'Tidak Mengerjakan';
      } else if (hasIssues) {
        statusType = 'temuan';
        statusBadge = isLate ? `${noAnswers.length} Temuan (Terlambat)` : `${noAnswers.length} Temuan`;
        rightBadge = isLate ? 'Terlambat' : `${noAnswers.length} Temuan`;
      } else if (isLate) {
        statusType = 'terlambat';
        statusBadge = 'Terlambat';
        rightBadge = 'Terlambat';
      }

      const completedTimeStr = formatTimeString(dateObj, rStoreTz.iana);

      // Ambil nama dan role auditor dari attachment tanda tangan atau staff DB
      const sigAttachment = r.attachment?.find(a => a.file_type === 'signature' || a.signer_name);
      const staffExtra = r.staff_id ? staffExtrasMap.get(r.staff_id.toString()) : null;
      const auditor = isNonCompliant ? '-' : (sigAttachment?.signer_name || r.staff?.name || user?.fullName || 'Staf Lapangan');
      const auditorRole = isNonCompliant ? null : (sigAttachment?.signer_role || staffExtra?.position || 'Auditor Lapangan');

      const firstIssueComment = noAnswers.find(a => a.comment)?.comment;
      const notes = isNonCompliant
        ? 'Melewati batas toleransi pengerjaan 1 jam. Ditutup otomatis oleh sistem dan tercatat sebagai Tidak Mengerjakan / Tidak Patuh.'
        : (firstIssueComment || (hasIssues ? `${noAnswers.length} butir checklist bermasalah.` : 'Semua butir checklist sesuai standar SOP operasional.'));

      const item = {
        id: r.report_id.toString(),
        time: `${completedTimeStr} ${rStoreTz.abbr}`,
        title: r.schedule?.title || r.schedule?.checklist_template?.template_name || 'Checklist Operasional',
        auditor,
        auditorRole,
        itemCount: isNonCompliant ? 'Tidak Dikerjakan' : `${totalAnswers} Item Checklist`,
        scoreText,
        statusType,
        statusBadge,
        rightBadge,
        isLate: Boolean(isLate && !isNonCompliant),
        isGpsValid: !isNonCompliant,
        storeName: r.schedule?.store?.store_name || user?.storeName || 'Toko Cabang',
        notes,
        completedAt: dateObj.toISOString(),
        totalQuestions: totalAnswers,
        answeredQuestions: isNonCompliant ? 0 : (r.answered_questions ?? totalAnswers),
        durationMinute: r.duration_minute || 0,
        issues: noAnswers.map(a => ({
          taskId: a.task_id?.toString(),
          comment: a.comment,
        })),
      };

      if (!groupsMap.has(dateKey)) {
        groupsMap.set(dateKey, []);
      }
      groupsMap.get(dateKey).push(item);
    }

    const historyTzInfo = resolveStoreTimezone(reports[0]?.schedule?.store?.time_zone);
    const todayStr = getStoreDateParts(new Date(), historyTzInfo.iana).dateStr;
    const yesterdayStr = getStoreDateParts(new Date(Date.now() - 24 * 60 * 60 * 1000), historyTzInfo.iana).dateStr;

    const resultGroups = [];
    for (const [dKey, items] of groupsMap.entries()) {
      const dObj = new Date(`${dKey}T12:00:00Z`);
      const dateFormatted = dObj.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: historyTzInfo.iana,
      }).toUpperCase();

      let dateHeader = dateFormatted;
      if (dKey === todayStr) {
        dateHeader = `HARI INI — ${dateFormatted}`;
      } else if (dKey === yesterdayStr) {
        dateHeader = `KEMARIN — ${dateFormatted}`;
      }

      resultGroups.push({
        dateKey: dKey,
        dateHeader,
        itemCountLabel: `${items.length} Checklist`,
        items,
      });
    }

    let primaryStore = null;
    if (activeStore) {
      primaryStore = {
        id: activeStore.store_id.toString(),
        name: activeStore.store_name,
        location: activeStore.city || activeStore.address || 'Cabang Gerai',
        code: `ST-${activeStore.store_id}`,
        address: activeStore.address || 'Alamat gerai belum diatur',
      };
    } else if (reports.length > 0 && reports[0].schedule?.store) {
      const s = reports[0].schedule.store;
      primaryStore = {
        id: s.store_id.toString(),
        name: s.store_name,
        location: s.city || s.address || 'Cabang Gerai',
        code: `ST-${s.store_id}`,
        address: s.address || 'Alamat gerai belum diatur',
      };
    }

    return res.status(200).json({
      status: 'success',
      totalReports: reports.length,
      store: primaryStore,
      data: resultGroups,
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal mengambil riwayat audit staff');
  }
};
