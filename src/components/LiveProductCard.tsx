"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye, Plus, Storefront } from "@phosphor-icons/react";
import type { LiveProduct } from "@/types/product";
import { formatSourcePrice, formatTemperatureC, formatToman } from "@/lib/format";
import { useCart } from "@/context/CartContext";
import { useOfferExpired } from "@/components/useOfferExpired";

interface LiveProductCardProps {
  product: LiveProduct;
}

export function LiveProductCard({ product }: LiveProductCardProps) {
  const { addItem } = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const expired = useOfferExpired(product.manualPrice ? undefined : product.offerExpiresAt);
  const href = "/product/" + product.id;
  const title = product.titleFa ?? product.title;
  const hasSource = product.sourcePriceAmount > 0 && Boolean(product.sourcePriceCurrency);
  const canAdd = product.available && (hasSource || product.priceToman > 0) && !expired;

  const isFastAir = product.deliveryTier === "fast-air";

  const handleQuickAdd = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!canAdd || !product.deliveryTier || (!product.manualPrice && (product.offerExpiresAt ?? Infinity) <= Date.now())) return;
    addItem(
      {
        productId: product.id,
        title: product.title,
        image: product.image,
        storeName: product.storeName,
        brand: product.brand,
        sourcePriceAmount: product.sourcePriceAmount,
        sourcePriceCurrency: product.sourcePriceCurrency,
        priceToman: product.priceToman,
        minWeeks: product.minWeeks,
        maxWeeks: product.maxWeeks,
      },
      1
    );
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article className="group min-w-0 flex flex-col overflow-hidden rounded-2xl bg-surface border border-rule hover:border-ember/60 transition-colors">
      <div className="relative aspect-[4/3] bg-white border-b border-rule overflow-hidden p-4 flex items-center justify-center">
        <Link href={href} prefetch={false} aria-label={`مشاهدهٔ ${title}`} className="size-full">
          <img
          src={product.image}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        </Link>

        <div className="absolute top-2.5 start-2.5 flex items-center gap-1.5 rounded-full bg-canvas/95 border border-rule px-2.5 py-1 text-[11px] font-semibold">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isFastAir ? "bg-verified" : "bg-ochre"
            }`}
          />
          <span className="text-ink">{product.deliveryLabel}</span>
        </div>

        <div className="absolute top-2.5 end-2.5 flex items-center gap-1 rounded-full bg-pine text-canvas px-2 py-1 text-[10px] font-semibold">
          <Storefront className="w-3 h-3 text-lime" />
          <bdi dir="ltr">{product.storeName}</bdi>
        </div>

        <Link
          href={href}
          prefetch={false}
          aria-label={`مشاهده جزئیات ${product.title}`}
          className="sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity absolute bottom-2.5 end-2.5 h-10 px-3 rounded-full bg-surface/95 border border-rule text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>جزئیات</span>
        </Link>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
            <span className="font-semibold text-pine truncate">
              <bdi dir="ltr">{product.brand}</bdi>
            </span>
            <span className="truncate">{product.categoryLabel}</span>
          </div>

          <h3
            dir="auto"
            className="text-sm sm:text-[15px] font-bold text-ink group-hover:text-ember transition-colors leading-snug line-clamp-2"
          >
            <Link href={href} prefetch={false}>{title}</Link>
          </h3>

          {product.comfortTemperatureC !== undefined && (
            <p className="text-xs text-muted">دمای راحتی {formatTemperatureC(product.comfortTemperatureC)}</p>
          )}
          {product.specsHighlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {product.specsHighlights.map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] font-medium rounded-full bg-stage px-2 py-0.5 text-ink"
                >
                  <bdi dir="ltr">{tag}</bdi>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-rule flex items-center justify-between gap-2">
          <div>
            {expired ? (
              <p className="text-xs font-semibold text-muted">قیمت در حال به‌روزرسانی است</p>
            ) : hasSource ? (
              <>
                <div className="text-sm sm:text-base font-black text-ink">
                  <bdi dir="ltr">{formatSourcePrice(product.sourcePriceAmount, product.sourcePriceCurrency!)}</bdi>
                </div>
                <p className="text-[11px] text-muted mt-0.5">قیمت سایت مرجع</p>
              </>
            ) : (
              product.priceToman > 0 && (
                <>
                  <div className="text-sm sm:text-base font-black text-ink">
                    {formatToman(product.priceToman)}
                  </div>
                  <p className="text-[11px] text-muted mt-0.5">تحویل در ایران</p>
                </>
              )
            )}
          </div>

          {product.deliveryTier && canAdd ? (
            <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`افزودن ${product.title} به سبد سفارش`}
            className={`h-10 px-3.5 flex items-center gap-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
              justAdded
                ? "bg-verified text-canvas border-verified"
                : "bg-canvas hover:bg-ember hover:text-canvas hover:border-ember text-ink border-rule"
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>اضافه شد</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>افزودن</span>
              </>
            )}
            </button>
          ) : (
            <Link
              href={href}
              prefetch={false}
              aria-label={`مشاهدهٔ ${product.title}`}
              className="h-10 px-3 flex items-center gap-1.5 rounded-full bg-canvas text-xs font-bold border border-rule hover:bg-stage transition-colors shrink-0"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              جزئیات
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
