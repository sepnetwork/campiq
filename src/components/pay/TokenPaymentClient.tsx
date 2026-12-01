"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "@phosphor-icons/react";

export function TokenPaymentClient({
  token,
  paymentEnabled,
}: {
  token: string;
  paymentEnabled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(action: "pay" | "verify") {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/payments/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ارتباط با درگاه پرداخت برقرار نشد.");
        return;
      }
      if (data.paymentUrl) {
        const url = new URL(data.paymentUrl);
        if (url.origin !== "https://gateway.zibal.ir" || !/^\/start\/\d+$/.test(url.pathname)) {
          throw new Error("Invalid gateway");
        }
        window.location.assign(url.href);
        return;
      }
      setNotice("وضعیت پرداخت بررسی شد.");
      router.refresh();
    } catch {
      setError("ارتباط با درگاه پرداخت برقرار نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-xl border border-ember/40 bg-ember/10 p-3 text-xs sm:text-sm font-medium text-ember">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-verified/40 bg-verified/10 p-3 text-xs sm:text-sm font-medium text-verified">
          {notice}
        </p>
      )}
      {paymentEnabled ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void run("pay")}
              className="flex-1 min-w-44 h-12 rounded-xl bg-ember hover:bg-ember-hover px-6 text-sm font-bold text-white cursor-pointer disabled:opacity-60 transition-colors"
            >
              {busy ? "در حال انتقال به درگاه…" : "ورود به درگاه پرداخت آنلاین"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run("verify")}
              className="h-12 rounded-xl border border-rule bg-canvas px-4 text-xs sm:text-sm font-semibold text-ink cursor-pointer disabled:opacity-60"
            >
              بررسی پرداخت انجام‌شده
            </button>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="w-4 h-4 text-pine shrink-0" />
            <span>پرداخت از طریق درگاه امن بانکی انجام می‌شود.</span>
          </p>
        </div>
      ) : (
        <p className="rounded-xl bg-stage p-3 text-xs sm:text-sm text-muted">
          درگاه پرداخت در حال حاضر آماده نیست. لطفاً با پشتیبانی تماس بگیرید.
        </p>
      )}
    </div>
  );
}
