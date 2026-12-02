"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MagnifyingGlass, X, ArrowLeft, CircleNotch } from "@phosphor-icons/react";
import type { LiveProduct } from "@/types/product";
import { formatSourcePrice, formatTemperatureC, formatToman } from "@/lib/format";
import { ComfortSearchNotice } from "./ComfortSearchNotice";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LiveProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [incompleteResults, setIncompleteResults] = useState(false);
  const [unmatchedComfortTemperatureC, setUnmatchedComfortTemperatureC] = useState<number>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    const request = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setSearchFailed(false);
      try {
        const res = await fetch(
          trimmed
            ? `/api/uae-search?q=${encodeURIComponent(trimmed)}`
            : "/api/uae-search?catalog=1",
          { signal: request.signal },
        );
        if (!res.ok) throw new Error("Gear search failed");
        const data = await res.json();
        if (request.signal.aborted) return;
        const products = Array.isArray(data.products) ? data.products.slice(0, 6) : [];
        setResults(products);
        setIncompleteResults(data.incompleteResults === true);
        setUnmatchedComfortTemperatureC(data.unmatchedComfortTemperatureC);
      } catch {
        if (!request.signal.aborted) setSearchFailed(true);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 px-4"
        role="dialog"
        aria-modal="true"
        aria-label="جستجوی تجهیزات و مقایسهٔ قیمت"
        onClick={onClose}
      >
        <div
          className="w-full max-w-2xl rounded-3xl bg-surface border border-rule shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-rule bg-canvas">
            <MagnifyingGlass className="w-5 h-5 text-muted shrink-0" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="مثلاً: کیسه‌خواب منفی ۲۰ درجه، چادر ۴ نفره، کوله..."
              className="w-full bg-transparent text-sm sm:text-base text-ink placeholder:text-muted/70 focus:outline-none"
            />
            {loading && <CircleNotch className="w-4 h-4 text-ember animate-spin shrink-0" />}
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن جستجو"
              className="p-2 text-muted hover:text-ink transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto divide-y divide-rule">
            {!loading && !searchFailed && unmatchedComfortTemperatureC !== undefined && (
              <ComfortSearchNotice temperature={unmatchedComfortTemperatureC} hasAlternatives={results.length > 0} />
            )}
            {loading ? (
              <div className="p-8 text-center text-sm text-muted">
                در حال جستجو و مقایسهٔ قیمت‌ها…
              </div>
            ) : searchFailed ? (
              <p role="alert" className="p-8 text-sm text-muted">جستجو انجام نشد. دوباره امتحان کن.</p>
            ) : results.length === 0 ? unmatchedComfortTemperatureC === undefined && (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-ink">
                  {incompleteResults ? "قیمت یا تصویر کالاهای پیدا‌شده از فروشنده تأیید نشد." : "موردی برای این جست‌وجو پیدا نشد."}
                </p>
                {!incompleteResults && <p className="text-xs text-muted">
                  عبارت ساده‌تری مثل «چادر»، «کیسه‌خواب» یا «صندلی کمپ» را امتحان کنید.
                </p>}
              </div>
            ) : (
              results.map((product) => (
                <Link
                  key={product.id}
                  href={"/product/" + product.id} onClick={onClose}
                  prefetch={false}
                  className="w-full text-start flex items-center gap-4 p-4 hover:bg-stage/50 transition-colors cursor-pointer"
                >
                  <div className="w-16 h-16 bg-white border border-rule shrink-0 p-1.5 flex items-center justify-center">
                    <img
                      src={product.image}
                      alt={product.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] text-muted">
                      <span className="font-bold text-pine">
                        <bdi dir="ltr">{product.storeName}</bdi>
                      </span>
                      <span>•</span>
                      <span>{product.deliveryLabel}</span>
                    </div>
                    <p dir="auto" className="text-sm font-bold text-ink truncate mt-0.5">
                      {product.title}
                    </p>
                    {product.comfortTemperatureC !== undefined && (
                      <p className="text-xs text-muted mt-0.5">دمای راحتی {formatTemperatureC(product.comfortTemperatureC)}</p>
                    )}
                    <p className="text-xs font-bold text-ember mt-0.5">
                      {product.sourcePriceAmount > 0 && product.sourcePriceCurrency ? (
                        <bdi dir="ltr">{formatSourcePrice(product.sourcePriceAmount, product.sourcePriceCurrency)}</bdi>
                      ) : (
                        formatToman(product.priceToman)
                      )}
                    </p>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-muted shrink-0" />
                </Link>
              ))
            )}
          </div>

          <div className="px-4 sm:px-5 py-3 bg-canvas border-t border-rule flex items-center justify-between text-xs text-muted">
            <span>قیمت اصلی فروشگاه مرجع</span>
            <Link
              href={query.trim() ? `/shop?q=${encodeURIComponent(query.trim())}#shop-results` : "/shop#shop-results"}
              onClick={onClose}
              className="text-ember font-bold hover:underline"
            >
              نمایش همه نتایج در فروشگاه
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
