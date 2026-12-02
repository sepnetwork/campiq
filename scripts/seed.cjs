const { existsSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { gunzipSync } = require("node:zlib");
const { Pool } = require("pg");

const root = resolve(__dirname, "..");

if (!process.env.DATABASE_URL?.trim()) {
  try {
    const { loadEnvConfig } = require("@next/env");
    loadEnvConfig(root, true);
  } catch {
    // @next/env is optional in minimal runtime containers
  }
}

const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS catalog_requests (
  cache_key text PRIMARY KEY, request_json text NOT NULL, response_json text,
  fetched_at bigint, last_read_at bigint NOT NULL, refresh_at bigint,
  job_at bigint, attempts integer NOT NULL DEFAULT 0, lease_id text, lease_until bigint
);
CREATE INDEX IF NOT EXISTS catalog_jobs_due ON catalog_requests(job_at) WHERE job_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS catalog_intents (
  cache_key text PRIMARY KEY, intent_json text NOT NULL, expires_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY, snapshot jsonb NOT NULL, observed_at timestamptz NOT NULL,
  manual_price bigint CHECK (manual_price > 0),
  manual_min_weeks integer CHECK (manual_min_weeks BETWEEN 1 AND 26),
  manual_max_weeks integer CHECK (manual_max_weeks BETWEEN manual_min_weeks AND 26),
  info jsonb, info_source_url text, info_checked_at timestamptz,
  CHECK ((manual_min_weeks IS NULL) = (manual_max_weeks IS NULL))
);
CREATE INDEX IF NOT EXISTS products_observed_at ON products(observed_at DESC, id);
ALTER TABLE products ADD COLUMN IF NOT EXISTS verified_content jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS content_job_at timestamptz DEFAULT now();
ALTER TABLE products ADD COLUMN IF NOT EXISTS content_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS content_lease text, ADD COLUMN IF NOT EXISTS content_lease_until timestamptz;
ALTER TABLE products ADD COLUMN IF NOT EXISTS content_evidence jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS content_error text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE INDEX IF NOT EXISTS products_content_due ON products(content_job_at, observed_at DESC, id) WHERE content_job_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS products_department ON products((info->>'departmentId'), observed_at DESC) WHERE info ? 'departmentId';
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY, code text UNIQUE NOT NULL, request_hash text NOT NULL,
  full_name text NOT NULL, phone text NOT NULL, city text NOT NULL, address text NOT NULL,
  total_toman bigint NOT NULL CHECK (total_toman >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','paid','shipped','delivered','cancelled')),
  tracking_code text NOT NULL DEFAULT '', admin_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_created_at ON orders(created_at DESC);
CREATE TABLE IF NOT EXISTS order_items (
  order_id uuid NOT NULL REFERENCES orders(id), product_id text NOT NULL REFERENCES products(id),
  title text NOT NULL, store_name text NOT NULL, source_url text,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  unit_toman bigint NOT NULL CHECK (unit_toman >= 0), PRIMARY KEY (order_id, product_id)
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash text PRIMARY KEY, user_name text NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_login_limit (
  name text PRIMARY KEY, attempts integer NOT NULL, reset_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_pricing (
  id integer PRIMARY KEY CHECK (id = 1), value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), sandbox boolean NOT NULL,
  amount_rial bigint NOT NULL CHECK (amount_rial > 0),
  state text NOT NULL CHECK (state IN ('creating','pending','verified','failed','review')),
  track_id text UNIQUE, bank_ref text, gateway_result integer,
  created_at timestamptz NOT NULL DEFAULT now(), verified_at timestamptz,
  verify_after timestamptz, verify_attempts integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS payment_active_order ON payments(order_id, sandbox)
  WHERE state IN ('creating','pending','verified','review');
CREATE INDEX IF NOT EXISTS payments_verify_due ON payments(verify_after) WHERE verify_after IS NOT NULL;
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_sessions_user ON user_sessions(user_id);
CREATE TABLE IF NOT EXISTS email_otps (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_otps_lookup ON email_otps(email, purpose, created_at DESC);
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_key text PRIMARY KEY,
  attempts integer NOT NULL,
  reset_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS user_addresses (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT '',
  recipient_name text NOT NULL,
  phone text NOT NULL,
  province text NOT NULL,
  city text NOT NULL,
  postal_code text NOT NULL,
  address text NOT NULL,
  delivery_note text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_addresses_owner ON user_addresses(user_id, is_default DESC, created_at DESC);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_email text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS province text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS postal_code text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_note text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS quote_confirmed_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_link_sent_at timestamptz;
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id, created_at DESC) WHERE user_id IS NOT NULL;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_total_toman_check;
ALTER TABLE orders ADD CONSTRAINT orders_total_toman_check CHECK (total_toman >= 0);
ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_unit_toman_check;
ALTER TABLE order_items ADD CONSTRAINT order_items_unit_toman_check CHECK (unit_toman >= 0);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS source_price numeric(12, 2) CHECK (source_price IS NULL OR source_price > 0);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS source_currency text CHECK (source_currency IS NULL OR source_currency IN ('AED','USD','EUR','GBP'));
CREATE TABLE IF NOT EXISTS order_payment_tokens (
  token_hash text PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_payment_tokens_order ON order_payment_tokens(order_id, created_at DESC);
CREATE TABLE IF NOT EXISTS seed_history (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now(),
  summary jsonb NOT NULL DEFAULT '{}'::jsonb
);
`;

const SEED_NAME = "initial-catalog";
const ADVISORY_LOCK_KEY = 617346289;

function jsonbParam(value) {
  return value == null ? null : JSON.stringify(value);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForDatabase(pool) {
  const maxAttempts = Math.max(1, Number(process.env.CAMPIQ_DB_WAIT_ATTEMPTS || 20));
  const waitMs = Math.max(250, Number(process.env.CAMPIQ_DB_WAIT_MS || 2000));

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (error) {
      if (error && error.code === "28P01") {
        throw new Error("Database authentication failed (check DATABASE_URL credentials).");
      }
      if (attempt === maxAttempts) {
        throw new Error(`Database did not become ready after ${maxAttempts} attempts: ${error.message}`);
      }
      console.log(`[Campiq Seed] Waiting for PostgreSQL (${attempt}/${maxAttempts})...`);
      await sleep(waitMs);
    }
  }
}

async function main() {
  if (process.env.CAMPIQ_SKIP_SEED === "true") {
    console.log("[Campiq Seed] Skipped via CAMPIQ_SKIP_SEED=true.");
    return;
  }

  const force = process.argv.includes("--force");
  const uri = process.env.DATABASE_URL?.trim();
  if (!uri) {
    throw new Error("DATABASE_URL is required.");
  }

  const seedFile = resolve(root, process.env.CAMPIQ_SEED_FILE || "data/seed.json.gz");
  if (!existsSync(seedFile)) {
    throw new Error(`Seed file not found at ${seedFile}.`);
  }

  const pool = new Pool({ connectionString: uri, max: 2, connectionTimeoutMillis: 5000 });
  pool.on("error", () => console.error("[Campiq Seed] PostgreSQL connection interrupted."));

  try {
    await waitForDatabase(pool);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY})`);
      await client.query(SCHEMA_DDL);

      if (!force) {
        const historyRes = await client.query(
          "SELECT 1 FROM seed_history WHERE name = $1",
          [SEED_NAME]
        );
        if (historyRes.rowCount > 0) {
          await client.query("COMMIT");
          console.log("[Campiq Seed] Already seeded; skipping.");
          return;
        }

        const existingRes = await client.query(`
          SELECT (EXISTS(SELECT 1 FROM products LIMIT 1) OR EXISTS(SELECT 1 FROM shop_pricing LIMIT 1)) AS has_data
        `);
        if (existingRes.rows[0]?.has_data) {
          await client.query(
            `INSERT INTO seed_history (name, summary)
             VALUES ($1, $2::jsonb)
             ON CONFLICT (name) DO NOTHING`,
            [SEED_NAME, JSON.stringify({ skipped: true, reason: "database_not_empty" })]
          );
          await client.query("COMMIT");
          console.log("[Campiq Seed] Existing catalog data detected; skipping initial seed.");
          return;
        }
      }

      const raw = gunzipSync(readFileSync(seedFile)).toString("utf8");
      const payload = JSON.parse(raw);
      if (!payload || payload.version !== 1 || !payload.tables || typeof payload.tables !== "object") {
        throw new Error("Invalid seed payload format.");
      }

      const tables = payload.tables;
      const inserted = {
        shop_pricing: 0,
        products: 0,
        catalog_requests: 0,
        catalog_intents: 0,
      };

      for (const row of Array.isArray(tables.shop_pricing) ? tables.shop_pricing : []) {
        const res = await client.query(
          `INSERT INTO shop_pricing (id, value)
           VALUES ($1, $2::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [row.id, jsonbParam(row.value)]
        );
        inserted.shop_pricing += res.rowCount ?? 0;
      }

      for (const row of Array.isArray(tables.products) ? tables.products : []) {
        const res = await client.query(
          `INSERT INTO products (
            id, snapshot, observed_at,
            manual_price, manual_min_weeks, manual_max_weeks,
            info, info_source_url, info_checked_at,
            verified_content, content_job_at, content_attempts,
            content_lease, content_lease_until,
            content_evidence, content_error, archived_at
          ) VALUES (
            $1, $2::jsonb, $3,
            $4, $5, $6,
            $7::jsonb, $8, $9,
            $10::jsonb, $11, $12,
            $13, $14,
            $15::jsonb, $16, $17
          ) ON CONFLICT (id) DO NOTHING`,
          [
            row.id,
            jsonbParam(row.snapshot),
            row.observed_at,
            row.manual_price ?? null,
            row.manual_min_weeks ?? null,
            row.manual_max_weeks ?? null,
            jsonbParam(row.info),
            row.info_source_url ?? null,
            row.info_checked_at ?? null,
            jsonbParam(row.verified_content),
            row.content_job_at ?? null,
            row.content_attempts ?? 0,
            null,
            null,
            jsonbParam(row.content_evidence),
            row.content_error ?? null,
            row.archived_at ?? null,
          ]
        );
        inserted.products += res.rowCount ?? 0;
      }

      for (const row of Array.isArray(tables.catalog_requests) ? tables.catalog_requests : []) {
        const res = await client.query(
          `INSERT INTO catalog_requests (
            cache_key, request_json, response_json,
            fetched_at, last_read_at, refresh_at,
            job_at, attempts, lease_id, lease_until
          ) VALUES (
            $1, $2, $3,
            $4, $5, $6,
            $7, $8, $9, $10
          ) ON CONFLICT (cache_key) DO NOTHING`,
          [
            row.cache_key,
            row.request_json,
            row.response_json ?? null,
            row.fetched_at ?? null,
            row.last_read_at,
            row.refresh_at ?? null,
            row.job_at ?? null,
            row.attempts ?? 0,
            null,
            null,
          ]
        );
        inserted.catalog_requests += res.rowCount ?? 0;
      }

      for (const row of Array.isArray(tables.catalog_intents) ? tables.catalog_intents : []) {
        const res = await client.query(
          `INSERT INTO catalog_intents (cache_key, intent_json, expires_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (cache_key) DO NOTHING`,
          [row.cache_key, row.intent_json, row.expires_at]
        );
        inserted.catalog_intents += res.rowCount ?? 0;
      }

      await client.query(
        `INSERT INTO seed_history (name, summary)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (name) DO UPDATE SET applied_at = now(), summary = EXCLUDED.summary`,
        [SEED_NAME, JSON.stringify({ inserted, forced: force })]
      );

      await client.query("COMMIT");
      console.log(
        `[Campiq Seed] Seeded database -> ` +
        `shop_pricing=${inserted.shop_pricing}, ` +
        `products=${inserted.products}, ` +
        `catalog_requests=${inserted.catalog_requests}, ` +
        `catalog_intents=${inserted.catalog_intents}`
      );
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[Campiq Seed] Failed:", error.message);
  process.exitCode = 1;
});
