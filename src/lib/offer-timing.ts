import { parseListedPrice, type OfferCurrency } from "./pricing";

const HOUR = 60 * 60 * 1000;

function offerRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
}

function dateValue(value: unknown, endOfDay: boolean): number | null {
  if (typeof value !== "string") return null;
  const date = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.test(date)) return null;
  const timestamp = Date.parse(date.length === 10
    ? `${date}T${endOfDay ? "23:59:59.999" : "00:00:00"}Z`
    : /(?:Z|[+-]\d{2}:?\d{2})$/i.test(date) ? date : `${date}Z`);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function readOfferTiming(value: unknown) {
  const offer = offerRecord(value);
  const effectiveDate = offer.salePriceEffectiveDate ?? offer.sale_price_effective_date;
  const [start, end] = typeof effectiveDate === "string" ? effectiveDate.split("/") : [];
  const startsAt = dateValue(start, false);
  const saleEndsAt = dateValue(end, true)
    ?? dateValue(offer.discountEndsAt ?? offer.saleEndDate ?? offer.salePriceValidUntil, true);
  const priceEndsAt = dateValue(offer.priceValidUntil, true);
  const endsAt = saleEndsAt !== null && priceEndsAt !== null
    ? Math.min(saleEndsAt, priceEndsAt)
    : saleEndsAt ?? priceEndsAt;
  const salePrice = offer.salePrice ?? offer.sale_price;
  const originalPrice = offer.originalPrice ?? offer.oldPrice ?? offer.regularPrice ?? offer.listPrice;
  const observedPreviousPrice = typeof offer.campiqPreviousPrice === "number" ? offer.campiqPreviousPrice : 0;
  const advertisedSale = saleEndsAt !== null || (
    typeof salePrice === "string" && salePrice.trim() !== ""
  ) || (
    typeof originalPrice === "string" && originalPrice.trim() !== "" && originalPrice !== offer.price
  ) || offer.onSale === true || observedPreviousPrice > 0;

  return { startsAt, endsAt, salePrice, originalPrice, observedPreviousPrice, advertisedSale };
}

function identity(offer: Record<string, unknown>): string | null {
  if (typeof offer.title !== "string" || typeof offer.source !== "string") return null;
  const parts = [offer.source, offer.title].map((part) => part.trim().toLowerCase().replace(/\s+/g, " "));
  return parts.every(Boolean) ? JSON.stringify(parts) : null;
}

export function rememberPriceDrops(items: unknown[], previous: unknown[], currency: OfferCurrency): unknown[] {
  const history = new Map<string, Record<string, unknown>>();
  for (const item of previous) {
    const offer = offerRecord(item);
    const key = identity(offer);
    if (key) history.set(key, offer);
  }
  return items.map((item) => {
    const offer = offerRecord(item);
    const key = identity(offer);
    const before = key ? history.get(key) : undefined;
    if (!before) return item;
    const currentPrice = parseListedPrice(offer.price, currency, true);
    const priorPrice = parseListedPrice(before.price, currency, true);
    const { advertisedSale, endsAt } = readOfferTiming(offer);
    const priorObservation = readOfferTiming(before).observedPreviousPrice;
    if (!currentPrice || !priorPrice || currentPrice > priorPrice || endsAt !== null || advertisedSale) return item;
    const baseline = currentPrice < priorPrice ? Math.max(priorPrice, priorObservation) : priorObservation;
    return baseline > currentPrice ? { ...offer, campiqPreviousPrice: baseline } : item;
  });
}

export function nextOfferRefresh(items: unknown[], now: number, lastReadAt: number): number | null {
  let next = Infinity;
  for (const item of items) {
    const { startsAt, endsAt, advertisedSale } = readOfferTiming(item);
    if (startsAt !== null && startsAt > now && (endsAt === null || startsAt < endsAt)) {
      next = Math.min(next, startsAt);
    }
    if (endsAt !== null) {
      // Some providers keep returning an expired listing for a while.
      next = Math.min(next, endsAt > now ? endsAt : now + HOUR / 4);
    } else if (advertisedSale && now - lastReadAt < 24 * HOUR) {
      next = Math.min(next, now + HOUR);
    }
  }
  return Number.isFinite(next) ? next : null;
}
