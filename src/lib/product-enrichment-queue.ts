import { randomUUID } from "node:crypto";
import { UAE_STORES } from "@/config/uae-stores";
import type { CatalogOffer } from "./catalog-mapping";
import { database } from "./db";
import { collectProductEvidence, extractProductContent, storedProductContent, type ProductEvidence, type SavedProductContent } from "./product-content";
import { SOURCE_CONTENT_VERSION, SOURCE_PRICE_TTL, storeProduct } from "./store-product";

interface Job extends SavedProductContent {
  id: string;
  snapshot: CatalogOffer;
  content_attempts: number;
  content_lease: string;
  content_evidence: ProductEvidence | null;
  info_checked_at: Date | null;
}

function failureReason(error: unknown) {
  if (!(error instanceof Error)) return "Unknown error";
  if (error.name === "TimeoutError" || error.name === "AbortError") return "Request timed out";
  if (error instanceof SyntaxError) return "Invalid model JSON";
  if (/^(?:(?:OpenRouter|Supplier) HTTP \d{3}|Supplier product URL unavailable|Supplier redirected away from the product|Supplier product data unavailable|Source (?:HTML unavailable|redirect did not resolve|page exceeds the size limit)|Non-public source address|Missing (?:OpenRouter catalog response|catalog metadata)|Invalid catalog translations)$/.test(error.message)) return error.message;
  const { code } = error as NodeJS.ErrnoException;
  return code && /^[A-Z0-9_]{2,30}$/.test(code) ? code : "Request failed";
}

async function claimProduct(productId?: string) {
  const { rows: [job] } = await (await database()).query<Job>(`
    UPDATE products SET content_lease = $1, content_lease_until = now() + interval '2 minutes'
    WHERE id = (
      SELECT id FROM products
      WHERE archived_at IS NULL AND (content_lease_until IS NULL OR content_lease_until <= now())
        AND snapshot->>'storeId' = ANY($2::text[])
        AND ($4::text IS NULL OR id = $4)
        AND (content_job_at <= now() OR (info->>'version' IS DISTINCT FROM $3 AND content_attempts = 0
          AND ($4 IS NOT NULL OR info_checked_at IS NOT NULL))
          OR (content_job_at IS NULL AND info->>'version' IS DISTINCT FROM $3
          AND content_error IS DISTINCT FROM 'Supplier product URL unavailable'))
      ORDER BY (info_checked_at IS NULL AND content_attempts = 0 AND observed_at >= now() - interval '30 minutes') DESC,
        content_job_at NULLS FIRST, observed_at DESC, id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING id, snapshot, info, verified_content, content_attempts, content_lease, content_evidence, info_checked_at
  `, [randomUUID(), UAE_STORES.map(({ id }) => id), String(SOURCE_CONTENT_VERSION), productId ?? null]);
  return job;
}

