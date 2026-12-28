"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import DashboardLayout, { SUPER_ADMIN_CONTENT_CLASS } from "@/components/layout/DashboardLayout";
import SuperAdminBentoDashboard from "./components/SuperAdminBentoDashboard";
import WorkspaceTable from "./components/WorkspaceTable";
import CreateWorkspaceModal from "./components/CreateWorkspaceModal";
import EditWorkspaceModal from "./components/EditWorkspaceModal";
import DeleteWorkspaceModal from "./components/DeleteWorkspaceModal";
import Modal from "@/components/ui/Modal";
import { WorkspaceService } from "@/services/workspace.service";
import { Workspace, WorkspaceStatsData } from "@/types/workspace";
import { AuthService, TenantQuotaSnapshot } from "@/lib/auth";
import { buildCheckoutUrl } from "@/lib/subscription";
import {
  Pencil,
  Building2,
  Store,
  User,
  MapPin,
  AlertCircle,
  LayoutGrid,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";

export default function WorkspacePage() {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [quota, setQuota] = useState<TenantQuotaSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [stats, setStats] = useState<WorkspaceStatsData>({
    totalWorkspaces: 0,
    activeWorkspaces: 0,
    inactiveWorkspaces: 0,
    totalStores: 0,
  });

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedWorkspaceToEdit, setSelectedWorkspaceToEdit] =
    useState<Workspace | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteTargetWorkspace, setDeleteTargetWorkspace] =
    useState<Workspace | null>(null);

  const [selectedDetailWorkspace, setSelectedDetailWorkspace] =
    useState<Workspace | null>(null);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Periksa status pembayaran saat masuk ke workspace (Eksklusif Super Admin)
  useEffect(() => {
    try {
      const user = AuthService.getCurrentUser();
      const isSuperAdmin = !user?.role || user?.role === "Super Admin";
      const isPaid =
        user?.paymentStatus === "Lunas" ||
        user?.isPaid === true ||
        localStorage.getItem("superadmin_paid") === "true";
      const requireCheckout = localStorage.getItem("show_payment_modal_on_workspace") === "true";
      const pendingPayment = localStorage.getItem("pending_superadmin_payment") === "true";

      if (isPaid) {
        localStorage.setItem("superadmin_paid", "true");
        localStorage.removeItem("show_payment_modal_on_workspace");
        localStorage.removeItem("pending_superadmin_payment");
      } else if (isSuperAdmin && (requireCheckout || pendingPayment)) {
        const savedPlan = localStorage.getItem("selected_checkout_plan");
        const savedCycle = (localStorage.getItem("selected_billing_cycle") || "").toLowerCase();
        const isYearly = savedCycle.includes("year") || savedCycle.includes("tahun");

        localStorage.removeItem("show_payment_modal_on_workspace");
        localStorage.removeItem("pending_superadmin_payment");
        localStorage.setItem("checkout_return_url", "/workspace");

        router.replace(
          buildCheckoutUrl({
            plan: savedPlan,
            isYearly,
            rawId: user?.rawId,
            superAdminId: user?.id,
            email: user?.email,
            name: user?.fullName,
          })
        );
        return;
      }
    } catch {}
  }, [router]);

  const handleScrollToTable = () => {
    const el = document.getElementById("workspace-table-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  /**
   * Mengambil data workspace & admin langsung dari database PostgreSQL via backend API
   */
  const refreshData = async (options?: { silent?: boolean }) => {
    const isSilent = options?.silent ?? false;
    if (!isSilent && workspaces.length === 0) {
      setIsLoading(true);
    }
    try {
      const [list, quotaSnapshot] = await Promise.all([
        WorkspaceService.fetchAll(!isSilent),
        WorkspaceService.fetchQuota(undefined, !isSilent),
      ]);
      setWorkspaces(list);
      setStats(WorkspaceService.getStats(list));
      if (quotaSnapshot) setQuota(quotaSnapshot);
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Gagal memuat data workspace.";
      console.error("Gagal mengambil data workspace:", errorMessage);
      if (!isSilent) toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const [list, quotaSnapshot] = await Promise.all([
          WorkspaceService.fetchAll(false),
          WorkspaceService.fetchQuota(undefined, false),
        ]);
        if (!active) return;
        setWorkspaces(list);
        setStats(WorkspaceService.getStats(list));
        if (quotaSnapshot) setQuota(quotaSnapshot);
      } catch (err: unknown) {
        if (!active) return;
        const errorMessage =
          err instanceof Error ? err.message : "Gagal memuat data workspace.";
        console.error("Gagal mengambil data workspace:", errorMessage);
        toast.error(errorMessage);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadInitial();

    // Auto-refresh silent polling di background setiap 20 detik saat tab aktif
    const interval = setInterval(() => {
      if (
        !document.hidden &&
        !isCreateModalOpen &&
        !isEditModalOpen &&
        !isDeleteModalOpen &&
        !selectedDetailWorkspace
      ) {
        void refreshData({ silent: true });
      }
    }, 20000);

    return () => {
      active = false;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCreateModalOpen, isEditModalOpen, isDeleteModalOpen, selectedDetailWorkspace]);

  const handleUpgradeNavigation = () => {
    try {
      localStorage.setItem("checkout_return_url", "/workspace");
    } catch {}
    router.push("/#pricing");
  };

  const handleOpenCreateModal = () => {
    if (quota && !quota.unlimited && quota.isWorkspaceLimitReached) {
      toast.warning(
        `Kuota workspace paket ${quota.planName} sudah penuh (${quota.activeWorkspaces}/${quota.maxWorkspaces} aktif). Silakan upgrade paket atau nonaktifkan workspace lain.`,
        {
          action: {
            label: "Upgrade Paket",
            onClick: handleUpgradeNavigation,
          },
        }
      );
      return;
    }
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (ws: Workspace) => {
    setSelectedWorkspaceToEdit(ws);
    setIsEditModalOpen(true);
  };

  const handleOpenDeleteModal = (ws: Workspace) => {
    setDeleteTargetWorkspace(ws);
    setIsDeleteModalOpen(true);
  };

  /**
   * Saat Super Admin masuk ke Workspace
   */
  const handleEnterWorkspace = (ws: Workspace) => {
    if (ws.status === "Nonaktif") {
      toast.error(`Workspace "${ws.name}" sedang dinonaktifkan. Seluruh sistem untuk workspace ini diberhentikan.`);
      return;
    }
    AuthService.setActiveWorkspace({
      id: ws.id,
      name: ws.name,
      companyName: ws.companyName || ws.name,
    });
    setSelectedDetailWorkspace(null);
    toast.success(`Berhasil beralih ke ruang kerja "${ws.name}"`);
    router.push(`/dashboard-monitoring?workspaceId=${ws.id}`);
  };

  const handleCreateSubmit = async (formData: {
    name: string;
    companyName: string;
    category: string;
    description: string;
    headquartersAddress: string;
    picName: string;
    picPhone: string;
    status: "Aktif" | "Nonaktif";
  }) => {
    setIsSubmitting(true);
    try {
      await WorkspaceService.createAsync({
        name: formData.name,
        companyName: formData.companyName,
        category: formData.category,
        companyCategory: formData.category,
        companyDescription: formData.description,
        description: formData.description,
        headquartersAddress: formData.headquartersAddress || "-",
        picName: formData.picName || "-",
        picPhone: formData.picPhone || "-",
        storeCount: 0,
        status: formData.status || "Aktif",
      });
      toast.success(`Workspace "${formData.name}" berhasil disimpan ke database!`);
      setIsCreateModalOpen(false);
      await refreshData();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : "Gagal menyimpan workspace";
      if (code === "PLAN_LIMIT_EXCEEDED" || code === "PLAN_OVER_QUOTA" || code === "SUBSCRIPTION_EXPIRED") {
        toast.error(msg, {
          action: {
            label: "Upgrade Paket",
            onClick: handleUpgradeNavigation,
          },
        });
      } else {
        toast.error(msg);
      }
      await refreshData({ silent: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (formData: Partial<Workspace>) => {
    if (!selectedWorkspaceToEdit) return;
    setIsSubmitting(true);
    try {
      await WorkspaceService.updateAsync(selectedWorkspaceToEdit.id, formData);
      toast.success(
        `Workspace "${formData.companyName || formData.name || selectedWorkspaceToEdit.name}" berhasil diperbarui!`
      );
      setIsEditModalOpen(false);
      setSelectedWorkspaceToEdit(null);
      await refreshData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui workspace";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetWorkspace) return;
    const isDeactivating = deleteTargetWorkspace.status === "Aktif";
    const newStatus = isDeactivating ? "Nonaktif" : "Aktif";

    setIsSubmitting(true);
    try {
      await WorkspaceService.updateAsync(deleteTargetWorkspace.id, { status: newStatus });
      toast.success(
        isDeactivating
          ? `Workspace "${deleteTargetWorkspace.name}" berhasil dinonaktifkan.`
          : `Workspace "${deleteTargetWorkspace.name}" berhasil diaktifkan kembali.`
      );
      setIsDeleteModalOpen(false);
      setDeleteTargetWorkspace(null);
      await refreshData();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : "Gagal mengubah status workspace";
      if (code === "PLAN_LIMIT_EXCEEDED" || code === "PLAN_OVER_QUOTA" || code === "SUBSCRIPTION_EXPIRED") {
        toast.error(msg, {
          action: {
            label: "Upgrade Paket",
            onClick: handleUpgradeNavigation,
          },
        });
      } else {
        toast.error(msg);
      }
      await refreshData({ silent: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DashboardLayout contentClassName={SUPER_ADMIN_CONTENT_CLASS}>
      <div className="max-w-7xl mx-auto">
        <SuperAdminBentoDashboard
          workspaces={workspaces}
          stats={stats}
          quota={quota}
          isLoading={isLoading}
          onAddWorkspace={handleOpenCreateModal}
          onEnterWorkspace={handleEnterWorkspace}
          onScrollToTable={handleScrollToTable}
        />

      {/* Peringatan Over-Quota Paket (hanya muncul jika melebihi kuota) */}
      {quota && !quota.unlimited && quota.isOverQuota && (
        <div className="mb-5 rounded-[var(--radius-card)] border border-[var(--color-error-rule)] bg-[var(--color-error-bg)] text-[var(--color-error-ink)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-[var(--radius-input)] flex items-center justify-center shrink-0 mt-0.5 bg-[var(--color-cotton)] text-[var(--color-error-ink)] border border-[var(--color-error-rule)]">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="text-xs leading-relaxed">
              <div className="font-semibold flex flex-wrap items-center gap-2">
                <span>{`Over-Quota Paket ${quota.planName}`}</span>
                <span className="hm-app-badge hm-app-badge--neutral hm-app-num">
                  {quota.activeWorkspaces}/{quota.maxWorkspaces ?? "-"} Workspace |{" "}
                  {quota.activeStores}/{quota.maxStores ?? "-"} Toko
                </span>
              </div>
              <p className="text-xs opacity-90 mt-0.5">
                Pemakaian workspace/toko aktif melebihi batas paket saat ini. Pembuatan jadwal &amp; penambahan cabang baru dibatasi sementara hingga Anda upgrade paket atau menonaktifkan kelebihan cabang.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleUpgradeNavigation}
            className="hm-app-btn hm-app-btn--primary shrink-0"
          >
            Upgrade Paket
          </button>
        </div>
      )}

      <div id="workspace-table-section" className="scroll-mt-6">
        <div className="flex items-center justify-between gap-2 mb-3 px-1">
          <div>
            <h2 className="hm-app-title text-base sm:text-lg">
              Semua Workspace
            </h2>
            <p className="hm-app-subtitle">
              Klik nama workspace untuk masuk langsung ke Dashboard Monitoring cabang gerai.
            </p>
          </div>
        </div>

        <WorkspaceTable
          workspaces={workspaces}
          isLoading={isLoading}
          isWorkspaceLimitReached={Boolean(quota && !quota.unlimited && quota.isWorkspaceLimitReached)}
          quota={quota}
          onAdd={handleOpenCreateModal}
          onDetail={(ws) => setSelectedDetailWorkspace(ws)}
          onEdit={handleOpenEditModal}
          onDelete={handleOpenDeleteModal}
        />
      </div>
      </div>

      {/* 1. Modal Tambah Workspace (Create) */}
      <CreateWorkspaceModal
        isOpen={isCreateModalOpen}
        isSubmitting={isSubmitting}
        onClose={() => {
          if (!isSubmitting) setIsCreateModalOpen(false);
        }}
        onSubmit={handleCreateSubmit}
      />

      {/* 2. Modal Edit Workspace (Edit) */}
      <EditWorkspaceModal
        isOpen={isEditModalOpen}
        isSubmitting={isSubmitting}
        workspace={selectedWorkspaceToEdit}
        onClose={() => {
          if (!isSubmitting) {
            setIsEditModalOpen(false);
            setSelectedWorkspaceToEdit(null);
          }
        }}
        onSubmit={handleEditSubmit}
      />

      {/* 3. Modal Konfirmasi Hapus/Nonaktifkan Workspace (Soft Delete) */}
      <DeleteWorkspaceModal
        isOpen={isDeleteModalOpen}
        isSubmitting={isSubmitting}
        workspace={deleteTargetWorkspace}
        onClose={() => {
          if (!isSubmitting) {
            setIsDeleteModalOpen(false);
            setDeleteTargetWorkspace(null);
          }
        }}
        onConfirm={handleConfirmDelete}
      />

      {/* 4. Modal Detail Workspace */}
      {selectedDetailWorkspace && (() => {
        const picName = selectedDetailWorkspace.picName || "-";
        const picPhone = selectedDetailWorkspace.picPhone || "-";
        const address = selectedDetailWorkspace.headquartersAddress || "-";

        const storeList: string[] = Array.isArray(selectedDetailWorkspace.stores)
          ? selectedDetailWorkspace.stores
              .map((s: { name?: string; store_name?: string } | string) =>
                typeof s === "string" ? s : s.name || s.store_name || ""
              )
              .filter(Boolean)
          : [];

        return (
          <Modal
            isOpen={!!selectedDetailWorkspace}
            onClose={() => setSelectedDetailWorkspace(null)}
            title="Detail Informasi Workspace"
            maxWidth="max-w-2xl"
          >
            <div className="space-y-4">
              {/* Header Profile Workspace */}
              <div className="hm-app-well flex items-center justify-between p-3.5 border border-[var(--color-rule)]">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-[var(--radius-card)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] flex items-center justify-center font-semibold text-base shrink-0">
                    <Building2 className="w-5 h-5 text-[var(--color-paper-3)]" />
                  </div>
                  <div>
                    <h4 className="hm-app-title text-sm sm:text-base leading-tight">
                      {selectedDetailWorkspace.name}
                    </h4>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-[var(--color-muted)] font-medium">
                        {selectedDetailWorkspace.companyName ||
                          selectedDetailWorkspace.name}
                      </span>
                      <span className="hm-app-badge hm-app-badge--neutral">
                        {selectedDetailWorkspace.category ||
                          selectedDetailWorkspace.companyCategory ||
                          "Ritel Modern"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="hm-app-badge hm-app-badge--neutral hm-app-num px-3 py-1.5">
                  <Store className="w-4 h-4 text-[var(--color-accent)]" />
                  <span className="font-semibold text-xs">
                    {selectedDetailWorkspace.storeCount}
                  </span>
                  <span className="text-xs font-normal">
                    Outlet Aktif
                  </span>
                </div>
              </div>

              {/* 2-Column Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Left Column */}
                <div className="space-y-3">
                  {/* Deskripsi Workspace */}
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
                      Deskripsi Workspace
                    </div>
                    <div className="hm-app-well p-3 text-xs text-[var(--color-ink-2)] leading-relaxed min-h-[75px]">
                      {selectedDetailWorkspace.description ||
                        selectedDetailWorkspace.companyDescription ||
                        "-"}
                    </div>
                  </div>

                  {/* Kontak Person (PIC) */}
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
                      Kontak Person (PIC)
                    </div>
                    <div className="hm-app-well p-2.5 flex items-center gap-2.5 text-xs text-[var(--color-ink)] font-medium">
                      <User className="w-4 h-4 text-[var(--color-muted)] shrink-0" />
                      <span>
                        {picName} {picPhone !== "-" ? `(${picPhone})` : ""}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Column */}
                <div className="space-y-3">
                  {/* Alamat Kantor Pusat */}
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
                      Alamat Kantor Pusat
                    </div>
                    <div className="hm-app-well p-3 flex items-start gap-2.5 text-xs text-[var(--color-ink-2)] leading-relaxed min-h-[75px]">
                      <MapPin className="w-4 h-4 text-[var(--color-muted)] shrink-0 mt-0.5" />
                      <span>{address}</span>
                    </div>
                  </div>

                  {/* Toko Terdaftar */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold text-[var(--color-muted)]">
                        Toko Terdaftar
                      </span>
                      <span className="hm-app-num text-xs text-[var(--color-muted)] font-medium">
                        {storeList.length} Toko Terdaftar
                      </span>
                    </div>

                    <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                      {storeList.length > 0 ? (
                        storeList.map((storeName, i) => (
                          <div
                            key={i}
                            className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] px-3 py-1.5 text-xs text-[var(--color-ink)] font-medium hover:border-[var(--color-rule-2)] transition-colors"
                          >
                            {storeName}
                          </div>
                        ))
                      ) : (
                        <div className="hm-app-well text-xs text-[var(--color-muted)] italic py-3 text-center">
                          Belum ada toko yang terdaftar di workspace ini
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--color-rule)]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleEnterWorkspace(selectedDetailWorkspace)}
                    className="hm-app-btn hm-app-btn--primary"
                    title="Masuk ke Dashboard Monitoring Workspace ini"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-[var(--color-paper-3)]" />
                    <span>Masuk Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--color-paper-3)] ml-0.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDetailWorkspace(null)}
                    className="hm-app-btn hm-app-btn--secondary"
                  >
                    Tutup
                  </button>
                  {selectedDetailWorkspace.status !== "Nonaktif" && (
                    <button
                      type="button"
                      onClick={() => {
                        const wsToEdit = selectedDetailWorkspace;
                        setSelectedDetailWorkspace(null);
                        handleOpenEditModal(wsToEdit);
                      }}
                      className="hm-app-btn hm-app-btn--primary"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Workspace</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}
    </DashboardLayout>
  );
}
