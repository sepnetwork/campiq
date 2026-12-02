import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SourceCurrency } from "@/types/product";
import { database, transaction } from "./db";
import { sumByCurrency, type CurrencyTotal } from "./format";
import { isMailerConfigured, sendOrderReceivedEmail, sendPaymentLinkEmail, siteOrigin } from "./mailer";
import { canOrder, withOfferPrice, type ProductRow } from "./products";
import { pricingProfile } from "./pricing-profile";

const VALID_CURRENCIES = new Set<SourceCurrency>(["AED", "USD", "EUR", "GBP"]);

export const ORDER_STATUS_LABELS = {
  pending: "در انتظار تأیید قیمت",
  confirmed: "تأییدشده · آمادهٔ پرداخت",
  paid: "پرداخت ثبت شد",
  shipped: "ارسال شد",
  delivered: "تحویل شد",
  cancelled: "لغو شد",
} as const;
export type OrderStatus = keyof typeof ORDER_STATUS_LABELS;
export const NEXT_ORDER_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["cancelled"],
  paid: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const PAYMENT_TOKEN_TTL_MS = 72 * 60 * 60 * 1000;

interface OrderLineInput {
  productId: string;
  quantity: number;
  expectedSourcePrice?: number;
  expectedSourceCurrency?: SourceCurrency;
  expectedUnitToman?: number;
}

interface ShippingDetailsInput {
  fullName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  deliveryNote: string;
  saveAddress?: boolean;
}

export interface OrderInput {
  id: string;
  addressId?: string;
  shipping?: ShippingDetailsInput;
  items: OrderLineInput[];
}

export interface Order {
  id: string;
  code: string;
  user_id: string | null;
  customer_email: string;
  full_name: string;
  phone: string;
  province: string;
  city: string;
  postal_code: string;
  address: string;
  delivery_note: string;
  total_toman: string;
  status: OrderStatus;
  tracking_code: string;
  admin_note: string;
  quote_confirmed_at: Date | null;
  payment_link_sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface OrderItem {
  product_id: string;
  title: string;
  store_name: string;
  source_url: string | null;
  quantity: number;
  unit_toman: string;
  source_price: string | null;
  source_currency: SourceCurrency | null;
}

export interface OrderPaymentSummary {
  state: string;
  sandbox: boolean;
  track_id: string | null;
  bank_ref: string | null;
  amount_rial: string;
}

export function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

export function hashPaymentToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function isValidPaymentToken(rawToken: unknown): rawToken is string {
  return typeof rawToken === "string" && /^[a-f0-9]{64}$/i.test(rawToken);
}

export function orderInput(value: unknown): OrderInput | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const stringValue = (key: string) => (typeof input[key] === "string" ? (input[key] as string).trim() : "");
  const id = stringValue("id");
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id)) return null;
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 30) return null;

  const items: OrderLineInput[] = [];
  for (const raw of input.items) {
    if (!raw || typeof raw !== "object") return null;
    const {
      productId,
      quantity,
      expectedSourcePrice,
      expectedSourceCurrency,
      expectedUnitToman,
    } = raw as Record<string, unknown>;
    if (
      typeof productId !== "string" ||
      !/^[a-f0-9]{20}$/.test(productId) ||
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 10 ||
      items.some((item) => item.productId === productId)
    ) {
      return null;
    }

    const hasSourcePrice =
      typeof expectedSourcePrice === "number" &&
      Number.isFinite(expectedSourcePrice) &&
      expectedSourcePrice > 0 &&
      expectedSourcePrice <= 10_000_000 &&
      typeof expectedSourceCurrency === "string" &&
      VALID_CURRENCIES.has(expectedSourceCurrency as SourceCurrency);

    const hasUnitToman =
      typeof expectedUnitToman === "number" &&
      Number.isSafeInteger(expectedUnitToman) &&
      expectedUnitToman >= 1;

    if (!hasSourcePrice && !hasUnitToman) {
      return null;
    }

    items.push({
      productId,
      quantity,
      ...(hasSourcePrice
        ? {
            expectedSourcePrice: Math.round((expectedSourcePrice as number) * 100) / 100,
            expectedSourceCurrency: expectedSourceCurrency as SourceCurrency,
          }
        : {}),
      ...(hasUnitToman ? { expectedUnitToman: expectedUnitToman as number } : {}),
    });
  }
  items.sort((a, b) => a.productId.localeCompare(b.productId));

  const addressId = stringValue("addressId");
  if (addressId) {
    if (!/^[\da-f]{8}-[\da-f]{4}-[1-5][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(addressId)) {
      return null;
    }
    return { id, addressId, items };
  }

  const fullName = stringValue("fullName");
  const phone = normalizeDigits(stringValue("phone"));
  const province = stringValue("province");
  const city = stringValue("city");
  const postalCode = normalizeDigits(stringValue("postalCode")).replace(/[\s-]/g, "");
  const address = stringValue("address");
  const deliveryNote = stringValue("deliveryNote");
  const saveAddress = input.saveAddress === true;

  if (
    fullName.length < 3 ||
    fullName.length > 100 ||
    !/^09\d{9}$/.test(phone) ||
    province.length < 2 ||
    province.length > 60 ||
    city.length < 2 ||
    city.length > 80 ||
    !/^\d{10}$/.test(postalCode) ||
    address.length < 8 ||
    address.length > 600 ||
    deliveryNote.length > 300
  ) {
    return null;
  }

  return {
    id,
    shipping: { fullName, phone, province, city, postalCode, address, deliveryNote, saveAddress },
    items,
  };
}

