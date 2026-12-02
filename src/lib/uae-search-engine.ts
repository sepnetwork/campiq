import type { AiSearchResponse, LiveProduct, SourceCurrency, UaeStoreId } from "@/types/product";
import { ACTIVITY_DEPARTMENTS, ACTIVITY_GATEWAYS, DEPARTMENTS, UAE_STORES, UAE_STORE_MAP } from "@/config/uae-stores";
import { deterministicParse, parsePersianGearQuery } from "@/lib/ai-gear-parser";
import { savedSerperItems } from "@/lib/catalog-cache";
import { mapUaeListings } from "@/lib/catalog-mapping";
import { isCompleteProduct, productsByDepartments, refreshableDepartmentProductIds, restoreArchivedProducts, withSavedProducts } from "@/lib/products";
import { completeProducts } from "@/lib/product-enrichment-queue";
import { storeProduct } from "@/lib/store-product";
import type { PricingProfile } from "@/lib/pricing";
import { pricingProfile } from "@/lib/pricing-profile";
import { isOutdoorGearQuery, matchesTripGear } from "@/lib/gear-scope";

async function fetchStoreListings(query: string, storeFilter: UaeStoreId | "all", profile: PricingProfile, includeArchived = false) {
  const stores = storeFilter === "all" ? UAE_STORES : [UAE_STORE_MAP[storeFilter]];
  const listings = await Promise.all(stores.map(async ({ id, domain }) => {
    const q = `${query} site:${domain}`;
    const items = await savedSerperItems({ endpoint: "search", q, gl: "ae", hl: "en", num: 10, stores: [id] });
    return items === null ? null : mapUaeListings(items, [id]);
  }));
  return {
    products: await withSavedProducts(listings.flatMap((items) => items ?? []), profile, includeArchived),
    unavailable: listings.every((items) => items === null),
  };
}

export interface SearchUaeGearParams {
  query: string;
  storeFilter?: UaeStoreId | "all";
  deliveryFilter?: "all" | "fast-air" | "standard-cargo";
  sort?: "relevance" | "price-asc" | "price-desc" | "fastest";
  limit?: number;
  restoreArchived?: boolean;
  department?: string;
  activity?: string;
  catalog?: boolean;
}

const FALLBACK_FX: Record<SourceCurrency, number> = { AED: 1, USD: 3.6725, EUR: 4.0, GBP: 4.65 };

function comparablePrice(product: LiveProduct, profile: PricingProfile): number {
  if (product.sourcePriceAmount > 0 && product.sourcePriceCurrency) {
    const rate = profile.rates[product.sourcePriceCurrency];
    const effectiveRate = rate > 0 ? rate : FALLBACK_FX[product.sourcePriceCurrency] * (profile.rates.AED || 1);
    return product.sourcePriceAmount * effectiveRate;
  }
  return product.priceToman;
}

function makeOfferSort(profile: PricingProfile) {
  return {
    "price-asc": (a: LiveProduct, b: LiveProduct) => comparablePrice(a, profile) - comparablePrice(b, profile),
    "price-desc": (a: LiveProduct, b: LiveProduct) => comparablePrice(b, profile) - comparablePrice(a, profile),
    fastest: (a: LiveProduct, b: LiveProduct) =>
      (a.maxWeeks ?? Infinity) - (b.maxWeeks ?? Infinity) || comparablePrice(a, profile) - comparablePrice(b, profile),
  };
}

function normalizeCatalogText(value: string) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک")
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[−–]/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, " ");
}

const GENERIC_QUERY_MODIFIERS = new Set([
  "camping", "camp", "hiking", "trekking", "outdoor", "trail", "mountain",
  "portable", "folding", "foldable", "waterproof", "insulated", "inflatable",
  "ultralight", "lightweight", "heavy", "duty", "person", "for", "with", "and", "the",
]);

function specificEnglishTerms(queries: string[]): string[] {
  const words = queries.flatMap((q) => q.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []);
  const specific = words.filter((w) => !GENERIC_QUERY_MODIFIERS.has(w));
  return [...new Set((specific.length ? specific : words).map((w) => w.replace(/s$/, "")))];
}

function matchesSearchableTerms(searchable: string, terms: string[]): boolean {
  return terms.every((term) => searchable.includes(term));
}

