"use client";

import React, { useEffect, useRef, useState } from "react";
import { Funnel, MagnifyingGlass, Sparkle, X } from "@phosphor-icons/react";
import type { AiSearchResponse, UaeStoreId } from "@/types/product";
import { ACTIVITY_GATEWAYS, DEPARTMENTS, UAE_STORE_MAP } from "@/config/uae-stores";
import { toPersianDigits } from "@/lib/format";
import { LiveProductCard } from "@/components/LiveProductCard";
import { ComfortSearchNotice } from "@/components/ComfortSearchNotice";

interface LiveShopClientProps {
  initialResponse: AiSearchResponse;
  initialDelivery: "all" | "fast-air" | "standard-cargo";
  initialActivity?: string;
  initialDepartment?: string;
  initialStore: UaeStoreId | "all";
}

type CatalogScope = { department?: string; activity?: string };

export function LiveShopClient({
  initialResponse,
  initialDelivery,
  initialActivity,
  initialDepartment,
  initialStore,
}: LiveShopClientProps) {
  const [data, setData] = useState<AiSearchResponse>(initialResponse);
  const [query, setQuery] = useState(initialResponse.query);
  const [scope, setScope] = useState<CatalogScope>({ activity: initialActivity, department: initialDepartment });
  const [selectedStore, setSelectedStore] = useState<UaeStoreId | "all">(initialStore);
  const [selectedDelivery, setSelectedDelivery] = useState<"all" | "fast-air" | "standard-cargo">(
    initialDelivery
  );
  const [sortBy, setSortBy] = useState<"relevance" | "price-asc" | "price-desc" | "fastest">(
    "relevance"
  );
  const [loading, setLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const searchUnavailable = searchFailed || data.searchUnavailable;
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);
  const scrollToResults = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const results = resultsRef.current;
    if (!scrollToResults.current || !results) return;
    scrollToResults.current = false;
    results.focus({ preventScroll: true });
    results.scrollIntoView({ block: "start" });
  }, [loading, data, searchFailed, mobileFiltersOpen]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  const runLiveSearch = async (params: {
    q: string;
    delivery: "all" | "fast-air" | "standard-cargo";
    sort: "relevance" | "price-asc" | "price-desc" | "fastest";
    store?: UaeStoreId | "all";
    submitted?: boolean;
  }, searchScope = scope) => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setSearchFailed(false);
    const cleanQ = params.q.trim();
    const storeValue = params.store ?? selectedStore;
    const isCatalog = !cleanQ && !searchScope.department && !searchScope.activity;

    const browserUrl = new URLSearchParams();
    if (cleanQ) browserUrl.set("q", cleanQ);
    if (searchScope.department) browserUrl.set("department", searchScope.department);
    if (searchScope.activity) browserUrl.set("activity", searchScope.activity);
    if (storeValue !== "all") browserUrl.set("store", storeValue);
    if (params.delivery !== "all") browserUrl.set("delivery", params.delivery);
    const nextHref = browserUrl.toString() ? `/shop?${browserUrl}` : "/shop";
    if (typeof window !== "undefined" && window.location.pathname === "/shop") {
      window.history.replaceState(null, "", nextHref);
    }

    try {
      const filters = {
        ...searchScope,
        store: storeValue,
        delivery: params.delivery,
        sort: params.sort,
        ...(isCatalog ? { catalog: true } : {}),
      };
      const apiParams = new URLSearchParams();
      if (cleanQ) apiParams.set("q", cleanQ);
      if (searchScope.department) apiParams.set("department", searchScope.department);
      if (searchScope.activity) apiParams.set("activity", searchScope.activity);
      if (storeValue !== "all") apiParams.set("store", storeValue);
      if (params.delivery !== "all") apiParams.set("delivery", params.delivery);
      if (params.sort !== "relevance") apiParams.set("sort", params.sort);
      if (isCatalog) apiParams.set("catalog", "1");

      const res = params.submitted && cleanQ.length > 0 ? await fetch("/api/uae-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: cleanQ, ...filters }),
        signal: controller.signal,
      }) : await fetch(`/api/uae-search?${apiParams}`, { signal: controller.signal });
      if (!res.ok) throw new Error("Gear search failed");
      const json: AiSearchResponse = await res.json();
      if (!controller.signal.aborted) setData(json);
    } catch {
      if (!controller.signal.aborted) setSearchFailed(true);
    } finally {
      if (activeRequest.current === controller) setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    scrollToResults.current = true;
    setMobileFiltersOpen(false);
    const cleanQ = query.trim();
    const searchScope = cleanQ === data.query ? scope : {};
    setScope(searchScope);
    runLiveSearch({ q: cleanQ, delivery: selectedDelivery, sort: sortBy, submitted: Boolean(cleanQ) }, searchScope);
  };

  const handleDeliverySelect = (delivery: "all" | "fast-air" | "standard-cargo") => {
    setSelectedDelivery(delivery);
    runLiveSearch({ q: query, delivery, sort: sortBy });
  };

  const handleSortSelect = (sort: "relevance" | "price-asc" | "price-desc" | "fastest") => {
    setSortBy(sort);
    runLiveSearch({ q: query, delivery: selectedDelivery, sort });
  };

  const handleScopeSelect = (nextScope: CatalogScope) => {
    const toggledOff =
      (nextScope.activity && scope.activity === nextScope.activity) ||
      (nextScope.department && scope.department === nextScope.department);
    const resolvedScope = toggledOff ? {} : nextScope;
    setQuery("");
    setScope(resolvedScope);
    scrollToResults.current = true;
    setMobileFiltersOpen(false);
    runLiveSearch({ q: "", delivery: selectedDelivery, sort: sortBy }, resolvedScope);
  };

  const resetAllFilters = () => {
    setSelectedDelivery("all");
    setSelectedStore("all");
    setSortBy("relevance");
    setQuery("");
    setScope({});
    scrollToResults.current = true;
    setMobileFiltersOpen(false);
    runLiveSearch({
      q: "",
      delivery: "all",
      sort: "relevance",
      store: "all",
    }, {});
  };

  const filterSidebar = (
    <div className="space-y-7">
      <form onSubmit={handleSearchSubmit} className="space-y-2.5">
        <label htmlFor="live-shop-search" className="block text-xs font-bold text-ink">
          جستجوی تجهیزات
        </label>
        <div className="flex gap-1.5">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlass className="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              id="live-shop-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="چادر، کیسه‌خواب منفی ۲۰…"
              className="w-full h-11 ps-9 pe-2 rounded-xl bg-canvas border border-rule text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-3 rounded-xl bg-ember hover:bg-ember-hover text-white text-xs font-bold cursor-pointer"
          >
            جستجو
          </button>
        </div>
      </form>

      <div className="space-y-2.5 pt-4 border-t border-rule">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-ink">سبک سفر</h3>
          {(scope.activity || scope.department || selectedStore !== "all" || selectedDelivery !== "all" || query.trim()) && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-[11px] font-semibold text-ember hover:underline cursor-pointer"
            >
              همهٔ تجهیزات
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ACTIVITY_GATEWAYS.map((act) => (
            <button
              key={act.slug}
              type="button"
              onClick={() => handleScopeSelect({ activity: act.slug })}
              className={`px-2.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                scope.activity === act.slug
                  ? "bg-pine text-canvas border-pine"
                  : "bg-canvas text-ink border-rule hover:border-ink"
              }`}
            >
              {act.title}
            </button>
          ))}
        </div>
      </div>

      {selectedStore !== "all" && (
        <div className="space-y-2 pt-4 border-t border-rule">
          <h3 className="text-xs font-bold text-ink">فروشگاه انتخاب‌شده</h3>
          <button
            type="button"
            onClick={() => {
              setSelectedStore("all");
              runLiveSearch({ q: query, delivery: selectedDelivery, sort: sortBy, store: "all" });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-pine text-canvas border border-pine cursor-pointer"
          >
            <bdi dir="ltr">{UAE_STORE_MAP[selectedStore]?.name ?? selectedStore}</bdi>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="space-y-2.5 pt-4 border-t border-rule">
        <h3 className="text-xs font-bold text-ink">زمان تحویل در ایران</h3>
        <div className="space-y-1.5">
          {[
            { value: "all" as const, label: "همهٔ نتایج" },
            { value: "fast-air" as const, label: "ارسال هوایی (۲ تا ۳ هفته)" },
            { value: "standard-cargo" as const, label: "کارگو تخصصی (۳ تا ۴ هفته)" },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleDeliverySelect(opt.value)}
              className={`w-full text-start px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                selectedDelivery === opt.value
                  ? "bg-pine text-canvas border-pine"
                  : "bg-canvas text-ink border-rule hover:border-ink"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5 pt-4 border-t border-rule">
        <h3 className="text-xs font-bold text-ink">بخش‌های پرتقاضا</h3>
        <div className="flex flex-wrap gap-1.5">
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept.id}
              type="button"
              onClick={() => handleScopeSelect({ department: dept.id })}
              className={`px-2.5 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                scope.department === dept.id
                  ? "bg-pine text-canvas border-pine font-medium"
                  : "bg-canvas text-ink border-rule hover:border-ink"
              }`}
            >
              {dept.title}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
        <div className="overflow-hidden rounded-3xl bg-stage">
          <div className="relative isolate overflow-hidden bg-pine px-5 py-8 sm:px-9 sm:py-11 text-white">
            <img src="/images/expedition.webp" alt="" className="absolute inset-0 -z-20 size-full object-cover object-[center_66%]" />
            <div className="hero-shade absolute inset-0 -z-10" />
            <h1 className="text-3xl sm:text-5xl font-black">
              فروشگاه تجهیزات سفر
            </h1>
            <p className="mt-2 text-sm sm:text-base text-white/90">مقایسهٔ قیمت تجهیزات از فروشگاه‌های امارات و دیگر بازارها</p>
          </div>
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden h-11 px-3 sm:px-4 inline-flex items-center gap-2 rounded-full border border-rule bg-surface text-xs font-bold text-ink cursor-pointer"
            >
              <Funnel className="w-4 h-4" />
              <span>جستجو و فیلترها</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="shop-sort" className="text-xs text-muted">
                مرتب‌سازی:
              </label>
              <select
                id="shop-sort"
                value={sortBy}
                onChange={(e) =>
                  handleSortSelect(
                    e.target.value as "relevance" | "price-asc" | "price-desc" | "fastest"
                  )
                }
                className="h-11 px-3 rounded-xl bg-surface border border-rule text-xs font-medium text-ink"
              >
                <option value="relevance">پیشنهادی · اولویت امارات</option>
                <option value="fastest">سریع‌ترین تحویل</option>
                <option value="price-asc">ارزان‌ترین کالا</option>
                <option value="price-desc">گران‌ترین کالا</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-5">
          <aside className="hidden lg:block lg:col-span-3">
            <div className="sticky top-24 rounded-2xl bg-surface border border-rule p-4">{filterSidebar}</div>
          </aside>

          <section id="shop-results" ref={resultsRef} tabIndex={-1} aria-labelledby="shop-results-title" className="min-w-0 scroll-mt-24 lg:col-span-9 space-y-5">
            <h2 id="shop-results-title" className="text-xl font-black">نتایج جستجو</h2>
            <div className="rounded-2xl bg-surface border border-rule p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-pine">
                  <Sparkle className="w-4 h-4 text-ember" />
                  <span>{data.recommendedCategory}</span>
                </span>
                <span role="status" className="text-muted">
                  {loading
                    ? "در حال به‌روزرسانی…"
                    : searchUnavailable ? "خطا در جستجو" : `${toPersianDigits(data.totalCount)} نتیجه`}
                </span>
              </div>
              {!loading && !searchUnavailable && (
                <>
                  {data.interpretedIntentFa && (
                    <p className="text-xs sm:text-sm text-ink leading-relaxed">{data.interpretedIntentFa}</p>
                  )}
                  <p className="text-xs text-muted">قیمت‌ها مطابق قیمت اصلی فروشگاه مرجع است</p>
                </>
              )}
            </div>

            {!loading && !searchUnavailable && data.unmatchedComfortTemperatureC !== undefined && (
              <ComfortSearchNotice temperature={data.unmatchedComfortTemperatureC} hasAlternatives={data.products.length > 0} />
            )}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-72 rounded-2xl bg-surface border border-rule animate-pulse" />
                ))}
              </div>
            ) : searchUnavailable ? (
              <p role="alert" className="p-6 rounded-2xl bg-surface border border-rule text-sm">
                جستجو انجام نشد. دوباره امتحان کن.
              </p>
            ) : data.products.length === 0 ? data.unmatchedComfortTemperatureC === undefined && (
              <div className="p-6 sm:p-12 rounded-2xl bg-surface border border-rule text-center space-y-4">
                <p className="text-base font-bold text-ink">
                  {data.incompleteResults ? "قیمت یا تصویر کالاهای پیدا‌شده از فروشنده تأیید نشد." : "برای این جست‌وجو کالایی پیدا نشد."}
                </p>
                <p className="text-sm text-muted">
                  نام مدل یا عبارت عمومی‌تری را امتحان کن، یا فیلترها را بردار.
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-11 px-6 rounded-full bg-pine text-canvas text-xs font-bold cursor-pointer"
                >
                  بازنشانی فیلترها
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {data.products.map((product) => (
                  <LiveProductCard
                    key={product.id}
                    product={product}

                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/55 flex justify-start lg:hidden"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="w-full max-w-xs bg-surface h-full p-5 overflow-y-auto border-e border-rule"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-rule">
              <h2 className="text-sm font-bold text-ink">جستجو و فیلترها</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="بستن فیلترها"
                className="p-1.5 text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterSidebar}
          </div>
        </div>
      )}
    </>
  );
}