export async function createOrder(input: OrderInput, user: { id: string; email: string }) {
  const fingerprint = createHash("sha256").update(JSON.stringify({ ...input, userId: user.id })).digest("hex");
  const result = await transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", ["order:" + input.id]);
    const existing = (
      await client.query<{ code: string; request_hash: string; total_toman: string; user_id: string | null }>(
        "SELECT code, request_hash, total_toman, user_id FROM orders WHERE id = $1",
        [input.id]
      )
    ).rows[0];
    if (existing) {
      if (existing.user_id !== user.id || existing.request_hash !== fingerprint) {
        return { kind: "duplicate" as const };
      }
      const { rows: existingItems } = await client.query<{
        quantity: number;
        source_price: string | null;
        source_currency: SourceCurrency | null;
      }>(
        "SELECT quantity, source_price, source_currency FROM order_items WHERE order_id = $1",
        [input.id]
      );
      const sourceTotals = sumByCurrency(
        existingItems.flatMap((row) =>
          row.source_price != null && row.source_currency
            ? [{ amount: Number(row.source_price), currency: row.source_currency, quantity: row.quantity }]
            : []
        )
      );
      return {
        kind: "ok" as const,
        code: existing.code,
        totalToman: Number(existing.total_toman),
        sourceTotals,
        created: false,
        fullName: "",
      };
    }

    let shipping: ShippingDetailsInput | null = input.shipping ?? null;
    if (input.addressId) {
      const { rows: addrRows } = await client.query<{
        recipient_name: string;
        phone: string;
        province: string;
        city: string;
        postal_code: string;
        address: string;
        delivery_note: string;
      }>(
        "SELECT recipient_name, phone, province, city, postal_code, address, delivery_note FROM user_addresses WHERE id = $1 AND user_id = $2",
        [input.addressId, user.id]
      );
      const saved = addrRows[0];
      if (!saved) return { kind: "invalid_address" as const };
      shipping = {
        fullName: saved.recipient_name,
        phone: saved.phone,
        province: saved.province,
        city: saved.city,
        postalCode: saved.postal_code,
        address: saved.address,
        deliveryNote: saved.delivery_note,
      };
    }
    if (!shipping) return { kind: "invalid_address" as const };

    const { rows } = await client.query<ProductRow>(
      `SELECT id, snapshot, observed_at, manual_price, manual_min_weeks, manual_max_weeks, info
       FROM products WHERE archived_at IS NULL AND id = ANY($1::text[]) ORDER BY id FOR SHARE`,
      [input.items.map((item) => item.productId)]
    );
    const profile = await pricingProfile(client, true);
    const products = new Map(rows.map((row) => [row.id, withOfferPrice(row, profile)]));
    const prices: {
      productId: string;
      sourcePrice: number | null;
      sourceCurrency: SourceCurrency | null;
      unitToman: number | null;
    }[] = [];
    for (const item of input.items) {
      const product = products.get(item.productId);
      if (!product || !canOrder(product)) {
        prices.push({ productId: item.productId, sourcePrice: null, sourceCurrency: null, unitToman: null });
      } else if (product.sourcePriceAmount > 0 && product.sourcePriceCurrency) {
        if (
          item.expectedSourceCurrency !== product.sourcePriceCurrency ||
          Math.round((item.expectedSourcePrice ?? 0) * 100) !== Math.round(product.sourcePriceAmount * 100)
        ) {
          prices.push({
            productId: item.productId,
            sourcePrice: product.sourcePriceAmount,
            sourceCurrency: product.sourcePriceCurrency,
            unitToman: null,
          });
        }
      } else if (item.expectedUnitToman !== product.priceToman) {
        prices.push({ productId: item.productId, sourcePrice: null, sourceCurrency: null, unitToman: product.priceToman });
      }
    }
    if (prices.length) return { kind: "changed" as const, prices };

    const code = "CMP-" + randomBytes(6).toString("hex").toUpperCase();
    const orderLines = input.items.map((item) => {
      const product = products.get(item.productId)!;
      if (product.sourcePriceAmount > 0 && product.sourcePriceCurrency) {
        return {
          item,
          product,
          sourcePrice: product.sourcePriceAmount,
          sourceCurrency: product.sourcePriceCurrency,
          unitToman: 0,
        };
      }
      return {
        item,
        product,
        sourcePrice: null,
        sourceCurrency: null,
        unitToman: product.priceToman,
      };
    });

    const allManualToman = orderLines.every((line) => line.unitToman > 0);
    const totalToman = allManualToman
      ? orderLines.reduce((sum, line) => sum + line.unitToman * line.item.quantity, 0)
      : 0;
    if (totalToman > 0 && !Number.isSafeInteger(totalToman * 10)) {
      throw new Error("Order amount is outside supported bounds");
    }
    const sourceTotals: CurrencyTotal[] = sumByCurrency(
      orderLines.flatMap((line) =>
        line.sourcePrice && line.sourceCurrency
          ? [{ amount: line.sourcePrice, currency: line.sourceCurrency, quantity: line.item.quantity }]
          : []
      )
    );

    await client.query(`
      INSERT INTO orders (id, code, request_hash, user_id, customer_email, full_name, phone, province, city, postal_code, address, delivery_note, total_toman)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    `, [
      input.id,
      code,
      fingerprint,
      user.id,
      user.email,
      shipping.fullName,
      shipping.phone,
      shipping.province,
      shipping.city,
      shipping.postalCode,
      shipping.address,
      shipping.deliveryNote,
      totalToman,
    ]);

    for (const line of orderLines) {
      await client.query(`
        INSERT INTO order_items (order_id, product_id, title, store_name, source_url, quantity, unit_toman, source_price, source_currency)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `, [
        input.id,
        line.item.productId,
        line.product.titleFa ?? line.product.title,
        line.product.storeName,
        line.product.sourceUrl,
        line.item.quantity,
        line.unitToman,
        line.sourcePrice,
        line.sourceCurrency,
      ]);
    }

    if (shipping.saveAddress) {
      const { rows: countRows } = await client.query<{ count: string }>(
        "SELECT count(*) FROM user_addresses WHERE user_id = $1",
        [user.id]
      );
      const existingCount = Number(countRows[0]?.count ?? 0);
      if (existingCount < 10) {
        await client.query(`
          INSERT INTO user_addresses (id, user_id, label, recipient_name, phone, province, city, postal_code, address, delivery_note, is_default)
          VALUES ($1, $2, '', $3, $4, $5, $6, $7, $8, $9, $10)
        `, [
          randomUUID(),
          user.id,
          shipping.fullName,
          shipping.phone,
          shipping.province,
          shipping.city,
          shipping.postalCode,
          shipping.address,
          shipping.deliveryNote,
          existingCount === 0,
        ]);
      }
    }

    await client.query(
      "UPDATE users SET phone = CASE WHEN phone = '' THEN $2 ELSE phone END, updated_at = now() WHERE id = $1",
      [user.id, shipping.phone]
    );

    return { kind: "ok" as const, code, totalToman, sourceTotals, created: true, fullName: shipping.fullName };
  });

  if (result.kind === "ok" && result.created) {
    void sendOrderReceivedEmail({
      to: user.email,
      fullName: result.fullName,
      orderCode: result.code,
      totalToman: result.totalToman,
      sourceTotals: result.sourceTotals,
    });
  }

  return result;
}

