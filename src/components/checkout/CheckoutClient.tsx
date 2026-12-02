"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle, MapPin, Plus, ShieldCheck, Truck } from "@phosphor-icons/react";
import type { UserAddress } from "@/lib/addresses";
import type { AuthUser } from "@/lib/user-auth";
import { useCart } from "@/context/CartContext";
import { formatCurrencyTotals, formatSourcePrice, formatToman, getEstimatedJalaliRange, toPersianDigits } from "@/lib/format";
import { AddressFields, EMPTY_ADDRESS_FORM, type AddressFormValues } from "@/components/account/AddressFields";

export function CheckoutClient({
  user,
  initialAddresses,
}: {
  user: AuthUser;
  initialAddresses: UserAddress[];
}) {
  const { items, subtotalToman, sourceTotals, combinedDeliveryRange, applyServerPrices, clearCart } = useCart();
  const [addresses] = useState<UserAddress[]>(initialAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    initialAddresses.find((a) => a.isDefault)?.id ?? initialAddresses[0]?.id ?? "new"
  );
  const [newAddress, setNewAddress] = useState<AddressFormValues>({
    ...EMPTY_ADDRESS_FORM,
    recipientName: user.fullName,
    phone: user.phone,
  });
  const [saveAddress, setSaveAddress] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<{ code: string; totalToman: number } | null>(null);
  const orderId = useRef<string | null>(null);

  const estimatedDates = combinedDeliveryRange
    ? getEstimatedJalaliRange(combinedDeliveryRange.minWeeks, combinedDeliveryRange.maxWeeks)
    : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || items.length === 0) return;

    const useSaved = selectedAddressId !== "new";
    const payload: Record<string, unknown> = {
      id: (orderId.current ??= crypto.randomUUID()),
      items: items.map((item) =>
        item.sourcePriceAmount > 0 && item.sourcePriceCurrency
          ? {
              productId: item.productId,
              quantity: item.quantity,
              expectedSourcePrice: item.sourcePriceAmount,
              expectedSourceCurrency: item.sourcePriceCurrency,
            }
          : {
              productId: item.productId,
              quantity: item.quantity,
              expectedUnitToman: item.priceToman,
            }
      ),
    };

    if (useSaved) {
      payload.addressId = selectedAddressId;
    } else {
      const cleanPhone = newAddress.phone.trim().replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));
      const cleanPostal = newAddress.postalCode
        .trim()
        .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15))
        .replace(/[\s-]/g, "");
      if (newAddress.recipientName.trim().length < 3) {
        setError("نام و نام خانوادگی تحویل‌گیرنده را کامل وارد کنید.");
        return;
      }
      if (!/^09\d{9}$/.test(cleanPhone)) {
        setError("شماره همراه باید با ۰۹ شروع شود و ۱۱ رقم باشد.");
        return;
      }
      if (!/^\d{10}$/.test(cleanPostal)) {
        setError("کد پستی باید دقیقاً ۱۰ رقم باشد.");
        return;
      }
      if (newAddress.city.trim().length < 2 || newAddress.address.trim().length < 8) {
        setError("نام شهر و نشانی کامل پستی را وارد کنید.");
        return;
      }
      payload.fullName = newAddress.recipientName.trim();
      payload.phone = cleanPhone;
      payload.province = newAddress.province.trim();
      payload.city = newAddress.city.trim();
      payload.postalCode = cleanPostal;
      payload.address = newAddress.address.trim();
      payload.deliveryNote = newAddress.deliveryNote.trim();
      payload.saveAddress = saveAddress;
    }

    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok || typeof result.code !== "string") {
        if (res.status === 409 && Array.isArray(result.prices)) {
          applyServerPrices(result.prices);
          orderId.current = null;
        }
        setError(typeof result.error === "string" ? result.error : "ثبت سفارش انجام نشد.");
        return;
      }
      orderId.current = null;
      clearCart();
      setConfirmedOrder({ code: result.code, totalToman: result.totalToman });
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره امتحان کن.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <section className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-3xl border border-rule bg-surface p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-verified/15 text-verified">
            <CheckCircle className="size-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-ink">درخواست سفارش شما ثبت شد</h1>
            <p className="text-sm text-muted">
              کد پیگیری سفارش:{" "}
              <bdi dir="ltr" className="rounded-lg border border-rule bg-stage px-2.5 py-0.5 font-bold text-ink">
                {confirmedOrder.code}
              </bdi>
            </p>
            <p className="text-sm text-muted leading-relaxed">
              سفارش شما در وضعیت <strong>در انتظار تأیید قیمت</strong> ثبت شده است. پس از بررسی موجودی و تأیید قیمت نهایی توسط مدیریت، لینک پرداخت آنلاین به ایمیل{" "}
              <bdi dir="ltr" className="font-semibold text-ink">{user.email}</bdi> ارسال خواهد شد.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/account"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-pine px-6 text-sm font-bold text-white"
            >
              مشاهده سفارش در حساب کاربری
            </Link>
            <Link
              href="/shop"
              className="inline-flex h-11 items-center justify-center rounded-xl border border-rule bg-canvas px-6 text-sm font-semibold text-ink"
            >
              بازگشت به فروشگاه
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-3xl border border-rule bg-surface p-8 text-center space-y-4">
          <h1 className="text-2xl font-black text-ink">سبد سفارش شما خالی است</h1>
          <p className="text-sm text-muted">ابتدا تجهیزات مورد نظر خود را به سبد سفارش اضافه کنید.</p>
          <Link
            href="/shop"
            className="inline-flex h-11 items-center justify-center rounded-full bg-ember px-6 text-sm font-bold text-white"
          >
            مشاهده تجهیزات فروشگاه
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-7">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-black text-ink">تکمیل اطلاعات ارسال و ثبت سفارش</h1>
        <p className="text-sm text-muted">
          ثبت‌کننده: {user.fullName || user.email} (<bdi dir="ltr">{user.email}</bdi>)
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          {error && (
            <p role="alert" className="rounded-xl border border-ember/40 bg-ember/10 p-3 text-sm font-medium text-ember">
              {error}
            </p>
          )}

          {addresses.length > 0 && (
            <div className="rounded-3xl border border-rule bg-surface p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-black text-ink inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-ember" />
                  <span>انتخاب آدرس ارسال</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedAddressId("new")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-ember hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ارسال به آدرس جدید</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`block rounded-2xl border p-4 cursor-pointer transition-colors ${
                      selectedAddressId === addr.id
                        ? "border-pine bg-stage/60"
                        : "border-rule bg-canvas hover:border-ink/40"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="savedAddress"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 size-4 accent-pine"
                      />
                      <div className="space-y-1 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-ink">
                            {addr.label || `${addr.province}، ${addr.city}`}
                          </span>
                          {addr.isDefault && (
                            <span className="rounded-full bg-verified/15 px-2 py-0.5 text-[10px] font-bold text-verified">
                              پیش‌فرض
                            </span>
                          )}
                        </div>
                        <p className="text-ink">
                          {addr.recipientName} · <bdi dir="ltr">{toPersianDigits(addr.phone)}</bdi>
                        </p>
                        <p className="text-muted">
                          {addr.province}، {addr.city} — {addr.address} (کد پستی:{" "}
                          <bdi dir="ltr">{toPersianDigits(addr.postalCode)}</bdi>)
                        </p>
                        {addr.deliveryNote && <p className="text-pine">توضیح: {addr.deliveryNote}</p>}
                      </div>
                    </div>
                  </label>
                ))}

                <label
                  className={`block rounded-2xl border p-4 cursor-pointer transition-colors ${
                    selectedAddressId === "new"
                      ? "border-pine bg-stage/60"
                      : "border-rule bg-canvas hover:border-ink/40"
                  }`}
                >
                  <div className="flex items-center gap-3 text-sm font-bold text-ink">
                    <input
                      type="radio"
                      name="savedAddress"
                      checked={selectedAddressId === "new"}
                      onChange={() => setSelectedAddressId("new")}
                      className="size-4 accent-pine"
                    />
                    <span>وارد کردن آدرس جدید</span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {selectedAddressId === "new" && (
            <div className="rounded-3xl border border-rule bg-surface p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-black text-ink">مشخصات تحویل‌گیرنده و نشانی پستی</h2>
              <AddressFields
                values={newAddress}
                onChange={setNewAddress}
                showLabel={false}
                showDefaultCheckbox={false}
                idPrefix="checkout"
              />
              {addresses.length < 10 && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(e) => setSaveAddress(e.target.checked)}
                    className="size-4 accent-pine"
                  />
                  <span>ذخیره این آدرس در حساب کاربری برای سفارش‌های بعدی</span>
                </label>
              )}
            </div>
          )}
        </div>

        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-rule bg-surface p-5 sm:p-6 space-y-4 sticky top-24">
            <h2 className="text-base font-black text-ink">خلاصهٔ اقلام سفارش</h2>
            <ul className="divide-y divide-rule text-sm">
              {items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 py-3">
                  <div className="size-14 shrink-0 rounded-xl border border-rule bg-white p-1 flex items-center justify-center">
                    <img src={item.image} alt={item.title} className="size-full object-contain" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="font-bold text-ink truncate">{item.title}</p>
                    <p className="text-xs text-muted">
                      {toPersianDigits(item.quantity)} عدد · <bdi dir="ltr">{item.storeName}</bdi>
                    </p>
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-ink shrink-0">
                    {item.sourcePriceAmount > 0 && item.sourcePriceCurrency ? (
                      <bdi dir="ltr">{formatSourcePrice(item.sourcePriceAmount * item.quantity, item.sourcePriceCurrency)}</bdi>
                    ) : (
                      formatToman(item.priceToman * item.quantity)
                    )}
                  </span>
                </li>
              ))}
            </ul>

            {combinedDeliveryRange && (
              <div className="rounded-2xl border border-rule bg-canvas p-3 text-xs space-y-1">
                <p className="flex items-center gap-1.5 font-bold text-pine">
                  <Truck className="w-4 h-4" />
                  <span>
                    بازهٔ تحویل: {toPersianDigits(combinedDeliveryRange.minWeeks)} تا{" "}
                    {toPersianDigits(combinedDeliveryRange.maxWeeks)} هفته کاری
                  </span>
                </p>
                {estimatedDates && <p className="text-muted">تحویل تقریبی: {estimatedDates}</p>}
              </div>
            )}

            <div className="border-t border-rule pt-3 space-y-1">
              {sourceTotals.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted">جمع قیمت سایت مرجع:</span>
                  <span className="text-lg font-black text-ink">
                    <bdi dir="ltr">{formatCurrencyTotals(sourceTotals)}</bdi>
                  </span>
                </div>
              )}
              {subtotalToman > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted">جمع اقلام تومانی:</span>
                  <span className="text-lg font-black text-ink">{formatToman(subtotalToman)}</span>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-stage p-3.5 text-xs text-ink leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-pine shrink-0 mt-0.5" />
              <span>
                پرداخت در این مرحله انجام نمی‌شود. پس از بررسی سفارش و تعیین قیمت نهایی تومانی توسط مدیریت، لینک پرداخت به ایمیل شما ارسال خواهد شد.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-ember hover:bg-ember-hover text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? "در حال ثبت درخواست سفارش…" : "ثبت درخواست سفارش"}
            </button>
          </div>
        </aside>
      </form>
    </section>
  );
}
