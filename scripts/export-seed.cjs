const { mkdirSync, renameSync, writeFileSync } = require("node:fs");
const { dirname, resolve } = require("node:path");
const { gzipSync } = require("node:zlib");
const { Pool } = require("pg");

const root = resolve(__dirname, "..");

if (!process.env.DATABASE_URL?.trim()) {
  try {
    const { loadEnvConfig } = require("@next/env");
    loadEnvConfig(root, true);
  } catch {
    // @next/env may not be available in minimal environments
  }
}

async function main() {
  const uri = process.env.DATABASE_URL?.trim();
  if (!uri) {
    throw new Error("DATABASE_URL is required to export the seed.");
  }

  const outFile = resolve(root, process.env.CAMPIQ_SEED_FILE || "data/seed.json.gz");
  const pool = new Pool({ connectionString: uri, max: 2, connectionTimeoutMillis: 10000 });

  try {
    const [shopPricingRes, productsRes, catalogRequestsRes, catalogIntentsRes] = await Promise.all([
      pool.query("SELECT id, value FROM shop_pricing ORDER BY id"),
      pool.query(`
        SELECT
          id,
          snapshot,
          observed_at,
          manual_price,
          manual_min_weeks,
          manual_max_weeks,
          info,
          info_source_url,
          info_checked_at,
          verified_content,
          content_job_at,
          content_attempts,
          NULL::text AS content_lease,
          NULL::timestamptz AS content_lease_until,
          content_evidence,
          content_error,
          archived_at
        FROM products
        ORDER BY id
      `),
      pool.query(`
        SELECT
          cache_key,
          request_json,
          response_json,
          fetched_at,
          last_read_at,
          refresh_at,
          job_at,
          attempts,
          NULL::text AS lease_id,
          NULL::bigint AS lease_until
        FROM catalog_requests
        ORDER BY cache_key
      `),
      pool.query("SELECT cache_key, intent_json, expires_at FROM catalog_intents ORDER BY cache_key"),
    ]);

    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      tables: {
        shop_pricing: shopPricingRes.rows,
        products: productsRes.rows,
        catalog_requests: catalogRequestsRes.rows,
        catalog_intents: catalogIntentsRes.rows,
      },
    };

    const compressed = gzipSync(Buffer.from(JSON.stringify(payload), "utf8"), { level: 9 });
    mkdirSync(dirname(outFile), { recursive: true });
    const tmpFile = `${outFile}.tmp`;
    writeFileSync(tmpFile, compressed);
    renameSync(tmpFile, outFile);

    const sizeKb = (compressed.byteLength / 1024).toFixed(1);
    console.log(
      `[Campiq Seed Export] Wrote ${sizeKb} KB -> ` +
      `shop_pricing=${shopPricingRes.rows.length}, ` +
      `products=${productsRes.rows.length}, ` +
      `catalog_requests=${catalogRequestsRes.rows.length}, ` +
      `catalog_intents=${catalogIntentsRes.rows.length}`
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[Campiq Seed Export] Failed:", error.message);
  process.exitCode = 1;
});