export async function listOrders(status: string, search: string, page: number) {
  const { rows } = await (await database()).query<Order>(`
    SELECT * FROM orders WHERE ($1 = '' OR status = $1)
      AND ($2 = '' OR position(lower($2) in lower(code)) > 0 OR position($2 in phone) > 0
        OR position(lower($2) in lower(full_name)) > 0 OR position(lower($2) in lower(customer_email)) > 0)
    ORDER BY created_at DESC, id LIMIT 41 OFFSET $3
  `, [status, search, (page - 1) * 40]);
  return rows;
}

export async function orderById(id: string) {
  if (!/^[\da-f-]{36}$/i.test(id)) return null;
  const db = await database();
  const { rows: [order] } = await db.query<Order>("SELECT * FROM orders WHERE id::text = $1", [id]);
  if (!order) return null;
  const { rows: items } = await db.query<OrderItem>(
    "SELECT product_id, title, store_name, source_url, quantity, unit_toman, source_price, source_currency FROM order_items WHERE order_id = $1 ORDER BY title",
    [id]
  );
  const { rows: payments } = await db.query<OrderPaymentSummary>(
    "SELECT state, sandbox, track_id, bank_ref, amount_rial FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 10",
    [id]
  );
  return { order, items, payments };
}

export async function listUserOrders(userId: string) {
  const db = await database();
  const { rows: orders } = await db.query<Order>(
    "SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
    [userId]
  );
  if (!orders.length) return [];
  const orderIds = orders.map((o) => o.id);
  const [{ rows: items }, { rows: payments }] = await Promise.all([
    db.query<OrderItem & { order_id: string }>(
      "SELECT order_id, product_id, title, store_name, source_url, quantity, unit_toman, source_price, source_currency FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY title",
      [orderIds]
    ),
    db.query<OrderPaymentSummary & { order_id: string }>(
      "SELECT order_id, state, sandbox, track_id, bank_ref, amount_rial FROM payments WHERE order_id = ANY($1::uuid[]) ORDER BY sandbox, created_at DESC",
      [orderIds]
    ),
  ]);
  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of items) {
    itemsByOrder.set(item.order_id, [...(itemsByOrder.get(item.order_id) ?? []), item]);
  }
  const paymentByOrder = new Map<string, OrderPaymentSummary>();
  for (const payment of payments) {
    if (!paymentByOrder.has(payment.order_id)) paymentByOrder.set(payment.order_id, payment);
  }
  return orders.map((order) => ({
    order,
    items: itemsByOrder.get(order.id) ?? [],
    payment: paymentByOrder.get(order.id) ?? null,
  }));
}