async function browseGearCatalog(
  params: SearchUaeGearParams, query: string,
  department: (typeof DEPARTMENTS)[number] | undefined,
  activity: (typeof ACTIVITY_GATEWAYS)[number] | undefined,
): Promise<AiSearchResponse> {
  const departmentIds = department ? [department.id] : activity ? ACTIVITY_DEPARTMENTS[activity.slug] : null;
  const profile = await pricingProfile();
  let saved = await productsByDepartments(departmentIds, profile, null, params.storeFilter, params.deliveryFilter);

  if (saved.length === 0 && !query && departmentIds && (params.deliveryFilter ?? "all") === "all") {
    const staleIds = await refreshableDepartmentProductIds(departmentIds, params.storeFilter ?? "all", 8);
    if (staleIds.length) {
      await completeProducts(staleIds);
      saved = await productsByDepartments(departmentIds, profile, null, params.storeFilter, params.deliveryFilter);
    }
    if (saved.length === 0 && department && (params.storeFilter ?? "all") === "all") {
      const seeded = await Promise.all(
        department.seedQueries.map((seedQuery) => fetchStoreListings(seedQuery, "all", profile, false))
      );
      const candidateIds = [...new Set(
        seeded
          .flatMap((group) => group.products)
          .filter((p) => p.departmentId === department.id && !isCompleteProduct(p))
          .map(({ id }) => id)
      )].slice(0, 8);
      if (candidateIds.length) {
        await completeProducts(candidateIds);
        saved = await productsByDepartments(departmentIds, profile, null, params.storeFilter, params.deliveryFilter);
      }
    }
  }

  const terms = normalizeCatalogText(query).trim().split(/\s+/).filter(Boolean);
  const parsedTerms = /[\u0600-\u06ff]/.test(query)
    ? specificEnglishTerms(deterministicParse(query).englishQueries)
    : [];
  const products = saved.filter((product) => {
    if (!terms.length) return true;
    const category = DEPARTMENTS.find(({ id }) => id === product.departmentId);
    const searchable = normalizeCatalogText([
      product.title, product.titleFa, product.brand, product.storeName, category?.title, product.description, ...product.specsHighlights,
    ].join(" "));
    if (matchesSearchableTerms(searchable, terms)) return true;
    return parsedTerms.length > 0 && parsedTerms.some((term) => searchable.includes(term));
  });
  if (params.sort && params.sort !== "relevance") products.sort(makeOfferSort(profile)[params.sort]);

  const store = params.storeFilter && params.storeFilter !== "all" ? UAE_STORE_MAP[params.storeFilter] : undefined;
  const interpretedIntentFa = activity?.subtitle
    ?? (department ? `تجهیزات موجود در دستهٔ ${department.title}` : undefined)
    ?? (store ? `تجهیزات موجود در فروشگاه ${store.name}` : "همهٔ تجهیزات آمادهٔ مقایسه و سفارش");

  return {
    query,
    interpretedIntentFa,
    advisorTipsFa: [],
    recommendedCategory: department?.title ?? activity?.title ?? store?.name ?? "همهٔ تجهیزات",
    activeStoreIds: UAE_STORES.filter(({ id }) => products.some((product) => product.storeId === id)).map(({ id }) => id),
    products,
    totalCount: products.length,
  };
}

function scoreProductRelevance(
  product: LiveProduct,
  matchedTerms: number,
  requestedTempC: number | null,
  preferredStores: UaeStoreId[]
): number {
  let score = matchedTerms * 30;
  if (product.deliveryTier) score += 15;
  if (preferredStores.some((id) => id === product.storeId)) score += 3;

  const text = `${product.title} ${product.description}`.toLowerCase();
  if (requestedTempC !== null && requestedTempC <= 0) {
    const ratings = [...text.replace(/[−–]/g, "-").matchAll(/(?<![\d.])(-?\d+(?:\.\d+)?)\s*°?\s*([cf])\b/gi)]
      .map(([, value, unit]) => unit === "f" ? (Number(value) - 32) * 5 / 9 : Number(value));
    if (ratings.some((rating) => rating <= requestedTempC)) score += 60;
    else if (ratings.length) score -= Math.min(60, Math.min(...ratings) - requestedTempC);
    else if (text.includes("summer")) score -= 60;
    if (/\b(?:down|winter|expedition|4 season|subzero)\b/.test(text)) score += 10;
  }

  return score;
}

