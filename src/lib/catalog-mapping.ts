import { createHash } from "node:crypto";
import type { LiveProduct, UaeStoreId } from "@/types/product";
import { classifyProductWeightAndDelivery, type PriceBasis } from "./pricing";
import { isOutdoorGearListing } from "./gear-scope";
import { storeProduct } from "./store-product";
import { catalogDepartment } from "./catalog-departments";

export type CatalogOffer = LiveProduct & { priceBasis?: PriceBasis };

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeHttpsImageUrl(raw: unknown): string {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return "/images/hero-expedition.png";
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  if (trimmed.startsWith("https://")) {
    return trimmed;
  }
  return "/images/hero-expedition.png";
}

function extractTechnicalHighlights(title: string, description: string): string[] {
  const combined = `${title} ${description}`;
  const highlights: string[] = [];

  const tempMatch = combined.match(/(?<![\d.])(-?\d{1,3}(?:\.\d+)?\s*°?\s*[CF])\b/i);
  if (tempMatch) highlights.push(tempMatch[1].replace(/\s+/g, ""));

  const literMatch = combined.match(/\b(\d{1,3}\s*[Ll](?:iter|itre)?)\b/);
  if (literMatch) highlights.push(literMatch[1].toUpperCase());

  const personMatch = combined.match(/\b(\d+\s*-?\s*Person)\b/i);
  if (personMatch) highlights.push(personMatch[1]);

  const waterMatch = combined.match(/\b(\d{4,5}\s*mm)\b/i);
  if (waterMatch) highlights.push(`ضدآب ${waterMatch[1]}`);

  return Array.from(new Set(highlights)).slice(0, 3);
}

export function mapUaeListings(items: unknown[], targetStores: UaeStoreId[]): CatalogOffer[] {
  return items.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as { title?: unknown; link?: unknown; snippet?: unknown; imageUrl?: unknown };
    const source = storeProduct(item.link);
    if (!source || !targetStores.includes(source.store.id) || typeof item.title !== "string") return [];
    const { store, url, key } = source;
    const title = stripHtmlTags(item.title)
      .replace(/\s*[-|–:]\s*(?:Amazon\.ae|Noon|ACE UAE|Sharaf DG|Adventure HQ|Decathlon UAE|Carrefour UAE).*$/i, "")
      .trim();
    const departmentId = catalogDepartment(title);
    if (!isOutdoorGearListing(title, Boolean(departmentId))) return [];
    const snippet = typeof item.snippet === "string" ? stripHtmlTags(item.snippet) : "";
    const logistics = classifyProductWeightAndDelivery(title, "Outdoor", snippet);
    return [{
      id: createHash("sha256").update(key).digest("hex").slice(0, 20),
      handle: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      brand: store.name,
      storeId: store.id,
      storeName: store.name,
      storeRole: store.roleFa,
      storePriority: store.priority,
      categoryLabel: "امارات",
      departmentId,
      image: sanitizeHttpsImageUrl(item.imageUrl),
      description: snippet.slice(0, 240).trim(),
      sourceUrl: url.href,
      sourcePriceAmount: 0,
      priceToman: 0,
      available: false,
      ...logistics,
      specsHighlights: extractTechnicalHighlights(title, snippet),
    }];
  });
}
