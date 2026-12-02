"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { X, Plus, Minus, Trash, Truck, ArrowLeft, Storefront } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { formatCurrencyTotals, formatSourcePrice, formatToman, getEstimatedJalaliRange, toPersianDigits } from "@/lib/format";

export function CartDrawer() {
  const { user } = useAuth();
  const {
    items,
    isOpen,
    closeCart,
    updateQuantity,
    removeItem,
    totalItems,
    subtotalToman,
    sourceTotals,
    combinedDeliveryRange,
  } = useCart();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  const estimatedDates = combinedDeliveryRange
    ? getEstimatedJalaliRange(combinedDeliveryRange.minWeeks, combinedDeliveryRange.maxWeeks)
    : "";

  const checkoutHref = user ? "/checkout" : "/auth?next=/checkout";

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="سبد سفارش"
      onClick={closeCart}
    >
      <aside
        className="w-full max-w-md bg-canvas h-full border-s border-rule sm:rounded-e-3xl overflow-hidden flex flex-col justify-between shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-rule bg-surface flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold text-ink">سبد سفارش</h2>
            <span className="text-xs bg-stage border border-rule px-2 py-0.5 text-muted">
              {toPersianDigits(totalItems)} کالا
            </span>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="بستن سبد سفارش"
            className="p-2 text-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <p className="text-base font-bold text-ink">سبد سفارش شما خالی است.</p>
              <p className="text-sm text-muted">
                می‌توانید از دستیار هوشمند یا کاتالوگ تجهیزات، کالای مورد نظر خود را انتخاب کنید.
              </p>
              <Link
                href="/shop"
                onClick={closeCart}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-ember hover:bg-ember-hover text-canvas text-sm font-semibold transition-colors"
              >
                <span>مشاهده تجهیزات</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.productId}
                  className="flex gap-3.5 p-3.5 rounded-2xl bg-surface border border-rule"
                >
                  <div className="w-20 h-20 rounded-xl bg-white border border-rule shrink-0 p-1.5 flex items-center justify-center">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-pine mb-0.5">
                        <Storefront className="w-3 h-3 text-ember" />
                        <bdi dir="ltr">{item.storeName}</bdi>
                      </div>
                      <p dir="auto" className="text-sm font-bold text-ink truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-muted mt-0.5">
                        تحویل {toPersianDigits(item.minWeeks)} تا {toPersianDigits(item.maxWeeks)} هفته
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-lg border border-rule bg-canvas overflow-hidden">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                          aria-label="افزایش تعداد"
                          className="w-8 h-8 flex items-center justify-center text-ink hover:bg-stage cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold">
                          {toPersianDigits(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                          aria-label="کاهش تعداد"
                          className="w-8 h-8 flex items-center justify-center text-ink hover:bg-stage cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-ink">
                          {item.sourcePriceAmount > 0 && item.sourcePriceCurrency ? (
                            <bdi dir="ltr">{formatSourcePrice(item.sourcePriceAmount * item.quantity, item.sourcePriceCurrency)}</bdi>
                          ) : (
                            formatToman(item.priceToman * item.quantity)
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          aria-label="حذف کالا"
                          className="p-1.5 text-muted hover:text-ember cursor-pointer"
                        >
                          <Trash className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-rule bg-surface space-y-4">
            {combinedDeliveryRange && (
              <div className="p-3 rounded-xl bg-canvas border border-rule text-xs space-y-1">
                <div className="flex items-center gap-2 font-semibold text-pine">
                  <Truck className="w-4 h-4" />
                  <span>
                    بازهٔ تحویل: {toPersianDigits(combinedDeliveryRange.minWeeks)} تا{" "}
                    {toPersianDigits(combinedDeliveryRange.maxWeeks)} هفته کاری
                  </span>
                </div>
                {estimatedDates && <p className="text-muted">تحویل تقریبی: {estimatedDates}</p>}
              </div>
            )}

            <div className="space-y-1">
              {sourceTotals.length > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted">جمع قیمت سایت مرجع:</span>
                  <span className="text-base font-black text-ink">
                    <bdi dir="ltr">{formatCurrencyTotals(sourceTotals)}</bdi>
                  </span>
                </div>
              )}
              {subtotalToman > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted">جمع اقلام تومانی:</span>
                  <span className="text-base font-black text-ink">{formatToman(subtotalToman)}</span>
                </div>
              )}
            </div>

            <Link
              href={checkoutHref}
              onClick={closeCart}
              className="w-full h-12 rounded-xl bg-ember hover:bg-ember-hover text-canvas text-sm font-bold inline-flex items-center justify-center transition-colors"
            >
              {user ? "ادامه و انتخاب آدرس ارسال" : "ورود / ثبت‌نام و تکمیل سفارش"}
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
