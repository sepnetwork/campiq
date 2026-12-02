import type { CheerioAPI } from "cheerio";
import type { UaeStoreId } from "@/types/product";
import type { ProductContent } from "@/types/product-content";
import { readOfferTiming } from "./offer-timing";
import { parseListedPrice, type OfferCurrency } from "./pricing";
import { storeProduct } from "./store-product";

type StoreProduct = NonNullable<ReturnType<typeof storeProduct>>;

const SUPPORTED_CURRENCIES: Record<string, OfferCurrency> = {
  AED: "AED",
  USD: "USD",
  EUR: "EUR",
  GBP: "GBP",
};

function normalizeCurrency(raw: unknown): OfferCurrency | null {
  if (typeof raw !== "string") return null;
  return SUPPORTED_CURRENCIES[raw.trim().toUpperCase()] ?? null;
}

function detectCurrencyFromText(raw: string): OfferCurrency | null {
  if (/(\uE001|\bAED\b|\bDhs?\.?|د\.\s*إ\.?)/i.test(raw)) return "AED";
  if (/(US\s*\$|\bUSD\b|(?<![A-Z])\$)/i.test(raw)) return "USD";
  if (/(€|\bEUR\b)/i.test(raw)) return "EUR";
  if (/(£|\bGBP\b)/i.test(raw)) return "GBP";
  return null;
}

const currentPrice: Partial<Record<UaeStoreId, string>> = {
  adventurehq: ".product__price .price__current, .product-pricing .price__current",
  decathlon: ".product-info price-list sale-price, .product-info .price-list .price",
  amazon: "#corePrice_feature_div .priceToPay .a-offscreen, #corePriceDisplay_desktop_feature_div .priceToPay .a-offscreen, #apex_desktop .apex-pricetopay-value .a-offscreen",
  sssports: ".product-detail .prices .sales .value",
  sharafdg: ".product-summary .price ins .woocommerce-Price-amount, .product-summary .price > .woocommerce-Price-amount",
};

const unavailable = /out[\s_-]*of[\s_-]*stock|sold[\s_-]*out|discontinued|preorder|backorder|currently unavailable/i;
const stockSelectors: Partial<Record<UaeStoreId, string>> = {
  amazon: "#availability, #outOfStock",
  sssports: ".product-detail .availability, .product-detail .product-availability",
  sharafdg: ".product-summary .stock",
};

function offerAmount(raw: unknown, currency: OfferCurrency, explicit: boolean) {
  if (typeof raw !== "string" && typeof raw !== "number") return 0;
  let value = String(raw).trim()
    .replace(/\uE001/g, "AED ")
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
  if (currency !== "EUR") {
    value = value.replace(/\u066B/g, ".").replace(/\u066C/g, ",");
  } else {
    value = value.replace(/\u066B/g, ",").replace(/\u066C/g, ".");
  }
  value = value
    .replace(/([\d.,]+)\s*(AED|Dhs?\.?|د\.\s*إ\.?|USD|US\s*\$|\$|EUR|€|GBP|£)$/i, "$2 $1")
    .replace(/^(AED|USD|EUR|GBP)(?=\d)/i, "$1 ");
  return parseListedPrice(value, currency, explicit);
}

function matchesOfferUrl(value: unknown, page: StoreProduct) {
  if (typeof value !== "string" || !value) return !page.variant;
  try {
    const linked = storeProduct(new URL(value, page.url).href);
    if (!linked) return false;
    return page.variant ? linked.key === page.key : linked.productKey === page.productKey;
  } catch {
    return false;
  }
}

export function storePagePrice(
  $: CheerioAPI,
  page: StoreProduct,
  products: Record<string, unknown>[],
  observedAt: number,
): ProductContent["sourcePrice"] {
  const stockSelector = stockSelectors[page.store.id];
  if (stockSelector && unavailable.test($(stockSelector).text())) return;
  if (page.store.directConnector === "shopify" && unavailable.test(
    $("form[action*='/cart/add'] button[name='add'][disabled], .product-form--atc-button[disabled]").text(),
  )) return;
  const entries = new Map<string, { currency: OfferCurrency; amount: number }>();
  const originalAmounts = new Set<number>();
  let validUntil = Infinity;
  let declared = false;
  for (const product of products) {
    for (const raw of [product.offers].flat()) {
      if (!raw || typeof raw !== "object") continue;
      const offer = raw as Record<string, unknown>;
      if (!matchesOfferUrl(offer.url ?? product.url ?? product["@id"], page)) continue;
      if (String(offer["@type"] ?? "").includes("AggregateOffer")) continue;
      declared = true;
      const offerCurrency = normalizeCurrency(offer.priceCurrency);
      if (!offerCurrency || unavailable.test(String(offer.availability ?? ""))) continue;
      const { startsAt, endsAt, originalPrice } = readOfferTiming(offer);
      if ((startsAt !== null && startsAt > observedAt) || (endsAt !== null && endsAt <= observedAt)) continue;
      const amount = offerAmount(offer.price, offerCurrency, true);
      if (amount) {
        entries.set(`${offerCurrency}:${amount}`, { currency: offerCurrency, amount });
        const original = offerAmount(originalPrice, offerCurrency, true);
        if (original > amount) originalAmounts.add(original);
        validUntil = Math.min(validUntil, endsAt ?? Infinity);
      }
    }
  }

  if (!declared && !page.variant && !entries.size) {
    const currency = normalizeCurrency($("meta[property='product:price:currency']").attr("content"));
    const stock = $("meta[property='product:availability']").attr("content") ?? "";
    if (unavailable.test(stock)) return;
    const productMeta = $("meta[property='og:type']").attr("content") === "product";
    if (currency && productMeta && page.store.id !== "dragonmart") {
      const amount = offerAmount($("meta[property='product:price:amount']").attr("content"), currency, true);
      if (amount) entries.set(`${currency}:${amount}`, { currency, amount });
    }
    const selector = currentPrice[page.store.id];
    if (!entries.size && selector) $(selector).each((_, node) => {
      const text = $(node).text();
      const detected = detectCurrencyFromText(text) ?? "AED";
      const amount = offerAmount(text, detected, false);
      if (amount) entries.set(`${detected}:${amount}`, { currency: detected, amount });
    });
  }

  if (entries.size !== 1) return;
  const [{ currency, amount }] = [...entries.values()];
  return {
    amount,
    originalAmount: originalAmounts.size === 1 ? [...originalAmounts][0] : undefined,
    currency,
    observedAt,
    validUntil: Number.isFinite(validUntil) ? validUntil : undefined,
  };
}
