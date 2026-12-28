const prisma = require('../config/prisma');
const { extractUser } = require('../middlewares/auth.middleware');
const { syncExpiredSchedulesToDb } = require('../utils/scheduleSync');
const { resolveScopedWorkspaceContext, assertWorkspaceAccess, sendSafeError } = require('../utils/tenantScope');

const INDONESIAN_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/**
 * GET /api/dashboard/monitoring
 * Mengambil ringkasan data analitik dashboard monitoring dengan aturan penilaian toko:
 * - Terlambat: -2 poin
 * - Issue Kritikal (High): -1 poin
 * - Issue Low (Rendah): -0.5 poin
 * - Tidak Mengerjakan: -5 poin
 */
exports.getMonitoringStats = async (req, res) => {
  try {
    const user = req.user || (await extractUser(req));
    const {
      workspaceId,
      storeName,
      startDate,
      endDate,
      month,
      status,
    } = req.query;

    const requestedWsId = workspaceId || req.headers['x-workspace-id'];

    // 1. ISOLASI TOTAL: Dashboard monitoring WAJIB untuk SATU workspace yang sah milik akun user
    const scope = await resolveScopedWorkspaceContext(user, requestedWsId, {
      teknisUseSingleDefaultOnAll: true,
    });
    if (!scope.ok) {
      return res.status(scope.status).json({
        status: 'error',
        message: scope.message,
      });
    }

    const cleanWsId = scope.targetWorkspaceId;
    if (!cleanWsId) {
      return res.status(404).json({
        status: 'error',
        message: 'Tidak ada workspace yang ditemukan untuk monitoring.',
      });
    }

    const wsAccess = await assertWorkspaceAccess(user, cleanWsId);
    if (!wsAccess.ok) {
      return res.status(wsAccess.status).json({
        status: 'error',
        message: wsAccess.message,
      });
    }

    const storeWhere = { status: 'active', workspace_id: cleanWsId };
    const reportWhere = { schedule: { store: { workspace_id: cleanWsId } } };

    // Prune query tanggal langsung di database (dengan buffer +-1 hari agar timezone tetap presisi untuk filter JS)
    if (startDate && endDate) {
      const startBuf = new Date(`${startDate}T00:00:00Z`);
      startBuf.setUTCDate(startBuf.getUTCDate() - 1);
      const endBuf = new Date(`${endDate}T23:59:59.999Z`);
      endBuf.setUTCDate(endBuf.getUTCDate() + 1);
      reportWhere.OR = [
        { completed_at: { gte: startBuf, lte: endBuf } },
        { started_at: { gte: startBuf, lte: endBuf } },
        { created_at: { gte: startBuf, lte: endBuf } },
      ];
    }

    // 2. Jalankan info workspace, auto-sync jadwal kedaluwarsa, dan daftar toko secara paralel
    const [currentWorkspace, , allStores] = await Promise.all([
      prisma.workspace.findUnique({
        where: { workspace_id: cleanWsId },
        select: {
          workspace_id: true,
          company_name: true,
          status: true,
          category: true,
        },
      }),
      syncExpiredSchedulesToDb({ workspaceId: cleanWsId }),
      prisma.store.findMany({
        where: storeWhere,
        select: {
          store_id: true,
          store_name: true,
          city: true,
          address: true,
        },
        orderBy: { store_name: 'asc' },
      }),
    ]);

    const storeNamesList = allStores.map((s) => s.store_name);

    // 4. Query data laporan audit dengan select minimal (tanpa blob store_picture / file_url)
    const reports = await prisma.checklist_report.findMany({
      where: reportWhere,
      select: {
        report_id: true,
        status: true,
        completed_at: true,
        started_at: true,
        created_at: true,
        total_questions: true,
        schedule: {
          select: {
            store: {
              select: {
                store_id: true,
                store_name: true,
              },
            },
          },
        },
        checklist_answer: {
          select: {
            answer: true,
            template_task: {
              select: {
                is_photo_required: true,
                priority: true,
              },
            },
          },
        },
        attachment: {
          select: {
            attachment_id: true,
            caption: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    // 5. In-Memory Filter berdasarkan parameter (Tanggal / Bulan, Toko, Status)
    let filteredReports = reports;

    // Filter Toko
    if (storeName && storeName !== 'Semua Toko' && !storeName.startsWith('Semua Toko')) {
      filteredReports = filteredReports.filter(
        (r) => r.schedule?.store?.store_name === storeName.trim()
      );
    }

    // Filter Tanggal
    if (startDate && endDate) {
      const start = new Date(`${startDate}T00:00:00Z`);
      const end = new Date(`${endDate}T23:59:59.999Z`);
      filteredReports = filteredReports.filter((r) => {
        const d = new Date(r.completed_at || r.started_at || r.created_at || new Date());
        return d >= start && d <= end;
      });
    } else if (month && month !== 'Semua Bulan') {
      filteredReports = filteredReports.filter((r) => {
        const d = new Date(r.completed_at || r.started_at || r.created_at || new Date());
        const mStr = `${INDONESIAN_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
        return mStr.toLowerCase().includes(month.trim().toLowerCase()) ||
               month.trim().toLowerCase().includes(INDONESIAN_MONTHS[d.getMonth()].toLowerCase());
      });
    }

    // Filter Status jika dipilih spesifik
    if (status && status !== 'Status Audit' && status !== 'Semua Status') {
      if (status === 'Selesai') {
        filteredReports = filteredReports.filter(
          (r) => r.status === 'completed' || r.status === 'submitted'
        );
      } else if (status === 'Tidak Mengerjakan') {
        filteredReports = filteredReports.filter(
          (r) => r.status === 'tidak_mengerjakan' || r.status === 'tidak_patuh'
        );
      } else if (status === 'Terlambat') {
        filteredReports = filteredReports.filter(
          (r) => r.status === 'terlambat' || r.status === 'late'
        );
      }
    }

    // 6. Hitung Status Audit (Donut Slices)
    let completedCount = 0;
    let missedCount = 0;
    let lateCount = 0;

    filteredReports.forEach((r) => {
      const st = r.status?.toLowerCase();
      if (st === 'tidak_mengerjakan' || st === 'tidak_patuh') {
        missedCount++;
      } else if (st === 'terlambat' || st === 'late') {
        lateCount++;
      } else {
        completedCount++;
      }
    });

    const auditStatusSegments = [
      { name: 'Selesai', value: completedCount, color: '#193f53' },
      { name: 'Tidak Mengerjakan', value: missedCount, color: '#dc2626' },
      { name: 'Terlambat', value: lateCount, color: '#eab308' },
    ];

    // 7. Hitung Temuan (Findings Analysis) & Performa per Toko
    // Inisialisasi data temuan per toko dan total prioritas
    let totalHighFindings = 0;
    let totalLowFindings = 0;
    const storeStatsMap = new Map();

    // Pastikan setiap toko yang ada di workspace tercatat
    allStores.forEach((st) => {
      storeStatsMap.set(st.store_name, {
        storeId: st.store_id.toString(),
        name: st.store_name,
        completedCount: 0,
        missedCount: 0,
        lateCount: 0,
        criticalIssueCount: 0, // High (-1)
        lowIssueCount: 0,      // Low (-0.5)
        totalFindings: 0,
      });
    });

    filteredReports.forEach((r) => {
      const sName = r.schedule?.store?.store_name;
      if (!sName) return;

      if (!storeStatsMap.has(sName)) {
        storeStatsMap.set(sName, {
          storeId: r.schedule?.store?.store_id?.toString() || '',
          name: sName,
          completedCount: 0,
          missedCount: 0,
          lateCount: 0,
          criticalIssueCount: 0,
          lowIssueCount: 0,
          totalFindings: 0,
        });
      }

      const storeStat = storeStatsMap.get(sName);
      const st = r.status?.toLowerCase();

      if (st === 'tidak_mengerjakan' || st === 'tidak_patuh') {
        storeStat.missedCount++;
      } else if (st === 'terlambat' || st === 'late') {
        storeStat.lateCount++;
      } else {
        storeStat.completedCount++;
      }

      // Hitung temuan butir inspeksi
      if (Array.isArray(r.checklist_answer) && r.checklist_answer.length > 0) {
        r.checklist_answer.forEach((ans) => {
          if (ans.answer === 'no') {
            const task = ans.template_task || {};
            const isHigh = Boolean(task.is_photo_required) || task.priority === 'High';
            if (isHigh) {
              storeStat.criticalIssueCount++;
              totalHighFindings++;
            } else {
              storeStat.lowIssueCount++;
              totalLowFindings++;
            }
            storeStat.totalFindings++;
          }
        });
      } else if (Array.isArray(r.attachment) && r.attachment.length > 0) {
        r.attachment.forEach((att) => {
          let caption = att.caption || '';
          let parsed = {};
          if (caption.startsWith('{')) {
            try {
              parsed = JSON.parse(caption);
            } catch (e) {}
          }
          if (parsed.hasIssue) {
            const isHigh =
              Boolean(parsed.isPhotoRequired ?? parsed.requirePhoto ?? true) ||
              parsed.priority === 'High' ||
              parsed.issueSeverity === 'Tinggi';
            if (isHigh) {
              storeStat.criticalIssueCount++;
              totalHighFindings++;
            } else {
              storeStat.lowIssueCount++;
              totalLowFindings++;
            }
            storeStat.totalFindings++;
          }
        });
      }
    });

    // 8. HITUNG SKOR PERFORMA PER TOKO SESUAI ATURAN USER:
    // - Base: 100 poin
    // - Toko Terlambat: -2 poin
    // - Issue Kritikal (High): -1 poin
    // - Issue Low (Rendah): -0.5 poin
    // - Tidak Mengerjakan: -5 poin
    const storeRanking = Array.from(storeStatsMap.values()).map((s) => {
      const deduction =
        s.lateCount * 2 +
        s.criticalIssueCount * 1 +
        s.lowIssueCount * 0.5 +
        s.missedCount * 5;

      const rawScore = 100 - deduction;
      const score = Math.max(0, Math.min(100, Math.round(rawScore * 10) / 10));

      return {
        name: s.name,
        score,
        lateCount: s.lateCount,
        criticalIssueCount: s.criticalIssueCount,
        lowIssueCount: s.lowIssueCount,
        missedCount: s.missedCount,
        totalFindings: s.totalFindings,
        totalDeduction: deduction,
      };
    });

    // Urutkan dari performa skor tertinggi ke terendah
    storeRanking.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    // 9. Data Analisis Temuan (Prioritas & Top 5 Toko)
    const grandTotalFindings = totalHighFindings + totalLowFindings;
    const findingsPriorities = [
      {
        name: 'High',
        count: totalHighFindings,
        color: '#cc0000',
        percentage: grandTotalFindings > 0 ? Math.round((totalHighFindings / grandTotalFindings) * 100) : 0,
      },
      {
        name: 'Low',
        count: totalLowFindings,
        color: '#eab308',
        percentage: grandTotalFindings > 0 ? Math.round((totalLowFindings / grandTotalFindings) * 100) : 0,
      },
    ];

    const formatShortStoreName = (rawName) => {
      return (rawName || '')
        .replace(/^Mie Gacoan - /i, '')
        .replace(/^Bakso Gacoan - /i, '')
        .replace(/^Jaya Abadi - /i, '')
        .replace(/^Dikichi Chicken - /i, '')
        .replace(/^(Malang|Surabaya|Jakarta|Bandung)\s+/i, ''); // Hapus nama kota agar nama cabang muat dan tidak kepotong
    };

    const topStoresFindings = [...storeRanking]
      .filter((s) => s.totalFindings > 0)
      .sort((a, b) => b.totalFindings - a.totalFindings)
      .slice(0, 5)
      .map((s) => ({
        name: formatShortStoreName(s.name),
        fullName: s.name,
        count: s.totalFindings,
      }));

    // 10. Hitung Tren Hasil Audit Mingguan (Minggu 1 s/d 4)
    // Kelompokkan skor audit berdasarkan rentang tanggal 1-7, 8-14, 15-21, 22-31
    const weekBuckets = [
      { week: 'Minggu 1', scores: [] },
      { week: 'Minggu 2', scores: [] },
      { week: 'Minggu 3', scores: [] },
      { week: 'Minggu 4', scores: [] },
    ];

    filteredReports.forEach((r) => {
      const d = new Date(r.completed_at || r.started_at || r.created_at || new Date());
      const day = d.getDate();
      let weekIdx = 0;
      if (day <= 7) weekIdx = 0;
      else if (day <= 14) weekIdx = 1;
      else if (day <= 21) weekIdx = 2;
      else weekIdx = 3;

      let score = 100;
      const isMissed = r.status === 'tidak_mengerjakan' || r.status === 'tidak_patuh';
      if (isMissed) {
        score = 0;
      } else {
        const totalQ = r.total_questions || 8;
        let issues = 0;
        if (Array.isArray(r.checklist_answer)) {
          issues = r.checklist_answer.filter((a) => a.answer === 'no').length;
        }
        score = Math.max(0, Math.min(100, Math.round(((totalQ - issues) / totalQ) * 100)));
      }
      weekBuckets[weekIdx].scores.push(score);
    });

    // Jika belum ada audit pada minggu tersebut, tampilkan 0% (bukan default statis 80%)
    const weeklyTrend = weekBuckets.map((wb) => {
      if (wb.scores.length > 0) {
        const avg = Math.round((wb.scores.reduce((a, b) => a + b, 0) / wb.scores.length) * 10) / 10;
        return { week: wb.week, score: avg };
      }
      return { week: wb.week, score: 0 };
    });

    // 11. Susun Objek Metrik Ringkasan Utama
    const metrics = {
      totalStores: allStores.length,
      completedAudits: completedCount,
      pendingAudits: missedCount,
      totalFindings: grandTotalFindings,
      resolvedFindings: 0,
      openFindings: grandTotalFindings,
    };

    return res.status(200).json({
      status: 'success',
      data: {
        workspace: currentWorkspace
          ? {
              id: currentWorkspace.workspace_id.toString(),
              name: currentWorkspace.company_name,
              status: currentWorkspace.status,
              category: currentWorkspace.category,
            }
          : null,
        metrics,
        auditStatusSegments,
        weeklyTrend,
        storeRanking,
        findingsAnalysis: {
          priorities: findingsPriorities,
          totalFindings: grandTotalFindings,
          topStores: topStoresFindings,
        },
        stores: [`Semua Toko (${allStores.length})`, ...storeNamesList],
      },
    });
  } catch (error) {
    return sendSafeError(res, error, 'Gagal mengambil data dashboard monitoring.');
  }
};
