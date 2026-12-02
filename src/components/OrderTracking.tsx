"use client";

import { useState } from "react";
import { formatCurrencyTotals, formatToman, type CurrencyTotal } from "@/lib/format";

interface Status {
  code: string;
  statusLabel: string;
  status: string;
  totalToman: number;
  sourceTotals?: CurrencyTotal[];
  trackingCode: string;
  bankRef: string | null;
  paymentEnabled: boolean;
}

export function OrderTracking({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: "lookup" | "pay" | "verify") {
    if (busy) return;
    setBusy(true);
    setError("");
    if (action === "lookup") setOrder(null);
    try {
      const response = await fetch("/api/orders/track", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, phone, action }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "ارتباط با فروشگاه برقرار نشد.");
        return;
      }
      if (data.paymentUrl) {
        const url = new URL(data.paymentUrl);
        if (url.origin !== "https://gateway.zibal.ir" || !/^\/start\/\d+$/.test(url.pathname)) throw new Error("Invalid gateway");
        window.location.assign(url.href);
      } else {
        setOrder(data.order);
      }
    } catch {
      setError("ارتباط با فروشگاه برقرار نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <form className="space-y-4 rounded-2xl border border-rule bg-surface p-5" onSubmit={(event) => { event.preventDefault(); void run("lookup"); }}>
        <label className="grid gap-1 text-sm font-bold">کد سفارش<input required dir="ltr" maxLength={16} className="h-11 rounded-xl border border-rule px-3" value={code}
          onChange={(event) => { setCode(event.target.value); setOrder(null); }} placeholder="CMP-…" /></label>
        <label className="grid gap-1 text-sm font-bold">شماره همراه سفارش<input required dir="ltr" type="tel" maxLength={11} className="h-11 rounded-xl border border-rule px-3" value={phone}
          onChange={(event) => { setPhone(event.target.value); setOrder(null); }} placeholder="09…" /></label>
        <button disabled={busy} className="w-full rounded-xl bg-pine px-5 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50">{busy ? "در حال بررسی…" : "نمایش وضعیت"}</button>
      </form>
      {error && <p role="alert" className="rounded-xl bg-stage p-3 text-sm text-ember">{error}</p>}
      {order && (
        <article className="space-y-3 rounded-2xl border border-rule bg-surface p-5 text-sm">
          <h2 className="font-black">سفارش <bdi>{order.code}</bdi></h2>
          <p>وضعیت · <strong>{order.statusLabel}</strong></p>
          {(order.status === "pending" || order.totalToman <= 0) ? (
            order.sourceTotals && order.sourceTotals.length > 0 ? (
              <p>مبلغ سایت مرجع · <strong dir="ltr">{formatCurrencyTotals(order.sourceTotals)}</strong></p>
            ) : (
              <p>مبلغ سفارش · <strong>در انتظار قیمت‌گذاری</strong></p>
            )
          ) : (
            <p>مبلغ سفارش · <strong>{formatToman(order.totalToman)}</strong></p>
          )}
          {order.trackingCode && <p>رهگیری مرسوله · <bdi>{order.trackingCode}</bdi></p>}
          {order.bankRef && <p>مرجع بانکی · <bdi>{order.bankRef}</bdi></p>}
          {order.status === "pending" && <p className="text-muted">پس از تأیید تأمین، لینک پرداخت در همین صفحه فعال می‌شود.</p>}
          {order.paymentEnabled && <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void run("pay")} className="rounded-xl bg-pine px-4 py-2 font-bold text-white cursor-pointer">پرداخت آنلاین</button>
            <button type="button" disabled={busy} onClick={() => void run("verify")} className="rounded-xl border border-rule px-4 py-2 cursor-pointer">بررسی پرداخت انجام‌شده</button>
          </div>}
        </article>
      )}
    </div>
  );
}
