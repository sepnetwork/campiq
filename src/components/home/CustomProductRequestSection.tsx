"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle, LinkSimple, PaperPlaneTilt } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";

const STEPS = [
  {
    number: "۰۱",
    title: "ثبت لینک کالا",
    detail: "نشانی محصول و در صورت نیاز رنگ، سایز یا تعداد را وارد کنید.",
  },
  {
    number: "۰۲",
    title: "برآورد قیمت و زمان تحویل",
    detail: "هزینهٔ نهایی تومانی و بازهٔ تقریبی رسیدن کالا محاسبه می‌شود.",
  },
  {
    number: "۰۳",
    title: "اعلام نتیجه و ثبت سفارش",
    detail: "جزئیات قیمت و تحویل به شما اطلاع داده می‌شود تا در صورت تأیید، خرید انجام شود.",
  },
];

interface SubmittedRequest {
  code: string;
  storeHost: string;
  hasEmail: boolean;
}

export function CustomProductRequestSection() {
  const { user } = useAuth();
  const [productUrl, setProductUrl] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitted, setSubmitted] = useState<SubmittedRequest | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName((prev) => prev || user.fullName || "");
    setPhone((prev) => prev || user.phone || "");
    setEmail((prev) => prev || user.email || "");
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/product-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productUrl,
          fullName,
          phone,
          email,
          quantity,
          notes,
          website,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { code?: string; storeHost?: string; error?: string }
        | null;

      if (!res.ok || !data?.code) {
        setErrorMsg(data?.error || "ثبت درخواست انجام نشد. لطفاً دوباره امتحان کنید.");
        return;
      }

      setSubmitted({
        code: data.code,
        storeHost: data.storeHost || "",
        hasEmail: Boolean(email.trim()),
      });
    } catch {
      setErrorMsg("ارتباط با سرور برقرار نشد. لطفاً دوباره امتحان کنید.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setProductUrl("");
    setQuantity("1");
    setNotes("");
    setErrorMsg("");
    setSubmitted(null);
  };

  const inputClass =
    "w-full h-11 rounded-xl border border-rule bg-canvas px-3.5 text-sm text-ink placeholder:text-muted/80";

  return (
    <section
      id="custom-product-request"
      aria-labelledby="custom-request-title"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12"
    >
      <div className="grid overflow-hidden rounded-3xl border border-rule bg-surface lg:grid-cols-[5fr_7fr]">
        <div className="bg-pine text-canvas p-6 sm:p-10 flex flex-col justify-between gap-7">
          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-lime">
              <LinkSimple aria-hidden="true" className="size-4" />
              <span>سفارش با لینک مستقیم</span>
            </p>
            <h2
              id="custom-request-title"
              className="text-2xl sm:text-3xl font-black leading-snug text-canvas"
            >
              کالای مورد نظرتان در سایت نیست؟ لینکش را بفرستید
            </h2>
            <p className="text-sm text-canvas/80 leading-relaxed">
              لینک هر محصولی را از آمازون، دکتلون، نون یا هر فروشگاه آنلاین خارجی دیگر اینجا ثبت کنید. تیم ما موجودی، قیمت نهایی تومانی و زمان تحویل را بررسی کرده و به شما اطلاع می‌دهد.
            </p>
          </div>

          <ol className="space-y-3 border-t border-canvas/15 pt-5">
            {STEPS.map((step) => (
              <li key={step.number} className="flex items-start gap-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-pine-light text-xs font-black text-lime">
                  {step.number}
                </span>
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-canvas">{step.title}</h3>
                  <p className="text-xs text-canvas/75 leading-relaxed">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="p-6 sm:p-10 bg-surface">
          {submitted ? (
            <div
              role="status"
              className="h-full flex flex-col justify-center items-start gap-5 rounded-2xl border border-verified/30 bg-verified/5 p-6 sm:p-8"
            >
              <div className="inline-flex items-center gap-2 text-verified font-black text-lg">
                <CheckCircle aria-hidden="true" weight="fill" className="size-6 shrink-0" />
                <span>درخواست شما با موفقیت ثبت شد</span>
              </div>

              <div className="flex flex-wrap gap-3 text-xs sm:text-sm">
                <div className="rounded-xl border border-rule bg-surface px-4 py-2.5">
                  <span className="text-muted">کد پیگیری: </span>
                  <strong dir="ltr" className="text-ink">
                    <bdi>{submitted.code}</bdi>
                  </strong>
                </div>
                {submitted.storeHost && (
                  <div className="rounded-xl border border-rule bg-surface px-4 py-2.5">
                    <span className="text-muted">فروشگاه: </span>
                    <strong dir="ltr" className="text-ink">
                      <bdi>{submitted.storeHost}</bdi>
                    </strong>
                  </div>
                )}
              </div>

              <p className="text-sm text-ink/90 leading-relaxed">
                لینک محصول شما در صف بررسی قرار گرفت. پس از بررسی موجودی و محاسبهٔ هزینهٔ نهایی، قیمت و زمان تحویل از طریق تماس
                {submitted.hasEmail ? " و ایمیل" : ""} به شما اعلام می‌شود.
              </p>

              <button
                type="button"
                onClick={handleReset}
                className="min-h-11 rounded-xl bg-pine hover:bg-pine-light px-5 text-sm font-bold text-canvas transition-colors cursor-pointer"
              >
                ثبت لینک محصول دیگر
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="text"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />

              <label className="grid gap-1.5 text-sm font-semibold text-ink">
                <span>لینک صفحهٔ محصول *</span>
                <input
                  required
                  type="url"
                  dir="ltr"
                  name="productUrl"
                  value={productUrl}
                  onChange={(e) => setProductUrl(e.target.value)}
                  placeholder="https://www.amazon.ae/dp/..."
                  className={inputClass + " text-left"}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="grid gap-1.5 text-sm font-semibold text-ink">
                  <span>نام و نام خانوادگی *</span>
                  <input
                    required
                    type="text"
                    name="fullName"
                    minLength={2}
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثلاً علی رضایی"
                    className={inputClass}
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-semibold text-ink">
                  <span>شمارهٔ همراه *</span>
                  <input
                    required
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    name="phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789"
                    className={inputClass + " text-left"}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_7.5rem] gap-4">
                <label className="grid gap-1.5 text-sm font-semibold text-ink">
                  <span>ایمیل (اختیاری، برای دریافت نتیجه)</span>
                  <input
                    type="email"
                    dir="ltr"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className={inputClass + " text-left"}
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-semibold text-ink">
                  <span>تعداد</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    inputMode="numeric"
                    dir="ltr"
                    name="quantity"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className={inputClass + " text-left"}
                  />
                </label>
              </div>

              <label className="grid gap-1.5 text-sm font-semibold text-ink">
                <span>توضیحات تکمیلی (اختیاری)</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  name="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="سایز، رنگ، مدل دقیق یا هر نکتهٔ دیگری که هنگام خرید مهم است…"
                  className="w-full rounded-xl border border-rule bg-canvas p-3.5 text-sm text-ink placeholder:text-muted/80"
                />
              </label>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-ember/40 bg-ember/10 px-4 py-3 text-xs sm:text-sm font-semibold text-ember"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto min-h-12 px-6 rounded-xl bg-pine hover:bg-pine-light disabled:opacity-65 text-canvas text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PaperPlaneTilt aria-hidden="true" className="size-4" />
                <span>{loading ? "در حال ثبت درخواست…" : "ثبت لینک برای اعلام قیمت و زمان تحویل"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
