import { randomUUID } from "node:crypto";
import type { SourceCurrency } from "@/types/product";
import { database, transaction } from "./db";
import { sumByCurrency } from "./format";
import { sendPaymentConfirmedEmail } from "./mailer";
import {
  hashPaymentToken,
  isValidPaymentToken,
  normalizeDigits,
  ORDER_STATUS_LABELS,
  type Order,
  type OrderStatus,
} from "./orders";

type PaymentState = "creating" | "pending" | "verified" | "failed" | "review";
interface Payment {
  id: string;
  order_id: string;
  amount_rial: string;
  sandbox: boolean;
  state: PaymentState;
  track_id: string | null;
  bank_ref: string | null;
  verify_attempts: number;
  created_at: Date;
}

const endpoint = "https://gateway.zibal.ir";

export function zibalConfig() {
  const merchant = process.env.ZIBAL_MERCHANT?.trim();
  const publicUrl = process.env.CAMPIQ_SITE_URL?.trim();
  if (!merchant || !publicUrl) return null;
  try {
    const url = new URL(publicUrl);
    const sandbox = merchant === "zibal";
    if (
      (url.protocol !== "https:" &&
        !(sandbox && ["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol === "http:")) ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return { merchant, sandbox, origin: url.origin };
  } catch {
    return null;
  }
}

interface GatewayReply {
  result?: number;
  status?: number;
  trackId?: number | string;
  amount?: number | string;
  refNumber?: number | string;
  orderId?: string;
}
export type Gateway = (operation: "request" | "verify" | "inquiry", body: object) => Promise<GatewayReply>;

async function gateway(operation: Parameters<Gateway>[0], body: object): Promise<GatewayReply> {
  const response = await fetch(endpoint + "/v1/" + operation, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Payment gateway unavailable");
  return (await response.json()) as GatewayReply;
}

export function trackingFields(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const code = typeof input.code === "string" ? normalizeDigits(input.code.trim()).toUpperCase() : "";
  const phone = typeof input.phone === "string" ? normalizeDigits(input.phone.trim()) : "";
  return /^CMP-[A-F0-9]{12}$/.test(code) && /^09\d{9}$/.test(phone) ? { code, phone } : null;
}

export async function customerOrder(code: string, phone: string) {
  const db = await database();
  const {
    rows: [order],
  } = await db.query<Pick<Order, "id" | "code" | "total_toman" | "status" | "tracking_code">>(
    "SELECT id, code, total_toman, status, tracking_code FROM orders WHERE code = $1 AND phone = $2",
    [code, phone]
  );
  if (!order) return null;
  const [{ rows: [payment] }, { rows: itemRows }] = await Promise.all([
    db.query<Pick<Payment, "state" | "bank_ref" | "sandbox">>(
      "SELECT state, bank_ref, sandbox FROM payments WHERE order_id = $1 ORDER BY sandbox, created_at DESC LIMIT 1",
      [order.id]
    ),
    db.query<{ quantity: number; source_price: string | null; source_currency: SourceCurrency | null }>(
      "SELECT quantity, source_price, source_currency FROM order_items WHERE order_id = $1",
      [order.id]
    ),
  ]);
  const sourceTotals = sumByCurrency(
    itemRows.flatMap((row) =>
      row.source_price != null && row.source_currency
        ? [{ amount: Number(row.source_price), currency: row.source_currency, quantity: row.quantity }]
        : []
    )
  );
  return {
    code: order.code,
    totalToman: Number(order.total_toman),
    sourceTotals,
    status: order.status,
    statusLabel: ORDER_STATUS_LABELS[order.status],
    trackingCode: order.tracking_code,
    paymentEnabled: order.status === "confirmed" && Boolean(zibalConfig()) && payment?.state !== "review",
    bankRef: payment?.state === "verified" && !payment.sandbox ? payment.bank_ref : null,
  };
}

export async function beginZibalPaymentForOrderId(orderId: string, call: Gateway = gateway) {
  const config = zibalConfig();
  if (!config) return { error: "درگاه پرداخت تنظیم نشده است." };
  const reservation = await transaction(async (client) => {
    const {
      rows: [order],
    } = await client.query<Pick<Order, "id" | "code" | "status" | "total_toman">>(
      "SELECT id, code, status, total_toman FROM orders WHERE id = $1 FOR UPDATE",
      [orderId]
    );
    if (!order || order.status !== "confirmed") return { error: "این سفارش آمادهٔ پرداخت نیست." };
    const {
      rows: [active],
    } = await client.query<Payment>(
      `
      SELECT * FROM payments WHERE order_id = $1 AND sandbox = $2
        AND state IN ('creating','pending','verified','review') LIMIT 1
    `,
      [order.id, config.sandbox]
    );
    if (active?.state === "pending" && active.track_id) return { paymentUrl: endpoint + "/start/" + active.track_id };
    if (active?.state === "verified") return { error: "این پرداخت قبلاً تأیید شده است." };
    if (active?.state === "review") return { error: "پرداخت قبلی نیاز به بررسی پشتیبانی دارد." };
    if (active?.state === "creating") {
      if (Date.now() - active.created_at.getTime() < 30_000) return { error: "درگاه در حال آماده‌شدن است. دوباره امتحان کن." };
      await client.query("UPDATE payments SET state = 'failed' WHERE id = $1 AND state = 'creating'", [active.id]);
    }
    const amount = Number(order.total_toman) * 10;
    if (!Number.isSafeInteger(amount) || amount <= 0) return { error: "مبلغ سفارش برای درگاه معتبر نیست." };
    const id = randomUUID();
    await client.query(
      "INSERT INTO payments (id, order_id, amount_rial, sandbox, state) VALUES ($1, $2, $3, $4, 'creating')",
      [id, order.id, amount, config.sandbox]
    );
    return { id, amount, code: order.code };
  });
  if (!reservation.id) return reservation;

  const db = await database();
  try {
    const reply = await call("request", {
      merchant: config.merchant,
      amount: reservation.amount,
      callbackUrl: config.origin + "/api/payments/zibal/callback",
      description: "Campiq order " + reservation.code,
      orderId: reservation.code,
    });
    const track = String(reply.trackId ?? "");
    if (
      Number(reply.result) !== 100 ||
      !/^\d{1,17}$/.test(track) ||
      (typeof reply.trackId === "number" && !Number.isSafeInteger(reply.trackId))
    ) {
      throw new Error("Invalid gateway response");
    }
    const { rowCount } = await db.query(
      "UPDATE payments SET state = 'pending', track_id = $1 WHERE id = $2 AND state = 'creating'",
      [track, reservation.id]
    );
    if (!rowCount) return { error: "درخواست پرداخت منقضی شد. دوباره تلاش کن." };
    return { paymentUrl: endpoint + "/start/" + track };
  } catch {
    await db.query("UPDATE payments SET state = 'failed' WHERE id = $1 AND state = 'creating'", [reservation.id]);
    return { error: "ارتباط با درگاه پرداخت برقرار نشد. دوباره امتحان کن." };
  }
}

export async function beginZibalPayment(code: string, phone: string, call: Gateway = gateway) {
  const {
    rows: [order],
  } = await (await database()).query<Pick<Order, "id" | "status">>(
    "SELECT id, status FROM orders WHERE code = $1 AND phone = $2",
    [code, phone]
  );
  if (!order || order.status !== "confirmed") return { error: "این سفارش آمادهٔ پرداخت نیست." };
  return beginZibalPaymentForOrderId(order.id, call);
}

export async function beginUserZibalPayment(userId: string, orderId: string, call: Gateway = gateway) {
  if (!/^[\da-f-]{36}$/i.test(orderId)) return { error: "سفارش پیدا نشد." };
  const {
    rows: [order],
  } = await (await database()).query<Pick<Order, "id" | "status">>(
    "SELECT id, status FROM orders WHERE id::text = $1 AND user_id = $2",
    [orderId, userId]
  );
  if (!order) return { error: "سفارش پیدا نشد." };
  if (order.status !== "confirmed") return { error: "این سفارش آمادهٔ پرداخت نیست." };
  return beginZibalPaymentForOrderId(order.id, call);
}

export async function beginTokenZibalPayment(rawToken: string, call: Gateway = gateway) {
  if (!isValidPaymentToken(rawToken)) return { error: "لینک پرداخت معتبر نیست." };
  const { rows } = await (await database()).query<{ order_id: string; status: OrderStatus; expires_at: Date; revoked_at: Date | null }>(
    `
    SELECT t.order_id, o.status, t.expires_at, t.revoked_at
    FROM order_payment_tokens t
    JOIN orders o ON o.id = t.order_id
    WHERE t.token_hash = $1
  `,
    [hashPaymentToken(rawToken.toLowerCase())]
  );
  const row = rows[0];
  if (!row) return { error: "لینک پرداخت پیدا نشد." };
  if (row.revoked_at) return { error: "این لینک پرداخت منقضی یا جایگزین شده است." };
  if (row.expires_at.getTime() <= Date.now()) return { error: "مهلت این لینک پرداخت به پایان رسیده است." };
  if (row.status !== "confirmed") return { error: "این سفارش آمادهٔ پرداخت نیست." };
  return beginZibalPaymentForOrderId(row.order_id, call);
}

export async function confirmZibalPayment(track: string, call: Gateway = gateway) {
  if (!/^\d{1,17}$/.test(track)) return null;
  const db = await database();
  const {
    rows: [payment],
  } = await db.query<Payment & { code: string }>(
    "SELECT payments.*, orders.code FROM payments JOIN orders ON orders.id = payments.order_id WHERE track_id = $1",
    [track]
  );
  if (!payment || payment.state !== "pending") return payment?.id ?? null;
  const config = zibalConfig();
  if (!config || config.sandbox !== payment.sandbox) return payment.id;
  try {
    let reply = await call("verify", { merchant: config.merchant, trackId: track });
    const result = Number(reply.result);
    if (result === 201 && (Number(reply.status) !== 1 || reply.amount === undefined)) {
      reply = await call("inquiry", { merchant: config.merchant, trackId: track });
    }
    const verified = [100, 201].includes(Number(reply.result)) && Number(reply.status) === 1;
    const mismatch =
      verified &&
      (Number(reply.amount) !== Number(payment.amount_rial) ||
        Boolean(reply.orderId && reply.orderId !== payment.code));
    if (!verified) {
      if (result === 202) {
        await db.query("UPDATE payments SET gateway_result = 202, verify_after = NULL WHERE id = $1 AND state = 'pending'", [
          payment.id,
        ]);
      } else {
        throw new Error("Verification inconclusive");
      }
      return payment.id;
    }

    let paidNotification: { to: string; fullName: string; orderCode: string; totalToman: number; bankRef: string | null } | null = null;
    await transaction(async (client) => {
      // Always lock the order before its payment to match the initiation lock order.
      const {
        rows: [order],
      } = await client.query<{
        status: OrderStatus;
        total_toman: string;
        customer_email: string;
        full_name: string;
        code: string;
      }>("SELECT status, total_toman, customer_email, full_name, code FROM orders WHERE id = $1 FOR UPDATE", [
        payment.order_id,
      ]);
      const needsReview =
        mismatch ||
        !order ||
        order.status !== "confirmed" ||
        Number(order.total_toman) * 10 !== Number(payment.amount_rial);
      const reference = String(reply.refNumber ?? "");
      const bankRef = /^[a-z\d-]{1,60}$/i.test(reference) ? reference : null;
      const { rowCount } = await client.query(
        `
        UPDATE payments SET state = $1, bank_ref = $2, gateway_result = $3, verified_at = now(), verify_after = NULL
        WHERE id = $4 AND state = 'pending'
      `,
        [needsReview ? "review" : "verified", bankRef, result, payment.id]
      );
      if (rowCount && !needsReview && !payment.sandbox) {
        await client.query("UPDATE orders SET status = 'paid', updated_at = now() WHERE id = $1", [payment.order_id]);
        await client.query(
          "UPDATE order_payment_tokens SET revoked_at = now() WHERE order_id = $1 AND revoked_at IS NULL",
          [payment.order_id]
        );
        if (order?.customer_email) {
          paidNotification = {
            to: order.customer_email,
            fullName: order.full_name,
            orderCode: order.code,
            totalToman: Number(order.total_toman),
            bankRef,
          };
        }
      }
    });
    if (paidNotification) {
      void sendPaymentConfirmedEmail(paidNotification);
    }
  } catch {
    await db.query(
      `
      UPDATE payments SET verify_attempts = verify_attempts + 1,
        verify_after = CASE WHEN verify_attempts < 9 THEN now() + interval '2 minutes' ELSE NULL END
      WHERE id = $1 AND state = 'pending'
    `,
      [payment.id]
    );
  }
  return payment.id;
}

export async function verifyCustomerPayment(code: string, phone: string) {
  const { rows } = await (await database()).query<{ track_id: string }>(
    `
    SELECT track_id FROM payments JOIN orders ON orders.id = payments.order_id
    WHERE orders.code = $1 AND orders.phone = $2 AND payments.state = 'pending' AND payments.track_id IS NOT NULL
    ORDER BY payments.sandbox, payments.created_at DESC LIMIT 1
  `,
    [code, phone]
  );
  return rows[0] ? confirmZibalPayment(rows[0].track_id) : null;
}

export async function verifyUserPayment(userId: string, orderId: string) {
  if (!/^[\da-f-]{36}$/i.test(orderId)) return null;
  const { rows } = await (await database()).query<{ track_id: string }>(
    `
    SELECT p.track_id FROM payments p
    JOIN orders o ON o.id = p.order_id
    WHERE o.id::text = $1 AND o.user_id = $2 AND p.state = 'pending' AND p.track_id IS NOT NULL
    ORDER BY p.sandbox, p.created_at DESC LIMIT 1
  `,
    [orderId, userId]
  );
  return rows[0] ? confirmZibalPayment(rows[0].track_id) : null;
}

export async function verifyTokenPayment(rawToken: string) {
  if (!isValidPaymentToken(rawToken)) return null;
  const { rows } = await (await database()).query<{ track_id: string }>(
    `
    SELECT p.track_id FROM payments p
    JOIN order_payment_tokens t ON t.order_id = p.order_id
    WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND p.state = 'pending' AND p.track_id IS NOT NULL
    ORDER BY p.sandbox, p.created_at DESC LIMIT 1
  `,
    [hashPaymentToken(rawToken.toLowerCase())]
  );
  return rows[0] ? confirmZibalPayment(rows[0].track_id) : null;
}

export async function receiptById(id: string) {
  if (!/^[\da-f-]{36}$/i.test(id)) return null;
  const { rows } = await (await database()).query<Pick<Payment, "state" | "sandbox" | "bank_ref"> & { code: string }>(
    `
    SELECT payments.state, payments.sandbox, payments.bank_ref, orders.code
    FROM payments JOIN orders ON orders.id = payments.order_id WHERE payments.id::text = $1
  `,
    [id]
  );
  return rows[0] ?? null;
}

export async function reconcileZibalPayments() {
  const config = zibalConfig();
  if (!config) return;
  const { rows } = await (await database()).query<{ track_id: string }>(
    `
    UPDATE payments SET verify_after = now() + interval '1 minute'
    WHERE id IN (SELECT id FROM payments WHERE state = 'pending' AND sandbox = $1
      AND verify_after <= now() AND track_id IS NOT NULL ORDER BY verify_after LIMIT 3 FOR UPDATE SKIP LOCKED)
    RETURNING track_id
  `,
    [config.sandbox]
  );
  await Promise.all(rows.map(({ track_id }) => confirmZibalPayment(track_id)));
}