export async function searchUaeGear(params: SearchUaeGearParams): Promise<AiSearchResponse> {
  const department = DEPARTMENTS.find(({ id }) => id === params.department);
  const activity = ACTIVITY_GATEWAYS.find(({ slug }) => slug === params.activity);
  const query = params.query.trim().replace(/\s+/g, " ").slice(0, 200);
  if (params.catalog || department || activity || !query) return browseGearCatalog(params, query, department, activity);

  const cleanQuery = query;
  const [intent, profile] = await Promise.all([parsePersianGearQuery(cleanQuery), pricingProfile()]);

  const gearQueries = intent.englishQueries.filter(isOutdoorGearQuery);
  const primaryQuery = gearQueries[0] ?? "camping tent";
  const comfortTarget = !intent.tripGear && intent.requestedTempC !== null && intent.requestedTempC <= 0 &&
    /\bsleeping bags?\b/i.test(primaryQuery + " " + intent.fallbackQuery) ? intent.requestedTempC : undefined;
  const isSleepingBag = (product: LiveProduct) => /\bsleeping bags?\b/i.test(product.title) &&
    !/\bsleeping bag liners?\b/i.test(product.title);
  const matchesComfort = (product: LiveProduct) => comfortTarget !== undefined && isSleepingBag(product) &&
    product.comfortTemperatureC !== undefined && product.comfortTemperatureC <= comfortTarget;
  const generalFallback = gearQueries[1] ?? (isOutdoorGearQuery(intent.fallbackQuery) ? intent.fallbackQuery : "camping tent");
  const coldFallback = comfortTarget !== undefined && comfortTarget < 0 && primaryQuery.toLowerCase() !== "0 degree sleeping bag"
    ? "0 degree sleeping bag" : "sleeping bag";
  const secondaryQuery = comfortTarget === undefined ? generalFallback : coldFallback;

  const storeFilter = params.storeFilter ?? "all";
  const restoreArchived = params.restoreArchived ?? false;
  const limit = params.limit ?? 20;
  const matchedDepartment = !intent.tripGear
    ? DEPARTMENTS.find((item) => item.query === cleanQuery.toLowerCase() || item.title === cleanQuery)
    : undefined;
  const targetDepartmentId = matchedDepartment?.id ?? (!intent.tripGear ? intent.departmentId : undefined);
  const savedAll = targetDepartmentId
    ? await productsByDepartments([targetDepartmentId], profile, limit * 3, storeFilter, params.deliveryFilter) : [];
  const itemTerms = matchedDepartment ? [] : specificEnglishTerms([primaryQuery, secondaryQuery, intent.fallbackQuery, cleanQuery]);
  const saved = itemTerms.length
    ? savedAll.filter((product) => {
        const text = `${product.title} ${product.titleFa ?? ""}`.toLowerCase();
        return itemTerms.some((term) => text.includes(term));
      })
    : savedAll;
  const searchGroups = intent.tripGear ?? [{ query: primaryQuery, kind: null }];
  const groups = await Promise.all(searchGroups.map(async ({ query, kind }) => {
    const { products, unavailable } = await fetchStoreListings(query, storeFilter, profile, restoreArchived);
    return { products: kind ? products.filter((p) => matchesTripGear(p.title, kind)) : products, unavailable };
  }));
  const combined = groups.flatMap(({ products }) => products);
  let searchUnavailable = groups.every(({ unavailable }) => unavailable);
  const needsFallback = comfortTarget !== undefined
    ? !combined.some((product) => isCompleteProduct(product) && matchesComfort(product))
    : combined.length < 4;
  if (!intent.tripGear && needsFallback && secondaryQuery !== primaryQuery) {
    const fallback = await fetchStoreListings(secondaryQuery, storeFilter, profile, restoreArchived);
    combined.push(...fallback.products);
    searchUnavailable &&= fallback.unavailable;
  }
  combined.push(...saved);
  const deduped = new Map<string, LiveProduct>();
  for (const product of combined) {
    const source = storeProduct(product.sourceUrl);
    if (!source) continue;
    const previous = deduped.get(source.key);
    if (!previous || (isCompleteProduct(product) && (!isCompleteProduct(previous) || product.manualPrice))) {
      deduped.set(source.key, product);
    }
  }
  const listings = Array.from(deduped.values()).filter((p) => {
    if (params.deliveryFilter && params.deliveryFilter !== "all" && p.deliveryTier !== params.deliveryFilter) return false;
    return comfortTarget === undefined || isSleepingBag(p);
  });

  const termGroups = searchGroups.map(({ query }) =>
    [...new Set(query.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [])]
  );
  const matches = (product: LiveProduct) => Math.max(...termGroups.map((terms) =>
      terms.filter((term) => product.title.toLowerCase().includes(term)).length
  ));
  const score = (product: LiveProduct) => scoreProductRelevance(product, matches(product), intent.requestedTempC, intent.preferredStores);
  const ranked = listings.filter((product) => !isCompleteProduct(product)).sort((a, b) => score(b) - score(a));
  const firstFromStore = new Map<LiveProduct["storeId"], string>();
  for (const product of ranked) if (!firstFromStore.has(product.storeId)) firstFromStore.set(product.storeId, product.id);
  const needsCompletion = [...new Set([...firstFromStore.values(), ...ranked.map(({ id }) => id)])].slice(0, limit);
  if (needsCompletion.length) {
    if (restoreArchived) await restoreArchivedProducts(needsCompletion);
    await completeProducts(needsCompletion);
  }
  const checked = needsCompletion.length ? await withSavedProducts(listings, profile) : listings;
  let results = checked.filter(isCompleteProduct);
  const unmatchedComfortTemperatureC = comfortTarget !== undefined && !results.some(matchesComfort) ? comfortTarget : undefined;
  if (comfortTarget !== undefined) {
    results = unmatchedComfortTemperatureC === undefined
      ? results.filter(matchesComfort)
      : results.filter((product) => product.comfortTemperatureC !== undefined);
  }
  if (!intent.tripGear && comfortTarget === undefined && (params.sort === "price-asc" || params.sort === "price-desc") && results.length) {
    const bestMatch = Math.max(...results.map(matches));
    const minimumMatch = bestMatch > 1 ? bestMatch - 1 : bestMatch;
    results = results.filter((product) => matches(product) >= minimumMatch);
  }

  const offerSort = makeOfferSort(profile);
  switch (params.sort) {
    case "price-asc":
    case "price-desc":
    case "fastest":
      results.sort(offerSort[params.sort]);
      break;
    default:
      results.sort((a, b) => (unmatchedComfortTemperatureC !== undefined
        ? (a.comfortTemperatureC ?? Infinity) - (b.comfortTemperatureC ?? Infinity) : 0) ||
        score(b) - score(a) || comparablePrice(a, profile) - comparablePrice(b, profile));
      if (intent.tripGear) {
        const first: LiveProduct[] = [];
        const distinctGear = new Set<string>();
        for (const { kind } of intent.tripGear) {
          const best = results.find((p) => !distinctGear.has(p.id) && matchesTripGear(p.title, kind));
          if (best) {
            first.push(best);
            distinctGear.add(best.id);
          }
        }
        results = [...first, ...results.filter((p) => !distinctGear.has(p.id))];
      }
      break;
  }

  const products = results.slice(0, limit);
  const activeStoreIds = UAE_STORES
    .filter(({ id }) => products.some((p) => p.storeId === id))
    .map(({ id }) => id);

  return {
    query: cleanQuery,
    interpretedIntentFa: intent.advisorSummaryFa,
    advisorTipsFa: intent.checklistFa,
    recommendedCategory: intent.categoryLabel,
    activeStoreIds,
    products,
    totalCount: products.length,
    searchUnavailable: searchUnavailable && !products.length,
    incompleteResults: listings.length > 0 && !products.length,
    unmatchedComfortTemperatureC,
  };
}

