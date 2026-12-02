import type { PoolClient } from "pg";
import type { DeliveryTier, LiveProduct, SourceCurrency, UaeStoreId } from "@/types/product";
import type { ProductContent } from "@/types/product-content";
import { database } from "./db";
import type { CatalogOffer } from "./catalog-mapping";
import { defaultPricing, type PricingProfile } from "./pricing";
import { pricingProfile } from "./pricing-profile";
import { SOURCE_CONTENT_VERSION, SOURCE_PRICE_TTL, storeProduct } from "./store-product";
import { catalogDepartment } from "./catalog-departments";

const SUPPORTED_CURRENCIES = new Set<SourceCurrency>(["AED", "USD", "EUR", "GBP"]);

export interface ProductRow {
  id: string;
  snapshot: CatalogOffer;
  manual_price: string | null;
  manual_min_weeks: number | null;
  manual_max_weeks: number | null;
  observed_at: Date;
  archived_at?: Date | null;
  info?: Pick<ProductContent, "version" | "images" | "hasSourceImages" | "sourceTitle" | "comfortTemperatureC" |
    "departmentId" | "sourceUrl" | "titleFa" | "sourcePrice"> | null;
}

const productSummary = `jsonb_build_object('images', jsonb_build_array(info->'images'->0),
  'hasSourceImages', info->'hasSourceImages', 'sourceTitle', info->'sourceTitle',
  'comfortTemperatureC', info->'comfortTemperatureC',
  'departmentId', info->'departmentId', 'sourceUrl', info->'sourceUrl', 'titleFa', info->'titleFa',
  'version', info->'version', 'sourcePrice', info->'sourcePrice') AS info`;

function initialProductInfo(snapshot: "item" | "snapshot") {
  return `jsonb_build_object(
    'images', CASE WHEN ${snapshot}->>'image' LIKE 'https://%' THEN jsonb_build_array(${snapshot}->>'image') ELSE '[]'::jsonb END,
    'departmentId', ${snapshot}->'departmentId',
    'blocks', CASE WHEN nullif(btrim(${snapshot}->>'description'), '') IS NOT NULL
      THEN jsonb_build_array(jsonb_build_object('kind', 'paragraph', 'text', ${snapshot}->>'description')) ELSE '[]'::jsonb END,
    'specs', '[]'::jsonb, 'translated', false)`;
}

export function withOfferPrice(row: ProductRow, _profile = defaultPricing()): LiveProduct {
  void _profile;
  const { info } = row;
  const {
    priceBasis: _legacyPrice,
    listedPriceToman: _legacyListed,
    originalListedPriceToman: _legacyOriginal,
    ...source
  } = row.snapshot as CatalogOffer & { listedPriceToman?: number; originalListedPriceToman?: number };
  void _legacyPrice;
  void _legacyListed;
  void _legacyOriginal;
  const requested = storeProduct(source.sourceUrl);
  const checked = storeProduct(info?.sourceUrl);
  const pagePrice = info?.sourcePrice;
  const expiry = pagePrice && Math.min(pagePrice.observedAt + SOURCE_PRICE_TTL, pagePrice.validUntil ?? Infinity);
  const validPrice = info?.version === SOURCE_CONTENT_VERSION && requested?.store.id === source.storeId &&
    requested.key === checked?.key && pagePrice && SUPPORTED_CURRENCIES.has(pagePrice.currency) &&
    Number.isFinite(pagePrice.amount) && pagePrice.amount > 0 && expiry && expiry > Date.now() ? pagePrice : undefined;
  const snapshot: LiveProduct = {
    ...source,
    title: info?.sourceTitle ?? source.title,
    comfortTemperatureC: info?.comfortTemperatureC ?? undefined,
    image: info?.images?.[0] ?? source.image,
    hasSourceImages: Boolean(requested && requested.key === checked?.key && info?.version === SOURCE_CONTENT_VERSION &&
      info.hasSourceImages === true && typeof info.images?.[0] === "string"),
    sourceUrl: requested?.store.id === source.storeId ? requested.url.href : null,
    departmentId: info?.departmentId ?? source.departmentId ?? catalogDepartment(info?.sourceTitle ?? source.title),
    titleFa: info?.titleFa ?? undefined,
    available: Boolean(validPrice),
    offerExpiresAt: validPrice ? expiry : undefined,
    sourcePriceAmount: validPrice ? Math.round(validPrice.amount * 100) / 100 : 0,
    sourcePriceCurrency: validPrice ? validPrice.currency : undefined,
    priceToman: 0,
  };
  const manual = Number(row.manual_price);
  if (!manual) return snapshot;
  const minWeeks = row.manual_min_weeks ?? snapshot.minWeeks;
  const maxWeeks = row.manual_max_weeks ?? snapshot.maxWeeks;
  if (minWeeks === null || maxWeeks === null) return snapshot;
  return {
    ...snapshot,
    priceToman: manual,
    manualPrice: true,
    available: true,
    deliveryTier: snapshot.deliveryTier ?? "standard-cargo",
    minWeeks,
    maxWeeks,
    deliveryLabel: `تحویل ${minWeeks} تا ${maxWeeks} هفته`,
    shippingMethod: snapshot.shippingMethod ?? "تأمین با هماهنگی کمپیک",
  };
}

