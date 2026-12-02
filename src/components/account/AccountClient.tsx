"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, Package, Plus, Trash, PencilSimple, SignOut, CheckCircle } from "@phosphor-icons/react";
import type { UserAddress } from "@/lib/addresses";
import type { AuthUser } from "@/lib/user-auth";
import type { SourceCurrency } from "@/types/product";
import { useAuth } from "@/context/AuthContext";
import { formatCurrencyTotals, formatSourcePrice, formatToman, sumByCurrency, toPersianDigits } from "@/lib/format";
import { AddressFields, EMPTY_ADDRESS_FORM, type AddressFormValues } from "./AddressFields";

export interface AccountOrderView {
  id: string;
  code: string;
  status: string;
  statusLabel: string;
  totalToman: number;
  fullName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  deliveryNote: string;
  trackingCode: string;
  paymentEnabled: boolean;
  bankRef: string | null;
  createdAt: string;
  items: {
    productId: string;
    title: string;
    storeName: string;
    quantity: number;
    unitToman: number;
    sourcePrice: number | null;
    sourceCurrency: SourceCurrency | null;
  }[];
}

export function AccountClient({
  user,
  initialOrders,
  initialAddresses,
}: {
  user: AuthUser;
  initialOrders: AccountOrderView[];
  initialAddresses: UserAddress[];
}) {
  const router = useRouter();
  const { logout } = useAuth();
  const [tab, setTab] = useState<"orders" | "addresses">("orders");
  const [orders, setOrders] = useState<AccountOrderView[]>(initialOrders);
  const [addresses, setAddresses] = useState<UserAddress[]>(initialAddresses);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AddressFormValues>({ ...EMPTY_ADDRESS_FORM, recipientName: user.fullName, phone: user.phone });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reloadAddresses = async () => {
    const res = await fetch("/api/account/addresses", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setAddresses(data.addresses ?? []);
    }
  };

  const reloadOrders = async () => {
    const res = await fetch("/api/account/orders", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const endpoint = editingId ? `/api/account/addresses/${editingId}` : "/api/account/addresses";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ذخیرهٔ آدرس انجام نشد.");
        return;
      }
      await reloadAddresses();
      setShowForm(false);
      setEditingId(null);
      setForm({ ...EMPTY_ADDRESS_FORM, recipientName: user.fullName, phone: user.phone });
      setNotice("آدرس با موفقیت ذخیره شد.");
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/account/addresses/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "حذف آدرس انجام نشد.");
        return;
      }
      await reloadAddresses();
      setNotice("آدرس حذف شد.");
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/account/addresses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      });
      if (res.ok) await reloadAddresses();
    } finally {
      setBusy(false);
    }
  };

  const handleOrderPayment = async (orderId: string, action: "pay" | "verify") => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/account/orders/${orderId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "عملیات پرداخت انجام نشد.");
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
      await reloadOrders();
      setNotice("وضعیت پرداخت به‌روزرسانی شد.");
    } catch {
      setError("ارتباط با درگاه پرداخت برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/");
    router.refresh();
  };

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(new Date(iso));

  return (
    <section className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-rule bg-surface p-5 sm:p-6">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-ink">سلام {user.fullName || "کاربر گرامی"}</h1>
          <p className="text-sm text-muted">
            <bdi dir="ltr">{user.email}</bdi>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-rule bg-canvas px-4 text-xs font-bold text-ink hover:border-ember hover:text-ember cursor-pointer"
        >
          <SignOut className="w-4 h-4" />
          <span>خروج از حساب</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold border transition-colors cursor-pointer ${
            tab === "orders" ? "bg-pine text-white border-pine" : "bg-surface text-ink border-rule hover:border-ink"
          }`}
        >
          <Package className="w-4 h-4" />
          <span>سفارش‌های من ({toPersianDigits(orders.length)})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("addresses")}
          className={`inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold border transition-colors cursor-pointer ${
            tab === "addresses" ? "bg-pine text-white border-pine" : "bg-surface text-ink border-rule hover:border-ink"
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>آدرس‌ها و اطلاعات ارسال ({toPersianDigits(addresses.length)})</span>
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-ember/40 bg-ember/10 p-3 text-sm font-medium text-ember">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-verified/40 bg-verified/10 p-3 text-sm font-medium text-verified flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </p>
      )}

      {tab === "orders" ? (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-3xl border border-rule bg-surface p-8 text-center space-y-4">
              <p className="text-base font-bold text-ink">هنوز سفارشی ثبت نکرده‌اید.</p>
              <Link
                href="/shop"
                className="inline-flex h-11 items-center justify-center rounded-full bg-ember px-6 text-sm font-bold text-white"
              >
                مشاهده تجهیزات فروشگاه
              </Link>
            </div>
          ) : (
            orders.map((order) => {
              const isPending = order.status === "pending" || order.totalToman <= 0;
              const sourceTotals = sumByCurrency(
                order.items.flatMap((item) =>
                  item.sourcePrice != null && item.sourcePrice > 0 && item.sourceCurrency
                    ? [{ amount: item.sourcePrice, currency: item.sourceCurrency, quantity: item.quantity }]
                    : []
                )
              );
              return (
              <article key={order.id} className="rounded-3xl border border-rule bg-surface p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
                  <div className="space-y-0.5">
                    <h2 className="text-base font-black text-ink">
                      سفارش <bdi dir="ltr">{order.code}</bdi>
                    </h2>
                    <p className="text-xs text-muted">ثبت‌شده در {formatDate(order.createdAt)}</p>
                  </div>
                  <span className="rounded-full bg-stage border border-rule px-3 py-1 text-xs font-bold text-ink">
                    {order.statusLabel}
                  </span>
                </div>

                <ul className="divide-y divide-rule text-sm">
                  {order.items.map((item) => (
                    <li key={item.productId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <Link href={`/product/${item.productId}`} className="font-semibold hover:underline">
                          <bdi>{item.title}</bdi>
                        </Link>
                        <p className="text-xs text-muted"><bdi>{item.storeName}</bdi></p>
                      </div>
                      <span className="text-xs sm:text-sm font-bold">
                        {isPending && item.sourcePrice != null && item.sourcePrice > 0 && item.sourceCurrency ? (
                          <>
                            {toPersianDigits(item.quantity)} ×{" "}
                            <bdi dir="ltr">{formatSourcePrice(item.sourcePrice, item.sourceCurrency)}</bdi>
                          </>
                        ) : item.unitToman > 0 ? (
                          `${toPersianDigits(item.quantity)} × ${formatToman(item.unitToman)}`
                        ) : (
                          `${toPersianDigits(item.quantity)} عدد`
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="grid gap-3 rounded-2xl bg-canvas p-4 text-xs sm:text-sm md:grid-cols-2">
                  <div className="space-y-1">
                    <p className="font-bold text-ink">اطلاعات ارسال</p>
                    <p className="text-muted">
                      {order.fullName} · <bdi dir="ltr">{toPersianDigits(order.phone)}</bdi>
                    </p>
                    <p className="text-muted">
                      {order.province ? `${order.province}، ${order.city}` : order.city} — {order.address}
                    </p>
                    {order.postalCode && (
                      <p className="text-muted">کد پستی: <bdi dir="ltr">{toPersianDigits(order.postalCode)}</bdi></p>
                    )}
                  </div>
                  <div className="space-y-1 md:text-end">
                    {isPending ? (
                      <>
                        <p className="text-muted">مبلغ سایت مرجع</p>
                        <p className="text-lg font-black text-ink">
                          {sourceTotals.length > 0 ? (
                            <bdi dir="ltr">{formatCurrencyTotals(sourceTotals)}</bdi>
                          ) : (
                            "در انتظار قیمت‌گذاری"
                          )}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-muted">مبلغ سفارش</p>
                        <p className="text-lg font-black text-ink">{formatToman(order.totalToman)}</p>
                      </>
                    )}
                    {order.trackingCode && (
                      <p className="text-xs text-pine font-semibold">کد رهگیری مرسوله: <bdi dir="ltr">{order.trackingCode}</bdi></p>
                    )}
                    {order.bankRef && (
                      <p className="text-xs text-verified font-semibold">شماره مرجع پرداخت: <bdi dir="ltr">{order.bankRef}</bdi></p>
                    )}
                  </div>
                </div>

                {order.status === "pending" && (
                  <p className="text-xs text-muted">
                    این سفارش در انتظار بررسی و تأیید قیمت نهایی تومانی توسط تیم پشتیبانی است. پس از تأیید، لینک پرداخت به ایمیل شما ارسال می‌شود.
                  </p>
                )}

                {order.paymentEnabled && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOrderPayment(order.id, "pay")}
                      className="h-10 rounded-xl bg-ember hover:bg-ember-hover px-5 text-xs sm:text-sm font-bold text-white cursor-pointer disabled:opacity-60"
                    >
                      پرداخت آنلاین
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOrderPayment(order.id, "verify")}
                      className="h-10 rounded-xl border border-rule bg-canvas px-4 text-xs sm:text-sm font-semibold text-ink cursor-pointer disabled:opacity-60"
                    >
                      بررسی پرداخت انجام‌شده
                    </button>
                  </div>
                )}
              </article>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-ink">دفترچه آدرس‌های ارسال</h2>
            {!showForm && addresses.length < 10 && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm({
                    ...EMPTY_ADDRESS_FORM,
                    recipientName: user.fullName,
                    phone: user.phone,
                    isDefault: addresses.length === 0,
                  });
                  setShowForm(true);
                  setError("");
                  setNotice("");
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ember px-4 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن آدرس جدید</span>
              </button>
            )}
          </div>

          {showForm && (
            <form onSubmit={handleSaveAddress} className="rounded-3xl border border-rule bg-surface p-5 sm:p-6 space-y-4">
              <h3 className="text-base font-bold text-ink">{editingId ? "ویرایش آدرس" : "ثبت آدرس جدید"}</h3>
              <AddressFields values={form} onChange={setForm} idPrefix="account-addr" />
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 rounded-xl bg-pine px-6 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {busy ? "در حال ذخیره…" : "ذخیرهٔ آدرس"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                  className="h-11 rounded-xl border border-rule bg-canvas px-5 text-sm font-semibold text-ink cursor-pointer"
                >
                  انصراف
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 && !showForm ? (
            <div className="rounded-3xl border border-rule bg-surface p-8 text-center text-sm text-muted">
              هنوز آدرسی ذخیره نشده است. برای سرعت بیشتر در ثبت سفارش، آدرس ارسال خود را اضافه کنید.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {addresses.map((addr) => (
                <article key={addr.id} className="rounded-2xl border border-rule bg-surface p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-ink">
                        {addr.label || `${addr.province}، ${addr.city}`}
                      </h3>
                      {addr.isDefault && (
                        <span className="rounded-full bg-verified/15 px-2.5 py-0.5 text-[11px] font-bold text-verified">
                          پیش‌فرض
                        </span>
                      )}
                    </div>
                    <p className="text-ink font-medium">{addr.recipientName}</p>
                    <p className="text-xs text-muted">
                      شماره تماس: <bdi dir="ltr">{toPersianDigits(addr.phone)}</bdi> · کد پستی:{" "}
                      <bdi dir="ltr">{toPersianDigits(addr.postalCode)}</bdi>
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      {addr.province}، {addr.city} — {addr.address}
                    </p>
                    {addr.deliveryNote && <p className="text-xs text-pine">توضیح: {addr.deliveryNote}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-3 text-xs">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSetDefault(addr.id)}
                        className="rounded-lg border border-rule px-3 py-1.5 font-semibold text-ink hover:border-pine cursor-pointer"
                      >
                        تنظیم به عنوان پیش‌فرض
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(addr.id);
                        setForm({
                          label: addr.label,
                          recipientName: addr.recipientName,
                          phone: addr.phone,
                          province: addr.province,
                          city: addr.city,
                          postalCode: addr.postalCode,
                          address: addr.address,
                          deliveryNote: addr.deliveryNote,
                          isDefault: addr.isDefault,
                        });
                        setShowForm(true);
                        setError("");
                        setNotice("");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rule px-3 py-1.5 font-semibold text-ink hover:border-ink cursor-pointer"
                    >
                      <PencilSimple className="w-3.5 h-3.5" />
                      <span>ویرایش</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteAddress(addr.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rule px-3 py-1.5 font-semibold text-ember hover:border-ember cursor-pointer"
                    >
                      <Trash className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
