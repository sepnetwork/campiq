"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Sparkle,
  MagnifyingGlass,
  CheckCircle,
  Truck,
  ShieldCheck,
  Storefront,
  LinkSimple,
  ArrowDown,
  X,
} from "@phosphor-icons/react";
import type { AiSearchResponse } from "@/types/product";
import { UAE_STORES } from "@/config/uae-stores";
import { toPersianDigits } from "@/lib/format";
import { LiveProductCard } from "@/components/LiveProductCard";
import { ComfortSearchNotice } from "@/components/ComfortSearchNotice";

const QUICK_PROMPTS = [
  "کیسه‌خواب برای دمای منفی ۲۰ می‌خوام",
  "چادر ۴ نفره ضدباد کوهستان",
  "کوله‌پشتی ۶۰ لیتری پیمایش",
  "سرشعله و ظروف کمپ",
  "صندلی کمپ تاشو سبک",
  "یخچال و کول‌باکس آفرود",
  "چراغ و فانوس شارژی کمپ",
];

export function AiGearFinderHero() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [response, setResponse] = useState<AiSearchResponse | null>(null);
  const [sortBy, setSortBy] = useState<"relevance" | "price-asc" | "price-desc" | "fastest">(
    "relevance"
  );
  const resultsRef = useRef<HTMLElement>(null);
  const scrollToResults = useRef(false);

  useEffect(() => {
    const results = resultsRef.current;
    if (!scrollToResults.current || !results) return;
    scrollToResults.current = false;
    results.focus({ preventScroll: true });
    results.scrollIntoView({ block: "start" });
  }, [loading, response, errorMsg]);

  const runSearch = async (
    targetQuery: string,
    sort: "relevance" | "price-asc" | "price-desc" | "fastest" = sortBy,
    submitted = false,
  ) => {
    const clean = targetQuery.trim();
    if (!clean) return;

    setLoading(true);
    setErrorMsg("");
    try {
      const url = `/api/uae-search?q=${encodeURIComponent(clean)}&sort=${encodeURIComponent(sort)}`;
      const res = submitted ? await fetch("/api/uae-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean, sort }),
      }) : await fetch(url);
      if (!res.ok) {
        throw new Error("Search failed");
      }
      const data: AiSearchResponse = await res.json();
      setResponse(data);
    } catch {
      setResponse(null);
      setErrorMsg("در حال حاضر برقراری ارتباط با شبکه جستجو با اختلال همراه است. لطفاً دوباره امتحان کنید.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || loading) return;
    scrollToResults.current = true;
    runSearch(query, sortBy, true);
  };

  const handleChipClick = (promptText: string) => {
    setQuery(promptText);
    scrollToResults.current = true;
    runSearch(promptText, sortBy, true);
  };

  const handleSortChange = (nextSort: "relevance" | "price-asc" | "price-desc" | "fastest") => {
    setSortBy(nextSort);
    if (response?.query) {
      runSearch(response.query, nextSort);
    }
  };

  return (
    <>
      <section id="ai-finder" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <div className="relative isolate overflow-hidden rounded-3xl bg-pine text-white">
          <picture className="absolute inset-0 -z-20">
            <source media="(max-width: 639px)" srcSet="/images/expedition-mobile.webp" />
            <img
              src="/images/expedition.webp"
              alt=""
              fetchPriority="high"
              className="size-full object-cover object-[30%_center] sm:object-center"
            />
          </picture>
          <div className="hero-shade absolute inset-0 -z-10" />

          <div className="px-5 pt-22 pb-7 sm:px-10 sm:pt-20 sm:pb-12 lg:px-14 lg:py-20">
            <div className="max-w-2xl space-y-5 reveal-editorial">
              <p className="inline-flex items-center gap-2 text-sm font-bold text-lime">
                <Storefront aria-hidden="true" weight="fill" className="size-4" />
                سفارش مستقیم از فروشگاه‌های معتبر امارات
              </p>
              <h1 className="text-[clamp(2rem,4.5vw,4rem)] font-black leading-[1.25]">
                سفارش از آمازون و
                <span className="block text-lime">فروشگاه‌های معتبر امارات.</span>
              </h1>
              <p className="max-w-lg text-sm sm:text-base text-white/90 leading-relaxed">
                تجهیزات مورد نیازت را از آمازون امارات، دکتلون، <bdi dir="ltr">Adventure HQ</bdi>، نون، <bdi dir="ltr">ACE</bdi> و دیگر فروشگاه‌های معتبر امارات انتخاب کن و در ایران تحویل بگیر. همین‌جا جستجو کن یا لینک هر کالای دیگری را بفرست تا قیمت نهایی و زمان تحویل را اعلام کنیم.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:gap-1.5 sm:rounded-2xl sm:bg-surface sm:p-1.5 max-w-xl">
              <div className="relative flex-1">
                <MagnifyingGlass aria-hidden="true" className="size-5 text-muted absolute top-1/2 -translate-y-1/2 start-4 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="مثلاً چادر دونفرهٔ سبک…"
                  aria-label="جستجو در محصولات فروشگاه‌های امارات"
                  className="w-full h-12 ps-12 pe-3 rounded-xl bg-surface text-base text-ink placeholder:text-muted"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="h-12 px-5 rounded-xl bg-lime hover:bg-stage disabled:opacity-65 text-ink text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <Sparkle className="w-4 h-4" />
                <span>{loading ? "در حال جستجو…" : "پیدا کن"}</span>
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-3 max-w-xl">
              <a
                href="#custom-product-request"
                className="inline-flex items-center gap-2 rounded-full bg-white/12 hover:bg-lime hover:text-ink border border-white/30 px-4 py-2 text-xs sm:text-sm font-bold text-white transition-colors"
              >
                <LinkSimple aria-hidden="true" className="size-4 shrink-0" />
                <span>لینک کالای دیگری دارید؟ ثبت درخواست قیمت و زمان تحویل</span>
                <ArrowDown aria-hidden="true" className="size-3.5 shrink-0" />
              </a>
            </div>

            <div className="mt-4 flex max-w-xl gap-2 overflow-x-auto sm:flex-wrap p-1 -m-1 pb-2" aria-label="جستجوهای پیشنهادی">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={loading}
                  onClick={() => handleChipClick(item)}
                  className="shrink-0 rounded-full bg-ink/50 border border-white/40 px-3 py-2 text-xs font-medium hover:bg-lime hover:text-ink focus-visible:outline-lime transition-colors cursor-pointer"
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="mt-5 pt-4 border-t border-white/15 max-w-2xl space-y-2.5">
              <p className="text-xs font-semibold text-white/75">خرید مستقیم از:</p>
              <div className="flex flex-wrap gap-2">
                {UAE_STORES.map((store) => (
                  <Link
                    key={store.id}
                    href={`/shop?store=${store.id}`}
                    className="rounded-full bg-white/10 hover:bg-lime hover:text-ink border border-white/20 px-3 py-1 text-xs font-medium text-white/95 transition-colors"
                  >
                    <bdi dir="ltr">{store.name}</bdi>
                  </Link>
                ))}
              </div>
            </div>

          </div>
        </div>

        <div className="mt-3 flex flex-wrap justify-around gap-x-5 gap-y-3 rounded-2xl bg-stage px-4 py-4 text-xs sm:text-sm font-semibold text-pine">
          <span className="inline-flex items-center gap-2"><Storefront aria-hidden="true" className="size-5 text-ember-hover" /> سفارش از ۹ فروشگاه معتبر امارات</span>
          <span className="inline-flex items-center gap-2"><ShieldCheck aria-hidden="true" className="size-5 text-ember-hover" /> قیمت شفاف فروشگاه مرجع</span>
          <span className="inline-flex items-center gap-2"><Truck aria-hidden="true" className="size-5 text-ember-hover" /> ارسال از امارات و تحویل در ایران</span>
        </div>
          {(loading || errorMsg || response) && (
            <section id="gear-results" ref={resultsRef} tabIndex={-1} aria-labelledby="gear-results-title" className="mt-5 scroll-mt-24 rounded-3xl bg-stage text-ink p-4 sm:p-7 space-y-6">
              <h2 id="gear-results-title" className="text-xl sm:text-2xl font-black">نتایج جستجو</h2>
              {loading && (
                <div className="space-y-4">
                  <div role="status" className="flex items-center gap-2 text-sm font-bold text-pine">
                    <Sparkle className="w-4 h-4 text-ember animate-pulse" />
                    <span>در حال پیدا کردن تجهیزات و مقایسهٔ قیمت فروشگاه‌ها…</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-72 bg-surface border border-rule animate-pulse" />
                    ))}
                  </div>
                </div>
              )}

              {!loading && errorMsg && (
                <div role="alert" className="p-4 bg-ember/10 border border-ember/40 text-sm text-ember font-medium">
                  {errorMsg}
                </div>
              )}

              {!loading && response && (
                <>
                  <div className="bg-surface border border-rule p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 bg-pine text-canvas px-2.5 py-1 text-xs font-bold">
                          <Sparkle className="w-3.5 h-3.5 text-ember" />
                          <span>پیشنهاد تخصصی کمپیک</span>
                        </span>
                        <span className="text-xs font-semibold text-muted">
                          رده: {response.recommendedCategory}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setResponse(null)}
                        aria-label="بستن نتایج جستجوی هوشمند"
                        className="text-xs text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>بستن نتایج</span>
                      </button>
                    </div>

                    <p className="text-sm font-bold text-ink leading-relaxed">
                      {response.interpretedIntentFa}
                    </p>

                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                      {response.advisorTipsFa.map((tip) => (
                        <li
                          key={tip}
                          className="flex items-start gap-2 text-xs text-muted leading-relaxed"
                        >
                          <CheckCircle className="w-4 h-4 text-verified shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-rule">
                    <p role="status" className="text-sm text-muted">
                      {toPersianDigits(response.totalCount)} نتیجه · قیمت اصلی فروشگاه مرجع
                    </p>

                    <div className="flex items-center gap-2">
                      <label htmlFor="ai-sort" className="text-xs text-muted">
                        ترتیب نمایش:
                      </label>
                      <select
                        id="ai-sort"
                        value={sortBy}
                        onChange={(e) =>
                          handleSortChange(
                            e.target.value as "relevance" | "price-asc" | "price-desc" | "fastest"
                          )
                        }
                        className="h-9 px-3 rounded-xl bg-surface border border-rule text-xs font-medium text-ink"
                      >
                        <option value="relevance">پیشنهادی · اولویت امارات</option>
                        <option value="price-asc">ارزان‌ترین کالا</option>
                        <option value="price-desc">گران‌ترین کالا</option>
                        <option value="fastest">سریع‌ترین تحویل</option>
                      </select>
                    </div>
                  </div>

                  {response.unmatchedComfortTemperatureC !== undefined && (
                    <ComfortSearchNotice temperature={response.unmatchedComfortTemperatureC} hasAlternatives={response.products.length > 0} />
                  )}
                  {response.products.length === 0 ? response.unmatchedComfortTemperatureC === undefined && (
                    <div className="p-8 bg-surface border border-rule text-center space-y-2">
                      <p className="text-sm font-bold text-ink">
                        {response.incompleteResults ? "قیمت یا تصویر کالاهای پیدا‌شده از فروشنده تأیید نشد." : "برای این عبارت کالایی پیدا نشد."}
                      </p>
                      {!response.incompleteResults && <p className="text-xs text-muted">نام مدل یا عبارت عمومی‌تری را امتحان کن.</p>}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                      {response.products.map((product) => (
                        <LiveProductCard
                          key={product.id}
                          product={product}

                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
      </section>
    </>
  );
}