async function enrichProduct(job: Job, configured: boolean, searchDeadline?: AbortSignal) {
  const db = await database();
  try {
    const source = storeProduct(job.snapshot.sourceUrl);
    if (!source || source.store.id !== job.snapshot.storeId) throw new Error("Supplier product URL unavailable");
    const previous = storedProductContent(job.snapshot, job);
    const current = previous.version === SOURCE_CONTENT_VERSION;
    const priceOnly = current && previous.hasSourceImages === true && Boolean(previous.extractionModel || !configured);
    let evidence = current && previous.hasSourceImages && configured && !priceOnly && job.info_checked_at &&
      job.info_checked_at.getTime() + SOURCE_PRICE_TTL > Date.now() ? job.content_evidence : null;
    let content = previous;

    if (!evidence) {
      ({ evidence, content } = await collectProductEvidence(job.snapshot, previous, priceOnly, searchDeadline));
      if (!priceOnly && configured && !searchDeadline) {
        const saved = await db.query(`
          UPDATE products SET info = $3::jsonb, content_evidence = $4::jsonb,
            info_source_url = $5, info_checked_at = now()
          WHERE id = $1 AND content_lease = $2
        `, [job.id, job.content_lease, JSON.stringify(content), JSON.stringify(evidence), content.sourceUrl]);
        if (!saved.rowCount) return;
      }
    }

    const translationPending = !priceOnly && configured && Boolean(searchDeadline) && content.hasSourceImages && content.sourcePrice;
    if (!priceOnly && configured && !searchDeadline) content = await extractProductContent(evidence, content);
    const now = Date.now();
    const nextCheck = content.sourcePrice
      ? Math.min(content.sourcePrice.observedAt + SOURCE_PRICE_TTL - 60_000, content.sourcePrice.validUntil ?? Infinity)
      : now + SOURCE_PRICE_TTL;
    await db.query(`
      UPDATE products SET info = $3::jsonb, info_source_url = $4, info_checked_at = now(),
        content_job_at = $5,
        content_attempts = 0, content_lease = NULL, content_lease_until = NULL, content_evidence = $6::jsonb, content_error = NULL
      WHERE id = $1 AND content_lease = $2
    `, [job.id, job.content_lease, JSON.stringify(content), content.sourceUrl,
      new Date(translationPending ? now : Math.max(now + 30_000, nextCheck)),
      translationPending ? JSON.stringify(evidence) : null]);
  } catch (error) {
    if (searchDeadline?.aborted) {
      await db.query("UPDATE products SET content_lease = NULL, content_lease_until = NULL WHERE id = $1 AND content_lease = $2",
        [job.id, job.content_lease]);
      return;
    }
    const delay = Math.min(24 * 60, 2 ** Math.min(job.content_attempts + 1, 11));
    const reason = failureReason(error);
    await db.query(`
      UPDATE products SET content_job_at = CASE WHEN $4 = 'Supplier product URL unavailable' THEN NULL
          ELSE now() + $3 * interval '1 minute' END, content_attempts = content_attempts + 1,
        content_lease = NULL, content_lease_until = NULL, content_error = $4
      WHERE id = $1 AND content_lease = $2
    `, [job.id, job.content_lease, delay, reason]);
    if (error instanceof Error && /^OpenRouter HTTP \d{3}$/.test(error.message)) {
      console.warn(`[Campiq] Product extraction API: ${error.message}.`);
    }
  }
}

export async function completeProducts(ids: string[]) {
  const configured = Boolean(process.env.OPENROUTER_API_KEY?.trim() && process.env.OPENROUTER_MODEL?.trim());
  const deadline = AbortSignal.timeout(14_000);
  const candidates = ids.values();
  await Promise.all(Array.from({ length: Math.min(ids.length, 6) }, async () => {
    while (!deadline.aborted) {
      const { value: id, done } = candidates.next();
      if (done) return;
      const job = await claimProduct(id);
      if (job) await enrichProduct(job, configured, deadline);
    }
  }));
}

export async function processDueProduct() {
  const configured = Boolean(process.env.OPENROUTER_API_KEY?.trim() && process.env.OPENROUTER_MODEL?.trim());
  const job = await claimProduct();
  if (!job) return false;
  await enrichProduct(job, configured);
  return true;
}

const runtime = globalThis as typeof globalThis & { campiqProductTimer?: ReturnType<typeof setInterval> };

export function startProductEnrichmentWorker() {
  if (runtime.campiqProductTimer) return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const outcomes = await Promise.allSettled([processDueProduct(), processDueProduct()]);
      if (outcomes.some((outcome) => outcome.status === "rejected")) console.error("[Campiq] Could not update product enrichment jobs.");
    } catch {
      console.error("[Campiq] Product enrichment queue is unavailable.");
    } finally {
      running = false;
    }
  };
  runtime.campiqProductTimer = setInterval(() => void tick(), 15_000);
  runtime.campiqProductTimer.unref();
  void tick();
}
