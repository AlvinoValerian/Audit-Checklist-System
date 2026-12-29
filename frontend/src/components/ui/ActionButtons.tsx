"use client";

import React from "react";
import { Eye, Pencil, Trash2, RotateCcw, Loader2 } from "lucide-react";

interface ActionButtonsProps {
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onRestore?: () => void;
  
  viewTitle?: string;
  editTitle?: string;
  deleteTitle?: string;
  restoreTitle?: string;
  editDisabled?: boolean;
  editDisabledTitle?: string;
  deleteDisabled?: boolean;
  deleteDisabledTitle?: string;
  align?: "center" | "end" | "start";
  className?: string;
  alignRestoreWithDelete?: boolean;
  hasViewSlot?: boolean;
  isRestoring?: boolean;
}

export default function ActionButtons({
  onView,
  onEdit,
  onDelete,
  onRestore,
  viewTitle = "Lihat Detail",
  editTitle = "Edit",
  deleteTitle = "Hapus",
  restoreTitle = "Aktifkan Kembali",
  editDisabled = false,
  editDisabledTitle,
  deleteDisabled = false,
  deleteDisabledTitle,
  align = "end",
  className = "",
  alignRestoreWithDelete = true,
  hasViewSlot = true,
  isRestoring = false,
}: ActionButtonsProps) {
  const justifyClass =
    align === "center"
      ? "justify-center"
      : align === "start"
      ? "justify-start"
      : "justify-end";

  return (
    <div className={`flex items-center ${justifyClass} gap-1.5 ${className}`}>
      {/* Slot 1: View Button or Placeholder when restoring */}
      {onView ? (
        <button
          type="button"
          onClick={onView}
          title={viewTitle}
          aria-label={viewTitle}
          className="hm-app-icon-btn hm-app-icon-btn--ghost"
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
        </button>
      ) : (
        alignRestoreWithDelete && onRestore && !onDelete && !onEdit && hasViewSlot && (
          <div className="w-8 h-8 pointer-events-none select-none invisible" aria-hidden="true" />
        )
      )}

      {/* Slot 2: Edit Button or Placeholder when restoring */}
      {onEdit ? (
        <button
          type="button"
          onClick={editDisabled ? undefined : onEdit}
          disabled={editDisabled}
          title={editDisabled ? (editDisabledTitle || editTitle) : editTitle}
          aria-label={editDisabled ? (editDisabledTitle || editTitle) : editTitle}
          className={`hm-app-icon-btn hm-app-icon-btn--ghost ${
            editDisabled
              ? "opacity-40 cursor-not-allowed"
              : "text-[var(--color-accent)] hm-app-icon-btn--accent"
          }`}
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
        </button>
      ) : (
        alignRestoreWithDelete && onRestore && !onDelete && (
          <div className="w-8 h-8 pointer-events-none select-none invisible" aria-hidden="true" />
        )
      )}

      {/* Slot 3: Delete Button */}
      {onDelete && (
        <button
          type="button"
          onClick={deleteDisabled ? undefined : onDelete}
          disabled={deleteDisabled}
          title={deleteDisabled ? (deleteDisabledTitle || deleteTitle) : deleteTitle}
          aria-label={deleteDisabled ? (deleteDisabledTitle || deleteTitle) : deleteTitle}
          className={`hm-app-icon-btn hm-app-icon-btn--ghost ${
            deleteDisabled
              ? "opacity-40 cursor-not-allowed"
              : "text-[var(--color-error-ink)] hm-app-icon-btn--danger"
          }`}
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {/* Slot 3 (Alternative): Restore Button (aligned with Delete) */}
      {onRestore && (
        <button
          type="button"
          onClick={onRestore}
          disabled={isRestoring}
          title={restoreTitle}
          aria-label={restoreTitle}
          className="hm-app-icon-btn hm-app-icon-btn--ghost text-[var(--color-success-ink)] hm-app-icon-btn--success disabled:opacity-50"
        >
          {isRestoring ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}
