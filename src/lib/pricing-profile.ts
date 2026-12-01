import type { PoolClient } from "pg";
import { database } from "./db";
import { defaultPricing, type PricingProfile } from "./pricing";

function normalizeProfile(raw: Partial<PricingProfile> | undefined): PricingProfile {
  const fallback = defaultPricing();
  if (!raw || typeof raw !== "object") return fallback;
  const rate = (key: keyof PricingProfile["rates"]) => {
    const val = raw.rates?.[key];
    return typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : fallback.rates[key];
  };
  const margin = typeof raw.margin === "number" && Number.isFinite(raw.margin) && raw.margin >= 0
    ? raw.margin : fallback.margin;
  const roundTo = typeof raw.roundTo === "number" && Number.isFinite(raw.roundTo) && raw.roundTo >= 1
    ? Math.round(raw.roundTo) : fallback.roundTo;
  const rateSource = raw.rateSource === "manual" || raw.rateSource === "navasan" || raw.rateSource === "environment"
    ? raw.rateSource : fallback.rateSource;
  return {
    rates: { AED: rate("AED"), USD: rate("USD"), GBP: rate("GBP"), EUR: rate("EUR") },
    margin,
    roundTo,
    ratesUpdatedAt: typeof raw.ratesUpdatedAt === "string" ? raw.ratesUpdatedAt : null,
    rateSource,
  };
}

export async function pricingProfile(client?: PoolClient, lock = false): Promise<PricingProfile> {
  const db = client ?? await database();
  const { rows } = await db.query<{ value: Partial<PricingProfile> }>("SELECT value FROM shop_pricing WHERE id = 1" + (lock ? " FOR SHARE" : ""));
  return normalizeProfile(rows[0]?.value);
}

export async function storePricingProfile(profile: PricingProfile) {
  await (await database()).query(`
    INSERT INTO shop_pricing (id, value) VALUES (1, $1::jsonb)
    ON CONFLICT(id) DO UPDATE SET value = EXCLUDED.value
  `, [JSON.stringify(profile)]);
}

export async function navasanRates(): Promise<Pick<PricingProfile, "rates" | "ratesUpdatedAt" | "rateSource">> {
  const key = process.env.NAVASAN_API_KEY?.trim();
  if (!key) throw new Error("Missing Navasan token");
  const url = new URL("https://api.navasan.tech/latest/");
  url.searchParams.set("api_key", key);
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Exchange provider unavailable");
  const rows = await response.json() as Record<string, { value?: string; timestamp?: number | string }>;
  const rate = (keys: string[]) => {
    for (const code of keys) {
      const item = rows[code];
      const amount = Number(String(item?.value ?? "").replaceAll(",", "")) /
        (process.env.NAVASAN_PRICE_UNIT === "rial" ? 10 : 1);
      const timestamp = Number(item?.timestamp) * 1000;
      if (Number.isFinite(amount) && amount > 0 && amount <= 50_000_000 &&
          timestamp <= Date.now() + 300_000 && timestamp >= Date.now() - 3 * 86_400_000) {
        return { amount, timestamp };
      }
    }
    return null;
  };
  const dollar = rate(["usd_sell", "usd"]);
  const dirham = rate(["aed_sell", "dirham_dubai", "aed"]);
  if (!dollar || !dirham || dollar.amount / dirham.amount < 2.5 || dollar.amount / dirham.amount > 5) {
    throw new Error("No consistent recent USD and AED feed");
  }
  const previous = await pricingProfile();
  return {
    rates: {
      USD: dollar.amount, AED: dirham.amount,
      EUR: rate(["eur", "eur_hav"])?.amount ?? previous.rates.EUR,
      GBP: rate(["gbp", "gbp_hav"])?.amount ?? previous.rates.GBP,
    },
    ratesUpdatedAt: new Date(Math.min(dollar.timestamp, dirham.timestamp)).toISOString(),
    rateSource: "navasan",
  };
}
