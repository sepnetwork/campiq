import { UAE_STORES } from "@/config/uae-stores";
import type { UaeStoreId } from "@/types/product";
import { publicWebUrl } from "./source-page";

export const SOURCE_CONTENT_VERSION = 9;
export const SOURCE_PRICE_TTL = 6 * 3_600_000;

const productPaths: Record<UaeStoreId, RegExp> = {
  adventurehq: /^\/(?:collections\/[\w-]+\/)?products\/([\w-]+)\/?$/i,
  decathlon: /^\/(?:collections\/[\w-]+\/)?products\/([\w-]+)\/?$/i,
  amazon: /\/(?:dp|gp\/product)\/([a-z\d]{10})(?:\/|$)/i,
  noon: /^\/uae-(?:en|ar)\/(?:[^/]+\/)?([nz][a-z\d]+)\/p\/?$/i,
  ace: /^\/(?:en|ar)\/products\/[^/]+\/([\w-]+)\/?$/i,
  dragonmart: /^\/(?:en\/|ar\/)?(?:products?|p)\/([\w-]+)\/?$/i,
  sssports: /^\/[^/]+\/([\w-]+)\.html$/i,
  sharafdg: /^\/product\/([\w-]+)\/?$/i,
  carrefour: /^\/mafuae\/(?:en|ar)\/(?:[^/]+\/)*p\/([\w-]+)\/?$/i,
};

export function storeProduct(raw: unknown) {
  const parsed = typeof raw === "string" ? publicWebUrl(raw) : null;
  if (!parsed) return null;
  const url = /^(?:www\.)?google\.(?:ae|com)$/i.test(parsed.hostname) && parsed.pathname === "/url"
    ? publicWebUrl(parsed.searchParams.get("url") ?? parsed.searchParams.get("q") ?? "")
    : parsed;
  if (!url) return null;

  const store = UAE_STORES.find(({ domain }) => {
    const host = domain.split("/")[0];
    return url.hostname === host || url.hostname === "www." + host;
  });
  if (!store) return null;
  const code = url.pathname.match(productPaths[store.id])?.[1];
  if (!code) return null;

  const variantParam = store.directConnector === "shopify" ? "variant" : store.id === "noon" ? "o" : null;
  const variant = variantParam ? url.searchParams.get(variantParam) : null;
  url.search = "";
  url.hash = "";
  if (variantParam && variant) url.searchParams.set(variantParam, variant);
  if (store.id === "amazon") url.pathname = "/dp/" + code.toUpperCase();
  if (store.directConnector === "shopify") url.pathname = "/products/" + code;
  const productKey = store.id + ":" + code.toLowerCase();
  const key = productKey + ":" + (variant?.toLowerCase() ?? "");
  return { store, url, productKey, key, variant };
}
