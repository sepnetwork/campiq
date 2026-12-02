import { Pool, type PoolClient } from "pg";
import { catalogDepartment } from "./catalog-departments";

const runtime = globalThis as typeof globalThis & {
  campiqPostgres?: { pool: Pool; ready?: Promise<void> };
};

const schema = `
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
CREATE TABLE IF NOT EXISTS custom_product_requests (
  id uuid PRIMARY KEY,
  code text UNIQUE NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  product_url text NOT NULL,
  store_host text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 20),
  full_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','quoted','ordered','rejected')),
  quoted_toman bigint CHECK (quoted_toman IS NULL OR quoted_toman > 0),
  estimated_delivery text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '',
  quoted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS custom_product_requests_created_at ON custom_product_requests(created_at DESC, id);
CREATE INDEX IF NOT EXISTS custom_product_requests_status ON custom_product_requests(status, created_at DESC);
`;

export async function database(): Promise<Pool> {
  const uri = process.env.DATABASE_URL?.trim();
  if (!uri) throw new Error("DATABASE_URL is required");
  if (!runtime.campiqPostgres) {
    const pool = new Pool({ connectionString: uri, max: 10, connectionTimeoutMillis: 5000 });
    pool.on("error", () => console.error("[Campiq] PostgreSQL connection interrupted."));
    runtime.campiqPostgres = { pool };
  }
  const state = runtime.campiqPostgres;
  state.ready ??= migrate(state.pool).catch((error) => {
    state.ready = undefined;
    throw error;
  });
  await state.ready;
  return state.pool;
}

async function migrate(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(617346289)");
    await client.query(schema);
    const { rows } = await client.query<{ id: string; title: string; current_department: string | null }>(`
      SELECT id, coalesce(info->>'sourceTitle', snapshot->>'title') AS title, info->>'departmentId' AS current_department
      FROM products WHERE archived_at IS NULL
        AND snapshot->>'sourceUrl' IS NOT NULL
        AND verified_content->>'departmentId' IS NULL
    `);
    const departments = rows.flatMap(({ id, title, current_department }) => {
      const department = catalogDepartment(title);
      return department && department !== current_department ? [{ id, department }] : [];
    });
    if (departments.length) await client.query(`
      UPDATE products SET info = jsonb_set(coalesce(info, '{}'::jsonb), '{departmentId}', to_jsonb(mapped.department), true)
      FROM jsonb_to_recordset($1::jsonb) AS mapped(id text, department text)
      WHERE products.id = mapped.id AND archived_at IS NULL AND verified_content->>'departmentId' IS NULL
    `, [JSON.stringify(departments)]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await (await database()).connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