function hasValidPrice(product: LiveProduct): boolean {
  return (
    (Number.isFinite(product.sourcePriceAmount) && product.sourcePriceAmount > 0 && Boolean(product.sourcePriceCurrency)) ||
    Boolean(product.manualPrice && Number.isSafeInteger(product.priceToman) && product.priceToman > 0)
  );
}

export function canOrder(product: LiveProduct): boolean {
  return Boolean(product.deliveryTier && product.available && hasValidPrice(product) &&
    (product.manualPrice || (product.offerExpiresAt ?? Infinity) > Date.now()));
}

export function isCompleteProduct(product: LiveProduct): boolean {
  return Boolean(product.hasSourceImages && product.available && hasValidPrice(product));
}

export async function recordProducts(client: PoolClient, offers: CatalogOffer[], observedAt: number) {
  if (!offers.length) return;
  const distinct = new Map<string, CatalogOffer>();
  for (const offer of offers) if (!distinct.has(offer.id)) distinct.set(offer.id, offer);
  await client.query(`
    INSERT INTO products (id, snapshot, observed_at, info)
    SELECT item->>'id', item, $2::timestamptz, ${initialProductInfo("item")}
    FROM jsonb_array_elements($1::jsonb) item
    ON CONFLICT (id) DO UPDATE SET snapshot = EXCLUDED.snapshot, observed_at = EXCLUDED.observed_at
    WHERE products.observed_at <= EXCLUDED.observed_at
  `, [JSON.stringify([...distinct.values()].sort((a, b) => a.id.localeCompare(b.id))), new Date(observedAt)]);
}

export async function withSavedProducts(offers: CatalogOffer[], profile: PricingProfile, includeArchived = false): Promise<LiveProduct[]> {
  if (!offers.length) return [];
  const db = await database();
  const { rows } = await db.query<ProductRow>(`
    SELECT id, snapshot, manual_price, manual_min_weeks, manual_max_weeks, observed_at, archived_at, ${productSummary}
    FROM products WHERE id = ANY($1::text[])
  `, [offers.map((offer) => offer.id)]);
  const saved = new Map(rows.map((row) => [row.id, row]));
  return offers.flatMap((offer) => {
    const row = saved.get(offer.id);
    if (!row) return [offer];
    if (row.archived_at && !includeArchived) return [];
    return [withOfferPrice(row.archived_at ? { ...row, info: null } : row, profile)];
  });
}

export async function restoreArchivedProducts(ids: string[]) {
  if (!ids.length) return;
  await (await database()).query(`
    UPDATE products SET archived_at = NULL, info = ${initialProductInfo("snapshot")},
      info_source_url = NULL, info_checked_at = NULL, content_job_at = now(), content_attempts = 0,
      content_lease = NULL, content_lease_until = NULL, content_evidence = NULL, content_error = NULL
    WHERE archived_at IS NOT NULL AND id = ANY($1::text[])
  `, [ids]);
}

export async function productById(id: string) {
  if (!/^[a-f0-9]{20}$/.test(id)) return null;
  const db = await database();
  const { rows: [row] } = await db.query<ProductRow & { info: ProductContent | null; verified_content: Partial<ProductContent> | null }>(`
    SELECT id, snapshot, manual_price, manual_min_weeks, manual_max_weeks, observed_at, info, verified_content
    FROM products WHERE id = $1 AND archived_at IS NULL
  `, [id]);
  return row ? { product: withOfferPrice(row, await pricingProfile()), saved: row } : null;
}