export interface HomeShelvesData {
  shelterProducts: LiveProduct[];
  campLivingProducts: LiveProduct[];
  valueProducts: LiveProduct[];
}

export async function getHomeShelves(): Promise<HomeShelvesData> {
  const profile = await pricingProfile();
  const [shelter, campLiving, value] = await Promise.all([
    productsByDepartments(["tents", "sleeping-bags"], profile, 12),
    productsByDepartments(ACTIVITY_DEPARTMENTS.overland, profile, 12),
    productsByDepartments(ACTIVITY_DEPARTMENTS.mountaineering, profile, 16, "decathlon"),
  ]);
  const displayed = new Set<string>();
  const pick = (products: LiveProduct[]) => {
    const remaining = products.filter(({ id }) => !displayed.has(id));
    const firstFromDepartment = new Map<string | undefined, LiveProduct>();
    for (const product of remaining) {
      if (!firstFromDepartment.has(product.departmentId)) firstFromDepartment.set(product.departmentId, product);
    }
    const selected = [...new Set([...firstFromDepartment.values(), ...remaining])].slice(0, 4);
    for (const { id } of selected) displayed.add(id);
    return selected;
  };

  return {
    shelterProducts: pick(shelter),
    campLivingProducts: pick(campLiving),
    valueProducts: pick(value),
  };
}
