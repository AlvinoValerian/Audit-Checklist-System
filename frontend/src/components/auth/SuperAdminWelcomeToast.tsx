"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ShieldCheck, X } from "lucide-react";
import { AuthService, AuthUser } from "@/lib/auth";

export const SUPERADMIN_LOGIN_WELCOME_KEY = "superadmin_login_welcome_at";
const WELCOME_MAX_AGE_MS = 120_000;
const AUTO_HIDE_MS = 3000;

export default function SuperAdminWelcomeToast() {
  const [visible, setVisible] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    queueMicrotask(() => {
      try {
        const rawFlag = localStorage.getItem(SUPERADMIN_LOGIN_WELCOME_KEY);
        if (!rawFlag) return;

        const flagTs = Number(rawFlag);
        const currentUser = AuthService.getCurrentUser();
        const roleLower = (currentUser?.role || "").trim().toLowerCase();
        const isAllowedRole =
          roleLower === "super admin" ||
          roleLower === "admin" ||
          roleLower === "area admin";

        if (
          !currentUser ||
          !isAllowedRole ||
          !Number.isFinite(flagTs) ||
          Date.now() - flagTs > WELCOME_MAX_AGE_MS
        ) {
          localStorage.removeItem(SUPERADMIN_LOGIN_WELCOME_KEY);
          return;
        }

        localStorage.removeItem(SUPERADMIN_LOGIN_WELCOME_KEY);
        setUser(currentUser);
        setVisible(true);

        hideTimer = setTimeout(() => {
          setVisible(false);
        }, AUTO_HIDE_MS);
      } catch {}
    });

    return () => {
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  const isSuperAdmin =
    (user?.role || "").trim().toLowerCase() === "super admin";

  return (
    <AnimatePresence>
      {visible && user && (
        <motion.div
          key="superadmin-welcome-card"
          initial={{ y: -120, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -120, opacity: 0, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 340, damping: 24 }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-sm pointer-events-auto"
          role="status"
          aria-live="polite"
        >
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#193f53] via-[#26455E] to-[#0284c7] text-white shadow-xl shadow-[#193f53]/30 border border-white/20">
            <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-sky-300/20 blur-xl pointer-events-none" />

            <div className="relative z-10 px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-sky-200 stroke-[2.2]" />
              </div>

              <div className="min-w-0 flex-1 pr-1">

                <h3 className="text-xs sm:text-sm font-bold text-white tracking-tight truncate">
                  Selamat datang, {user.fullName || (isSuperAdmin ? "Super Admin" : "Admin")}!
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setVisible(false)}
                aria-label="Tutup sambutan"
                className="p-1 rounded-md text-white/70 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Progress bar animasi mundur 5.5 detik */}
            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: AUTO_HIDE_MS / 1000, ease: "linear" }}
              style={{ transformOrigin: "left" }}
              className="h-0.5 w-full bg-sky-300/80"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