export async function productsByDepartments(
  departmentIds: readonly string[] | null, profile: PricingProfile, limit: number | null,
  store: UaeStoreId | "all" = "all", delivery: DeliveryTier | "all" = "all",
) {
  const now = Date.now();
  const { rows } = await (await database()).query<ProductRow>(`
    SELECT id, snapshot, manual_price, manual_min_weeks, manual_max_weeks, observed_at, ${productSummary}
    FROM products
    WHERE archived_at IS NULL AND info->>'hasSourceImages' = 'true' AND info->>'version' = $3
      AND ($1::text[] IS NULL OR coalesce(info->>'departmentId', snapshot->>'departmentId') = ANY($1::text[]))
      AND ($4 = 'all' OR snapshot->>'storeId' = $4)
      AND ($5 = 'all' OR snapshot->>'deliveryTier' = $5 OR manual_price IS NOT NULL)
      AND (manual_price IS NOT NULL OR (
        info->'sourcePrice'->>'currency' IN ('AED', 'USD', 'EUR', 'GBP')
        AND (info->'sourcePrice'->>'observedAt')::numeric > $6
        AND coalesce((info->'sourcePrice'->>'validUntil')::numeric, $7::numeric) > $8
      ))
    ORDER BY info_checked_at DESC NULLS LAST, observed_at DESC, id LIMIT $2
  `, [departmentIds, limit === null ? null : limit * 3, String(SOURCE_CONTENT_VERSION), store, delivery,
    now - SOURCE_PRICE_TTL, Number.MAX_SAFE_INTEGER, now]);
  const distinct = new Map<string, LiveProduct>();
  for (const row of rows) {
    const product = withOfferPrice(row, profile);
    const source = storeProduct(product.sourceUrl);
    if (source && isCompleteProduct(product) && (delivery === "all" || product.deliveryTier === delivery) && !distinct.has(source.productKey)) {
      distinct.set(source.productKey, product);
    }
  }
  return [...distinct.values()].slice(0, limit ?? undefined);
}

export async function refreshableDepartmentProductIds(
  departmentIds: readonly string[],
  store: UaeStoreId | "all" = "all",
  limit = 8,
): Promise<string[]> {
  if (!departmentIds.length) return [];
  const now = Date.now();
  const { rows } = await (await database()).query<{ id: string }>(`
    SELECT id FROM products
    WHERE archived_at IS NULL
      AND snapshot->>'sourceUrl' IS NOT NULL
      AND coalesce(info->>'departmentId', snapshot->>'departmentId') = ANY($1::text[])
      AND ($2 = 'all' OR snapshot->>'storeId' = $2)
      AND (content_error IS NULL OR (
        content_error <> 'Supplier product URL unavailable'
        AND content_error NOT LIKE 'Supplier HTTP 403%'
      ))
      AND (content_attempts = 0 OR content_job_at IS NULL OR content_job_at <= now())
      AND NOT (
        info->>'hasSourceImages' = 'true'
        AND info->>'version' = $3
        AND (manual_price IS NOT NULL OR (
          info->'sourcePrice'->>'currency' IN ('AED', 'USD', 'EUR', 'GBP')
          AND (info->'sourcePrice'->>'observedAt')::numeric > $4
          AND coalesce((info->'sourcePrice'->>'validUntil')::numeric, $5::numeric) > $6
        ))
      )
    ORDER BY (info->>'hasSourceImages' = 'true') DESC,
      (info->>'version' IS DISTINCT FROM $3 AND content_attempts = 0) DESC,
      observed_at DESC, id
    LIMIT $7
  `, [departmentIds, store, String(SOURCE_CONTENT_VERSION), now - SOURCE_PRICE_TTL, Number.MAX_SAFE_INTEGER, now, limit]);
  return rows.map(({ id }) => id);
}

export async function adminProducts(search: string, page: number) {
  const { rows } = await (await database()).query<ProductRow>(`
    SELECT id, snapshot, manual_price, manual_min_weeks, manual_max_weeks, observed_at, ${productSummary}
    FROM products
    WHERE archived_at IS NULL AND ($1 = '' OR position(lower($1) in lower(snapshot->>'title')) > 0 OR id = $1
      OR position(lower($1) in lower(snapshot->>'storeName')) > 0)
    ORDER BY observed_at DESC, id LIMIT 41 OFFSET $2
  `, [search, (page - 1) * 40]);
  return rows;
}

export function productHref(id: string) {
  return `/product/${id}`;
}
