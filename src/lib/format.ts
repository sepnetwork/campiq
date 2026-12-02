import type { SourceCurrency } from "@/types/product";

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
const CURRENCY_ORDER: SourceCurrency[] = ["AED", "USD", "EUR", "GBP"];

export interface CurrencyTotal {
  currency: SourceCurrency;
  amount: number;
}

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function formatSourcePrice(amount: number, currency: SourceCurrency): string {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) > 1e-9;
  const formatted = safe.toLocaleString("en-US", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
  switch (currency) {
    case "USD":
      return `$${formatted}`;
    case "EUR":
      return `€${formatted}`;
    case "GBP":
      return `£${formatted}`;
    case "AED":
    default:
      return `${formatted} AED`;
  }
}

export function sumByCurrency(
  entries: { amount: number; currency: SourceCurrency; quantity: number }[]
): CurrencyTotal[] {
  const totals = new Map<SourceCurrency, number>();
  for (const entry of entries) {
    if (!Number.isFinite(entry.amount) || entry.amount <= 0 || !Number.isFinite(entry.quantity) || entry.quantity <= 0) {
      continue;
    }
    const next = (totals.get(entry.currency) ?? 0) + entry.amount * entry.quantity;
    totals.set(entry.currency, next);
  }
  return CURRENCY_ORDER.flatMap((currency) => {
    const raw = totals.get(currency);
    if (!raw) return [];
    const rounded = Math.round(raw * 100) / 100;
    return rounded > 0 ? [{ currency, amount: rounded }] : [];
  });
}

export function formatCurrencyTotals(totals: CurrencyTotal[]): string {
  return totals.map((t) => formatSourcePrice(t.amount, t.currency)).join(" + ");
}

export function formatToman(amount: number): string {
  const safeAmount = Math.max(0, Math.round(amount));
  const formatted = safeAmount.toLocaleString("en-US");
  return `${toPersianDigits(formatted)} تومان`;
}

export function formatTemperatureC(celsius: number): string {
  const magnitude = toPersianDigits(String(Math.abs(celsius)).replace(".", "٫"));
  return `${celsius < 0 ? "منفی " : ""}${magnitude} درجهٔ سانتی‌گراد`;
}

export function formatWeight(grams: number): string {
  if (grams >= 1000) {
    const kg = (grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1);
    return `${toPersianDigits(kg)} کیلوگرم`;
  }
  return `${toPersianDigits(grams)} گرم`;
}

export function getEstimatedJalaliRange(
  minWeeks: number,
  maxWeeks: number,
  baseDate: Date = new Date()
): string {
  const msPerDay = 24 * 60 * 60 * 1000;
  const startDate = new Date(baseDate.getTime() + minWeeks * 7 * msPerDay);
  const endDate = new Date(baseDate.getTime() + maxWeeks * 7 * msPerDay);

  const formatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "long",
  });

  return `${formatter.format(startDate)} تا ${formatter.format(endDate)}`;
}
