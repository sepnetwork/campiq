import { randomBytes, randomUUID } from "node:crypto";
import { database } from "./db";
import { normalizeDigits } from "./orders";
import { normalizeEmail } from "./user-auth";

export const PRODUCT_REQUEST_STATUS_LABELS = {
  pending: "در انتظار بررسی",
  quoted: "قیمت و زمان اعلام شد",
  ordered: "تبدیل به سفارش",
  rejected: "امکان تأمین ندارد",
} as const;

export type ProductRequestStatus = keyof typeof PRODUCT_REQUEST_STATUS_LABELS;

export interface CustomProductRequest {
  id: string;
  code: string;
  user_id: string | null;
  product_url: string;
  store_host: string;
  quantity: number;
  full_name: string;
  phone: string;
  email: string;
  notes: string;
  status: ProductRequestStatus;
  quoted_toman: string | null;
  estimated_delivery: string;
  admin_note: string;
  quoted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ParsedProductRequestInput {
  productUrl: string;
  storeHost: string;
  fullName: string;
  phone: string;
  email: string;
  quantity: number;
  notes: string;
}

const BLOCKED_HOST_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home.arpa"];
const PUBLIC_HOST_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, " ");
}

export function normalizeAndValidateProductUrl(raw: unknown): { url: string; storeHost: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1500 || /[\s\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }

  const candidate =
    /^https?:\/\//i.test(trimmed) || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return null;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":") || host.includes("[")) {
    return null;
  }
  if (!PUBLIC_HOST_PATTERN.test(host)) {
    return null;
  }
  const labels = host.split(".");
  const tld = labels[labels.length - 1] ?? "";
  if (tld.length < 2) {
    return null;
  }

  return {
    url: parsed.toString(),
    storeHost: host.replace(/^www\./, ""),
  };
}

export function parseProductRequestInput(
  value: unknown
): { ok: true; data: ParsedProductRequestInput } | { ok: false; error: string; honeypot?: boolean } {
  if (!value || typeof value !== "object") {
    return { ok: false, error: "اطلاعات ارسالی نامعتبر است." };
  }
  const input = value as Record<string, unknown>;

  if (typeof input.website === "string" && input.website.trim().length > 0) {
    return { ok: false, error: "درخواست نامعتبر است.", honeypot: true };
  }

  const parsedUrl = normalizeAndValidateProductUrl(input.productUrl);
  if (!parsedUrl) {
    return { ok: false, error: "لطفاً نشانی معتبر صفحهٔ محصول را وارد کنید." };
  }

  const fullName = typeof input.fullName === "string" ? stripControlChars(input.fullName).trim() : "";
  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, error: "نام و نام خانوادگی را به‌درستی وارد کنید." };
  }

  const rawPhone = typeof input.phone === "string" ? input.phone : "";
  const phone = normalizeDigits(rawPhone).replace(/[\s-]/g, "");
  if (!/^09\d{9}$/.test(phone)) {
    return { ok: false, error: "شمارهٔ همراه باید با ۰۹ شروع شود و ۱۱ رقم باشد." };
  }

  const rawEmail = typeof input.email === "string" ? input.email.trim() : "";
  let email = "";
  if (rawEmail) {
    const normalizedEmail = normalizeEmail(rawEmail);
    if (!normalizedEmail) {
      return { ok: false, error: "نشانی ایمیل واردشده معتبر نیست." };
    }
    email = normalizedEmail;
  }

  let quantity = 1;
  if (input.quantity !== undefined && input.quantity !== null && input.quantity !== "") {
    if (typeof input.quantity === "number") {
      quantity = input.quantity;
    } else if (typeof input.quantity === "string") {
      const normalizedQty = normalizeDigits(input.quantity.trim());
      if (!/^\d{1,2}$/.test(normalizedQty)) {
        return { ok: false, error: "تعداد کالا باید بین ۱ تا ۲۰ باشد." };
      }
      quantity = Number(normalizedQty);
    } else {
      return { ok: false, error: "تعداد کالا باید بین ۱ تا ۲۰ باشد." };
    }
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return { ok: false, error: "تعداد کالا باید بین ۱ تا ۲۰ باشد." };
  }

  const notes = typeof input.notes === "string" ? stripControlChars(input.notes).trim() : "";
  if (notes.length > 600) {
    return { ok: false, error: "توضیحات نباید بیشتر از ۶۰۰ کاراکتر باشد." };
  }

  return {
    ok: true,
    data: {
      productUrl: parsedUrl.url,
      storeHost: parsedUrl.storeHost,
      fullName,
      phone,
      email,
      quantity,
      notes,
    },
  };
}

export async function createProductRequest(
  data: ParsedProductRequestInput,
  userId: string | null
): Promise<{ id: string; code: string; storeHost: string }> {
  const id = randomUUID();
  const code = "REQ-" + randomBytes(4).toString("hex").toUpperCase();
  await (await database()).query(
    `INSERT INTO custom_product_requests (id, code, user_id, product_url, store_host, quantity, full_name, phone, email, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      code,
      userId,
      data.productUrl,
      data.storeHost,
      data.quantity,
      data.fullName,
      data.phone,
      data.email,
      data.notes,
    ]
  );
  return { id, code, storeHost: data.storeHost };
}

export async function listProductRequests(
  status: string,
  search: string,
  page: number
): Promise<CustomProductRequest[]> {
  const { rows } = await (await database()).query<CustomProductRequest>(
    `SELECT * FROM custom_product_requests
     WHERE ($1 = '' OR status = $1)
       AND (
         $2 = ''
         OR position(lower($2) in lower(code)) > 0
         OR position($2 in phone) > 0
         OR position(lower($2) in lower(full_name)) > 0
         OR position(lower($2) in lower(email)) > 0
         OR position(lower($2) in lower(store_host)) > 0
         OR position(lower($2) in lower(product_url)) > 0
       )
     ORDER BY created_at DESC, id
     LIMIT 41 OFFSET $3`,
    [status, search, (page - 1) * 40]
  );
  return rows;
}

export async function productRequestById(id: string): Promise<CustomProductRequest | null> {
  if (!/^[\da-f-]{36}$/i.test(id)) return null;
  const { rows } = await (await database()).query<CustomProductRequest>(
    "SELECT * FROM custom_product_requests WHERE id::text = $1",
    [id]
  );
  return rows[0] ?? null;
}

export async function updateProductRequest(params: {
  id: string;
  status: ProductRequestStatus;
  quotedToman: number | null;
  estimatedDelivery: string;
  adminNote: string;
}): Promise<CustomProductRequest | null> {
  if (!/^[\da-f-]{36}$/i.test(params.id)) return null;
  const { rows } = await (await database()).query<CustomProductRequest>(
    `UPDATE custom_product_requests
     SET status = $2,
         quoted_toman = $3,
         estimated_delivery = $4,
         admin_note = $5,
         quoted_at = CASE WHEN $2 = 'quoted' OR $3 IS NOT NULL THEN coalesce(quoted_at, now()) ELSE quoted_at END,
         updated_at = now()
     WHERE id::text = $1
     RETURNING *`,
    [params.id, params.status, params.quotedToman, params.estimatedDelivery, params.adminNote]
  );
  return rows[0] ?? null;
}