export async function createOrderPaymentToken(orderId: string): Promise<string> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashPaymentToken(rawToken);
  await transaction(async (client) => {
    await client.query(
      "UPDATE order_payment_tokens SET revoked_at = now() WHERE order_id = $1 AND revoked_at IS NULL",
      [orderId]
    );
    await client.query(
      "INSERT INTO order_payment_tokens (token_hash, order_id, expires_at) VALUES ($1, $2, $3)",
      [tokenHash, orderId, new Date(Date.now() + PAYMENT_TOKEN_TTL_MS)]
    );
    await client.query(
      "UPDATE orders SET payment_link_sent_at = now(), updated_at = now() WHERE id = $1",
      [orderId]
    );
  });
  return rawToken;
}

export async function revokeOrderPaymentTokens(orderId: string): Promise<void> {
  await (await database()).query(
    "UPDATE order_payment_tokens SET revoked_at = now() WHERE order_id = $1 AND revoked_at IS NULL",
    [orderId]
  );
}

export async function orderByPaymentToken(rawToken: string) {
  if (!isValidPaymentToken(rawToken)) {
    return { state: "not_found" as const };
  }
  const db = await database();
  const { rows } = await db.query<{
    order_id: string;
    expires_at: Date;
    revoked_at: Date | null;
  }>(
    "SELECT order_id, expires_at, revoked_at FROM order_payment_tokens WHERE token_hash = $1",
    [hashPaymentToken(rawToken.toLowerCase())]
  );
  const tokenRow = rows[0];
  if (!tokenRow) return { state: "not_found" as const };

  const detail = await orderById(tokenRow.order_id);
  if (!detail) return { state: "not_found" as const };
  if (tokenRow.revoked_at && detail.order.status !== "paid" && detail.order.status !== "shipped" && detail.order.status !== "delivered") {
    return { state: "revoked" as const, order: detail.order };
  }
  if (tokenRow.expires_at.getTime() <= Date.now() && detail.order.status === "confirmed") {
    return { state: "expired" as const, order: detail.order };
  }
  return {
    state: "valid" as const,
    order: detail.order,
    items: detail.items,
    payment: detail.payments[0] ?? null,
  };
}

export async function issueAndEmailPaymentLink(orderId: string): Promise<{ sent: boolean; reason?: string }> {
  const detail = await orderById(orderId);
  if (!detail || detail.order.status !== "confirmed") {
    return { sent: false, reason: "not_confirmed" };
  }
  if (!detail.order.customer_email) {
    return { sent: false, reason: "no_email" };
  }
  const origin = siteOrigin();
  if (!origin || !isMailerConfigured()) {
    return { sent: false, reason: "mailer_unconfigured" };
  }
  const token = await createOrderPaymentToken(orderId);
  const paymentUrl = `${origin}/pay/${token}`;
  const sent = await sendPaymentLinkEmail({
    to: detail.order.customer_email,
    fullName: detail.order.full_name,
    orderCode: detail.order.code,
    totalToman: Number(detail.order.total_toman),
    paymentUrl,
    items: detail.items.map((item) => ({
      title: item.title,
      quantity: item.quantity,
      unitToman: Number(item.unit_toman),
    })),
  });
  return sent ? { sent: true } : { sent: false, reason: "send_failed" };
}
