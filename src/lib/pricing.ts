import type { DeliveryTier, WeightClass } from "@/types/product";

function readNumericEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface LogisticsClassification {
  weightClass: WeightClass;
  deliveryTier: DeliveryTier;
  minWeeks: number;
  maxWeeks: number;
  deliveryLabel: string;
  shippingMethod: string;
}

export type OfferCurrency = "AED" | "USD" | "GBP" | "EUR";

export interface PriceBasis {
  amount: number;
  originalAmount?: number;
  currency: OfferCurrency;
}

export interface PricingProfile {
  rates: Record<OfferCurrency, number>;
  margin: number;
  roundTo: number;
  ratesUpdatedAt: string | null;
  rateSource: "environment" | "manual" | "navasan";
}

export function defaultPricing(): PricingProfile {
  const aed = readNumericEnv("CAMPIQ_AED_TO_TOMAN", 24500);
  return {
    rates: { AED: aed, USD: readNumericEnv("CAMPIQ_USD_TO_TOMAN", aed * 3.6725),
      GBP: readNumericEnv("CAMPIQ_GBP_TO_TOMAN", 0), EUR: readNumericEnv("CAMPIQ_EUR_TO_TOMAN", 0) },
    margin: readNumericEnv("CAMPIQ_MARGIN_PERCENT", 50),
    roundTo: 50000, ratesUpdatedAt: null, rateSource: "environment",
  };
}

const CURRENCY_MARKERS: Record<OfferCurrency, string> = {
  AED: "AED\\b|د\\.\\s*إ\\.?|Dhs?\\b\\.?",
  USD: "USD\\b|US\\s*\\$|(?<![A-Z])\\$",
  GBP: "GBP\\b|£",
  EUR: "EUR\\b|€",
};

export function parseListedPrice(raw: unknown, currency: OfferCurrency, priceOnly = false): number {
  if (typeof raw !== "string") return 0;
  const marker = `(?:${CURRENCY_MARKERS[currency]})`;
  const amount = currency === "EUR"
    ? "(\\d+(?:(?:\\.\\d{3})+(?:,\\d{1,2})?|[,.]\\d{1,2})?)"
    : "(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)";
  const match = raw.match(new RegExp(`(?:${marker}\\s*${amount}|(?<![\\d.,-])${amount}\\s*${marker})(?!\\d|[.,]\\d)`, "i"));
  const numberText = match?.[1] ?? match?.[2] ??
    (priceOnly && new RegExp(`^${amount}$`).test(raw.trim()) ? raw.trim() : "");
  const value = Number(currency === "EUR"
    ? numberText.includes(",") ? numberText.replace(/\./g, "").replace(",", ".") : numberText.replace(/\.(?=\d{3}(?:\.|$))/g, "")
    : numberText.replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function getOfferExchangeRate(currency: OfferCurrency, profile = defaultPricing()): number {
  return profile.rates[currency];
}

const HEAVY_KEYWORDS = [
  "tent",
  "awning",
  "gazebo",
  "canopy",
  "cooler",
  "fridge",
  "icebox",
  "kayak",
  "paddle board",
  "paddleboard",
  "sup ",
  "cot",
  "table",
  "power station",
  "generator",
  "sleeping bag -",
  "down sleeping",
  "expedition",
  "4-person",
  "6-person",
  "8-person",
  "rooftop",
];

const MEDIUM_KEYWORDS = [
  "backpack",
  "rucksack",
  "chair",
  "sleeping bag",
  "mattress",
  "pad",
  "mat",
  "stove",
  "grill",
  "bbq",
  "boots",
  "jacket",
  "hammock",
  "flask",
  "kettle",
  "cookware",
  "lantern",
];

export function classifyProductWeightAndDelivery(
  title: string,
  productType: string,
  description: string
): LogisticsClassification {
  const haystack = `${title} ${productType} ${description}`.toLowerCase();

  if (HEAVY_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      weightClass: "heavy",
      deliveryTier: "standard-cargo",
      minWeeks: 3,
      maxWeeks: 4,
      deliveryLabel: "تحویل ۳ تا ۴ هفته",
      shippingMethod: "ارسال کارگو تخصصی از انبار امارات",
    };
  }

  if (MEDIUM_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      weightClass: "medium",
      deliveryTier: "fast-air",
      minWeeks: 2,
      maxWeeks: 3,
      deliveryLabel: "تحویل ۲ تا ۳ هفته",
      shippingMethod: "ارسال هوایی مستقیم از امارات",
    };
  }

  return {
    weightClass: "light",
    deliveryTier: "fast-air",
    minWeeks: 2,
    maxWeeks: 3,
    deliveryLabel: "تحویل ۲ تا ۳ هفته",
    shippingMethod: "ارسال هوایی سریع از امارات",
  };
}

/**
 * Server-only pricing calculation.
 * Never expose AED base price, exchange rate, or margin breakdown to clients.
 */
export function calculateIranTomanPrice(
  amount: number, profile = defaultPricing(), currency: OfferCurrency = "AED",
): number {
  const base = amount * profile.rates[currency];
  if (!Number.isFinite(base) || base <= 0) return 0;
  const rawTotal = base * (1 + profile.margin / 100);
  const roundTo = profile.roundTo > 0 ? profile.roundTo : 1;
  return Math.max(roundTo, Math.round(rawTotal / roundTo) * roundTo);
}
