"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  ArrowRight,
  Store,
  Layers,
  Zap,
} from "lucide-react";
import { AuthService } from "@/lib/auth";
import {
  FREE_TRIAL_OR_DEMO_QUOTA,
  SUBSCRIPTION_PLANS_CATALOG,
} from "@/lib/subscription";

export default function SubscriptionPricingView() {
  const router = useRouter();
  const [isYearly, setIsYearly] = useState(false);

  const plans = SUBSCRIPTION_PLANS_CATALOG;

  const handleSelectPlan = (plan: typeof plans[0]) => {
    const nominal = isYearly ? plan.yearlyPrice : plan.monthlyPrice;
    const cycle = isYearly ? "Tahunan" : "Bulanan";
    const currentUser = AuthService.getCurrentUser();

    try {
      localStorage.setItem("selected_checkout_plan", plan.name);
      localStorage.setItem("selected_billing_cycle", isYearly ? "yearly" : "monthly");
      localStorage.setItem("subscription_duration_days", isYearly ? "365" : "30");
    } catch {}

    const params = new URLSearchParams({
      package: plan.name,
      nominal: String(nominal),
      cycle: cycle,
      superAdminId: currentUser?.rawId || (currentUser?.id ? String(currentUser.id).replace(/^sa-/, "") : "") || "",
      email: currentUser?.email || "",
      name: currentUser?.fullName || "",
    });
    router.push(`/checkout?${params.toString()}`);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 bg-gradient-to-r from-slate-900 via-[#193f53] to-slate-900 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-bold tracking-wide mb-2 backdrop-blur-sm border border-white/10">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>HARGA RESMI LANDING PAGE</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Pilihan Paket &amp; Harga Langganan
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl">
            Tersinkronisasi langsung dengan katalog harga landing page. Pilih paket sesuai jumlah cabang toko atau buka halaman promo utama.
          </p>
        </div>

        <Link
          href="/#pricing"
          target="_blank"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-bold text-xs shadow-md transition-all cursor-pointer shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#193f53]" />
          <span>Buka di Landing Page (/#pricing)</span>
        </Link>
      </div>

      <div className="p-6 sm:p-8 space-y-8">
        {/* Billing Cycle Toggle */}
        <div className="flex items-center justify-center">
          <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200 shadow-2xs select-none">
            <button
              type="button"
              onClick={() => setIsYearly(false)}
              className={`px-5 py-2 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer ${
                !isYearly
                  ? "bg-[#26455E] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setIsYearly(true)}
              className={`flex items-center gap-2 px-5 py-2 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer ${
                isYearly
                  ? "bg-[#26455E] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Tahunan</span>
              <span
                className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                  isYearly
                    ? "bg-sky-400 text-[#142636]"
                    : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                }`}
              >
                Hemat 20%
              </span>
            </button>
          </div>
        </div>

        {/* 3 Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`relative rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 ${
                plan.isPopular
                  ? "bg-gradient-to-b from-[#f0f9ff] to-white border-2 border-sky-400 shadow-md shadow-sky-500/10 hover:shadow-lg"
                  : "bg-white border border-slate-200/90 hover:border-slate-300 shadow-2xs hover:shadow-sm"
              }`}
            >
              {plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-gradient-to-r from-sky-500 to-blue-600 text-white rounded-full text-[10px] font-extrabold uppercase tracking-wider shadow-sm">
                  Paling Populer
                </div>
              )}

              <div>
                <div className="mb-4">
                  <h3 className="text-lg font-black text-slate-900 tracking-tight">
                    {plan.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                    {plan.description}
                  </p>
                </div>

                <div className="my-4 pb-4 border-b border-slate-100">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      {isYearly ? plan.yearlyPriceFormatted : plan.monthlyPriceFormatted}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">
                      {isYearly ? "/tahun" : "/bulan"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    {isYearly ? plan.yearlySubtext : plan.monthlySubtext}
                  </p>
                </div>

                <ul className="space-y-3 text-xs text-slate-600 mb-6">
                  {plan.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          plan.isPopular ? "text-sky-600" : "text-emerald-600"
                        }`}
                      />
                      <span className="leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleSelectPlan(plan)}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    plan.isPopular
                      ? "bg-[#26455E] hover:bg-[#1a3042] text-white shadow-md shadow-[#26455E]/20"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-800"
                  }`}
                >
                  <span>Pilih {plan.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer Notes */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Pembayaran terenkripsi aman via SparkPay Gateway Snap.js (Token-Based)</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Free Tier / Demo 7 Hari: {FREE_TRIAL_OR_DEMO_QUOTA.maxWorkspaces} workspace &amp; {FREE_TRIAL_OR_DEMO_QUOTA.maxStores} toko ({FREE_TRIAL_OR_DEMO_QUOTA.quotaCode})
          </span>
        </div>
      </div>
    </div>
  );
}
