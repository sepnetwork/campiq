import { createHash, randomUUID } from "node:crypto";
import { UAE_STORES } from "@/config/uae-stores";
import type { UaeStoreId } from "@/types/product";
import { database, transaction } from "./db";
import { mapUaeListings } from "./catalog-mapping";
import { recordProducts } from "./products";

export type SerperRequest = {
  endpoint: "shopping" | "search" | "images";
  q: string;
  gl: "ae" | "us" | "gb" | "de";
  hl: "en" | "de";
  num: number;
  stores?: UaeStoreId[];
};

interface ProviderRow {
  cache_key: string;
  request_json: string;
  response_json: string | null;
  fetched_at: number | null;
  last_read_at: string;
  refresh_at: number | null;
  job_at: number | null;
  attempts: number;
  lease_id: string | null;
  lease_until: number | null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const FRESH_FOR = 6 * HOUR;
const LEASE_FOR = 45_000;
const POLL_INTERVAL = 15_000;
const coldRequests = new Map<string, Promise<unknown[] | null>>();

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function readCatalogIntent<T>(model: string, query: string): Promise<T | null> {
  const key = hash(JSON.stringify([model, query]));
  const { rows: [row] } = await (await database()).query<{ intent_json: string }>(
    "SELECT intent_json FROM catalog_intents WHERE cache_key = $1 AND expires_at > $2",
    [key, Date.now()],
  );
  return typeof row?.intent_json === "string" ? JSON.parse(row.intent_json) as T : null;
}

export async function writeCatalogIntent(model: string, query: string, intent: unknown) {
  await (await database()).query(`
    INSERT INTO catalog_intents (cache_key, intent_json, expires_at) VALUES ($1, $2, $3)
    ON CONFLICT(cache_key) DO UPDATE SET intent_json = excluded.intent_json, expires_at = excluded.expires_at
  `, [hash(JSON.stringify([model, query])), JSON.stringify(intent), Date.now() + 7 * 24 * HOUR]);
}

async function readRequest(key: string) {
  const { rows } = await (await database()).query<ProviderRow>("SELECT * FROM catalog_requests WHERE cache_key = $1", [key]);
  return rows[0] as ProviderRow | undefined;
}

async function claimRequest(key?: string) {
  const now = Date.now();
  const { rows } = await (await database()).query<ProviderRow>(`
    UPDATE catalog_requests SET lease_id = $1, lease_until = $2
    WHERE cache_key = (
      SELECT cache_key FROM catalog_requests
      WHERE job_at <= $3 AND (lease_until IS NULL OR lease_until <= $3)
        AND jsonb_array_length(request_json::jsonb->'stores') = 1
        AND ($4::text IS NULL OR cache_key = $4)
      ORDER BY job_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `, [randomUUID(), now + LEASE_FOR, now, key ?? null]);
  return rows[0] as ProviderRow | undefined;
}

export function resultItems(data: unknown, endpoint: SerperRequest["endpoint"]): unknown[] {
  if (typeof data !== "object" || data === null) return [];
  const items = (data as Record<string, unknown>)[endpoint === "search" ? "organic" : endpoint];
  return Array.isArray(items) ? items : [];
}

export function mapCatalogSnapshot(request: SerperRequest, items: unknown[]) {
  return request.gl === "ae" && request.endpoint !== "images"
    ? mapUaeListings(items, request.stores ?? UAE_STORES.map(({ id }) => id)) : [];
}

async function fetchClaimedRequest(row: ProviderRow, apiKey: string): Promise<unknown[] | null> {
  const request = JSON.parse(row.request_json) as SerperRequest;
  const { endpoint, stores, ...params } = request;
  try {
    const response = await fetch(`https://google.serper.dev/${endpoint}`, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(params),
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json() as Record<string, unknown> | null;
    const resultKey = endpoint === "search" ? "organic" : endpoint;
    if (!data || typeof data !== "object" || "error" in data ||
        (!Array.isArray(data[resultKey]) && !data.searchParameters)) {
      throw new Error("Invalid Serper response");
    }
    const items = resultItems(data, endpoint);
    const now = Date.now();
    const changed = await transaction(async (client) => {
      const { rowCount } = await client.query(`
        UPDATE catalog_requests SET response_json = $1, fetched_at = $2, refresh_at = $3,
          job_at = NULL, attempts = 0, lease_id = NULL, lease_until = NULL
        WHERE cache_key = $4 AND lease_id = $5
      `, [JSON.stringify(data), now, now + (items.length ? FRESH_FOR : 15 * MINUTE), row.cache_key, row.lease_id]);
      if (rowCount && stores?.length) await recordProducts(client, mapCatalogSnapshot(request, items), now);
      return rowCount;
    });
    return changed ? items : storedItems(await readRequest(row.cache_key), endpoint);
  } catch (error) {
    const detail = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? error.message : "request failed";
    const delay = detail === "HTTP 400" ? FRESH_FOR : Math.min(HOUR, 2 ** Math.min(row.attempts, 6) * MINUTE);
    await (await database()).query(`
      UPDATE catalog_requests SET job_at = $1, attempts = attempts + 1, lease_id = NULL, lease_until = NULL
      WHERE cache_key = $2 AND lease_id = $3
    `, [Date.now() + delay, row.cache_key, row.lease_id]);
    console.warn(`[Campiq] Serper ${params.gl}/${endpoint}: ${detail}. Refresh will retry.`);
    return storedItems(await readRequest(row.cache_key), endpoint);
  }
}

function storedItems(row: ProviderRow | undefined, endpoint: SerperRequest["endpoint"]) {
  return row?.response_json ? resultItems(JSON.parse(row.response_json), endpoint) : null;
}

async function fillColdRequest(key: string, request: SerperRequest, apiKey: string) {
  const now = Date.now();
  await (await database()).query(`
    INSERT INTO catalog_requests (cache_key, request_json, last_read_at, job_at) VALUES ($1, $2, $3, $3)
    ON CONFLICT(cache_key) DO NOTHING
  `, [key, JSON.stringify(request), now]);
  const job = await claimRequest(key);
  if (job) return fetchClaimedRequest(job, apiKey);

  // Another worker may already be filling the same new catalog entry.
  const waitUntil = now + 8000;
  let row = await readRequest(key);
  while (row?.lease_id && !row.response_json && Date.now() < waitUntil) {
    await new Promise((resolve) => setTimeout(resolve, 125));
    row = await readRequest(key);
  }
  return storedItems(row, request.endpoint);
}

export async function savedSerperItems(request: SerperRequest & { stores: [UaeStoreId] }): Promise<unknown[] | null> {
  const q = request.q.trim().replace(/\s+/g, " ");
  const key = hash(JSON.stringify([request.endpoint, request.gl, request.hl, request.num, q.toLowerCase(), request.stores]));
  const row = await readRequest(key);
  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (row?.response_json) {
    const now = Date.now();
    if (now - Number(row.last_read_at) >= 15 * MINUTE) {
      await (await database()).query("UPDATE catalog_requests SET last_read_at = GREATEST($1, last_read_at) WHERE cache_key = $2", [now, key]);
    }
    if (apiKey && row.refresh_at !== null && Number(row.refresh_at) <= now && row.job_at === null) {
      await (await database()).query("UPDATE catalog_requests SET job_at = $1 WHERE cache_key = $2 AND job_at IS NULL AND refresh_at <= $1",
        [now, key]);
    }
    return storedItems(row, request.endpoint);
  }
  if (!apiKey) return null;
  const pending = coldRequests.get(key);
  if (pending) return pending;
  const fill = fillColdRequest(key, { ...request, q }, apiKey);
  coldRequests.set(key, fill);
  try {
    return await fill;
  } finally {
    coldRequests.delete(key);
  }
}

const runtime = globalThis as typeof globalThis & { campiqCatalogTimer?: ReturnType<typeof setInterval> };

export function startCatalogRefreshWorker() {
  if (runtime.campiqCatalogTimer) return;
  let running = false;
  const tick = async () => {
    const apiKey = process.env.SERPER_API_KEY?.trim();
    if (running || !apiKey) return;
    running = true;
    try {
      for (let count = 0; count < 4; count++) {
        const job = await claimRequest();
        if (!job) break;
        await fetchClaimedRequest(job, apiKey);
      }
    } catch (error) {
      console.error("[Campiq] Catalog queue is unavailable.", error);
    } finally {
      running = false;
    }
  };
  runtime.campiqCatalogTimer = setInterval(() => void tick(), POLL_INTERVAL);
  runtime.campiqCatalogTimer.unref();
  void tick();
}
