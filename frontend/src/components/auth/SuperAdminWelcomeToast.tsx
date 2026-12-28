"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ShieldCheck, X } from "lucide-react";
import { AuthService, AuthUser } from "@/lib/auth";

export const SUPERADMIN_LOGIN_WELCOME_KEY = "superadmin_login_welcome_at";
const WELCOME_MAX_AGE_MS = 120_000;
const AUTO_HIDE_MS = 3000;

export default function SuperAdminWelcomeToast() {
  const [visible, setVisible] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const prefersReducedMotion = useReducedMotion();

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
  const displayName = user?.fullName || (isSuperAdmin ? "Super Admin" : "Admin");
  const displayRole = user?.role || (isSuperAdmin ? "Super Admin" : "Admin");

  return (
    <AnimatePresence>
      {visible && user && (
        <motion.div
          key="superadmin-welcome-card"
          initial={prefersReducedMotion ? { opacity: 0 } : { y: -24, opacity: 0 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { y: -16, opacity: 0 }}
          transition={
            prefersReducedMotion
              ? { duration: 0.01 }
              : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
          }
          className="hm-welcome-toast"
          role="status"
          aria-live="polite"
        >
          <div className="hm-welcome-toast__surface">
            <div className="hm-welcome-toast__body">
              <ShieldCheck
                aria-hidden="true"
                className="hm-welcome-toast__glyph w-5 h-5 stroke-[1.9]"
              />

              <div className="hm-welcome-toast__copy">
                <p className="hm-welcome-toast__title">
                  Selamat datang, {displayName}
                </p>
                <p className="hm-welcome-toast__meta">
                  Masuk sebagai {displayRole}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setVisible(false)}
                aria-label="Tutup sambutan"
                className="hm-welcome-toast__close"
              >
                <X aria-hidden="true" className="w-4 h-4 stroke-[2]" />
              </button>
            </div>

            <div className="hm-welcome-toast__track" aria-hidden="true">
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: prefersReducedMotion ? 1 : 0 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : AUTO_HIDE_MS / 1000,
                  ease: "linear",
                }}
                className="hm-welcome-toast__bar"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
