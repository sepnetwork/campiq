"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EnvelopeSimple, Lock, User, CheckCircle, ArrowRight } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { toPersianDigits } from "@/lib/format";

type AuthMode = "login" | "register" | "verify" | "forgot" | "reset";

export function AuthClient({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const { setUser } = useAuth();

  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const finishAuth = (user: { id: string; email: string; fullName: string; phone: string }) => {
    setUser(user);
    router.replace(nextPath);
    router.refresh();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.verificationRequired && typeof data.email === "string") {
          setEmail(data.email);
          setMode("verify");
          setCooldown(60);
          setNotice("کد تأیید به ایمیل شما ارسال شد. لطفاً کد ۶ رقمی را وارد کنید.");
        } else {
          setError(data.error || "ورود انجام نشد.");
        }
        return;
      }
      finishAuth(data.user);
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ثبت‌نام انجام نشد.");
        return;
      }
      setEmail(data.email || email);
      setCode("");
      setMode("verify");
      setCooldown(60);
      setNotice("کد تأیید ۶ رقمی به ایمیل شما ارسال شد.");
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "کد تأیید نادرست است.");
        return;
      }
      finishAuth(data.user);
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (busy || cooldown > 0) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/resend-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ارسال مجدد کد انجام نشد.");
        return;
      }
      setCooldown(60);
      setNotice("کد تأیید جدید به ایمیل شما ارسال شد.");
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ارسال کد بازیابی انجام نشد.");
        return;
      }
      setMode("reset");
      setCooldown(60);
      setNotice("اگر حسابی با این ایمیل ثبت شده باشد، کد بازیابی برایتان ارسال شده است.");
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تغییر رمز عبور انجام نشد.");
        return;
      }
      finishAuth(data.user);
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    "w-full h-11 rounded-xl border border-rule bg-canvas ps-10 pe-3 text-sm text-ink focus:outline-none focus:border-pine";

  return (
    <div className="rounded-3xl border border-rule bg-surface p-6 sm:p-8 space-y-6">
      {(mode === "login" || mode === "register") && (
        <div className="grid grid-cols-2 rounded-2xl bg-stage p-1 text-sm font-bold">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setNotice("");
            }}
            className={`h-10 rounded-xl transition-colors cursor-pointer ${
              mode === "login" ? "bg-pine text-white" : "text-muted hover:text-ink"
            }`}
          >
            ورود به حساب
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
              setNotice("");
            }}
            className={`h-10 rounded-xl transition-colors cursor-pointer ${
              mode === "register" ? "bg-pine text-white" : "text-muted hover:text-ink"
            }`}
          >
            ثبت‌نام با ایمیل
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-ember/40 bg-ember/10 p-3 text-xs sm:text-sm font-medium text-ember">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-verified/40 bg-verified/10 p-3 text-xs sm:text-sm font-medium text-verified flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </p>
      )}

      {mode === "login" && (
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="auth-login-email" className="block text-xs font-bold text-ink">ایمیل</label>
            <div className="relative">
              <EnvelopeSimple className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-login-email"
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputClass + " text-start"}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-login-pass" className="block text-xs font-bold text-ink">رمز عبور</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-login-pass"
                type="password"
                dir="ltr"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClass + " text-start"}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setMode("forgot");
                setError("");
                setNotice("");
              }}
              className="text-xs font-semibold text-ember hover:underline cursor-pointer"
            >
              رمز عبور را فراموش کرده‌اید؟
            </button>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-ember hover:bg-ember-hover text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? "در حال بررسی…" : "ورود به حساب کاربری"}
          </button>
        </form>
      )}

      {mode === "register" && (
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="auth-reg-name" className="block text-xs font-bold text-ink">نام و نام خانوادگی</label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-reg-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً سارا احمدی"
                className={inputClass}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-reg-email" className="block text-xs font-bold text-ink">ایمیل</label>
            <div className="relative">
              <EnvelopeSimple className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-reg-email"
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputClass + " text-start"}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-reg-pass" className="block text-xs font-bold text-ink">رمز عبور (حداقل ۸ کاراکتر)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-reg-pass"
                type="password"
                dir="ltr"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="حداقل ۸ کاراکتر"
                className={inputClass + " text-start"}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-ember hover:bg-ember-hover text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? "در حال ارسال کد تأیید…" : "ثبت‌نام و ارسال کد تأیید"}
          </button>
        </form>
      )}

      {mode === "verify" && (
        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-ink">تأیید نشانی ایمیل</h2>
            <p className="text-xs text-muted leading-relaxed">
              کد ۶ رقمی ارسال‌شده به <bdi dir="ltr" className="font-bold text-ink">{email}</bdi> را وارد کنید.
            </p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-otp" className="block text-xs font-bold text-ink">کد تأیید ۶ رقمی</label>
            <input
              id="auth-otp"
              type="text"
              dir="ltr"
              inputMode="numeric"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full h-12 rounded-xl border border-rule bg-canvas px-4 text-center text-lg font-bold tracking-[0.4em] text-ink focus:outline-none focus:border-pine"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-pine hover:bg-pine-light text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? "در حال بررسی…" : "تأیید و ورود"}
          </button>
          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={handleResend}
              className="font-semibold text-ember hover:underline disabled:text-muted disabled:no-underline cursor-pointer"
            >
              {cooldown > 0 ? `ارسال مجدد تا ${toPersianDigits(cooldown)} ثانیه` : "ارسال مجدد کد تأیید"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setNotice("");
              }}
              className="inline-flex items-center gap-1 text-muted hover:text-ink cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>تغییر ایمیل</span>
            </button>
          </div>
        </form>
      )}

      {mode === "forgot" && (
        <form onSubmit={handleForgot} className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-ink">بازیابی رمز عبور</h2>
            <p className="text-xs text-muted">نشانی ایمیل حساب خود را وارد کنید تا کد بازیابی برایتان ارسال شود.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-forgot-email" className="block text-xs font-bold text-ink">ایمیل</label>
            <div className="relative">
              <EnvelopeSimple className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-forgot-email"
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputClass + " text-start"}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-pine hover:bg-pine-light text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? "در حال ارسال…" : "ارسال کد بازیابی"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setNotice("");
            }}
            className="w-full text-xs text-muted hover:text-ink cursor-pointer"
          >
            بازگشت به فرم ورود
          </button>
        </form>
      )}

      {mode === "reset" && (
        <form onSubmit={handleReset} className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-ink">تعیین رمز عبور جدید</h2>
            <p className="text-xs text-muted">کد ۶ رقمی ارسال‌شده به ایمیل و رمز عبور جدید را وارد کنید.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-reset-code" className="block text-xs font-bold text-ink">کد بازیابی ۶ رقمی</label>
            <input
              id="auth-reset-code"
              type="text"
              dir="ltr"
              inputMode="numeric"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full h-12 rounded-xl border border-rule bg-canvas px-4 text-center text-lg font-bold tracking-[0.4em] text-ink focus:outline-none focus:border-pine"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-reset-pass" className="block text-xs font-bold text-ink">رمز عبور جدید (حداقل ۸ کاراکتر)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                id="auth-reset-pass"
                type="password"
                dir="ltr"
                required
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="رمز عبور جدید"
                className={inputClass + " text-start"}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-ember hover:bg-ember-hover text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? "در حال ذخیره…" : "تغییر رمز عبور و ورود"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setNotice("");
            }}
            className="w-full text-xs text-muted hover:text-ink cursor-pointer"
          >
            بازگشت به فرم ورود
          </button>
        </form>
      )}
    </div>
  );
}
