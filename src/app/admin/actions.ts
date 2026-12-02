"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { loginAdmin, logoutAdmin, requireAdmin } from "@/lib/admin-auth";
import { database, transaction } from "@/lib/db";
import { issueAndEmailPaymentLink, NEXT_ORDER_STATUSES, normalizeDigits, revokeOrderPaymentTokens, type OrderStatus } from "@/lib/orders";
import { sendProductRequestQuoteEmail } from "@/lib/mailer";
import { PRODUCT_REQUEST_STATUS_LABELS, updateProductRequest, type ProductRequestStatus } from "@/lib/product-requests";
import { navasanRates, pricingProfile, storePricingProfile } from "@/lib/pricing-profile";

function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function signIn(data: FormData) {
  const password = data.get("password");
  let success = false;
  try {
    success = typeof password === "string" && await loginAdmin(field(data, "username"), password);
  } catch {
    console.error("[Campiq] Admin login database is unavailable.");
  }
  redirect(success ? "/admin" : "/admin/login?error=1");
}

export async function signOut() {
  await logoutAdmin();
  redirect("/admin/login");
}

export async function savePrice(data: FormData) {
  await requireAdmin();
  const id = field(data, "id");
  const q = field(data, "q").slice(0, 100);
  const returnTo = "/admin?view=pricing&q=" + encodeURIComponent(q);
  const price = normalizeDigits(field(data, "price")).replace(/[,،٬]/g, "");
  const min = normalizeDigits(field(data, "minWeeks"));
  const max = normalizeDigits(field(data, "maxWeeks"));
  if (!/^[a-f0-9]{20}$/.test(id) || (price && !/^[1-9]\d{0,11}$/.test(price)) ||
      Boolean(min) !== Boolean(max) || (!price && min) ||
      (min && (!/^\d{1,2}$/.test(min) || !/^\d{1,2}$/.test(max) ||
        Number(min) < 1 || Number(max) > 26 || Number(max) < Number(min)))) {
    redirect(returnTo + "&error=1");
  }
  const { rowCount } = await (await database()).query(`
    UPDATE products SET manual_price = $1, manual_min_weeks = $2, manual_max_weeks = $3 WHERE id = $4 AND archived_at IS NULL
  `, [price || null, min || null, max || null, id]);
  revalidatePath("/product/" + id);
  redirect(returnTo + (rowCount ? "&saved=1" : "&error=1"));
}

export async function saveOrder(data: FormData) {
  await requireAdmin();
  const id = field(data, "id");
  const old = field(data, "oldStatus") as OrderStatus;
  const status = field(data, "status") as OrderStatus;
  const tracking = field(data, "tracking");
  const note = field(data, "note");
  if (!/^[\da-f-]{36}$/i.test(id)) redirect("/admin");
  const url = "/admin/orders/" + id;
  if (!Object.hasOwn(NEXT_ORDER_STATUSES, old) ||
      (status !== old && !NEXT_ORDER_STATUSES[old].includes(status)) ||
      tracking.length > 120 || note.length > 1600) redirect(url + "?error=1");
  const rowCount = await transaction(async (client) => {
    const { rows } = await client.query<{ status: OrderStatus }>("SELECT status FROM orders WHERE id::text = $1 FOR UPDATE", [id]);
    if (rows[0]?.status !== old) return 0;
    const confirmedNow = old === "pending" && status === "confirmed";
    return (await client.query(`
      UPDATE orders SET status = $1, tracking_code = $2, admin_note = $3,
        quote_confirmed_at = CASE WHEN $5 THEN now() ELSE quote_confirmed_at END,
        updated_at = now()
      WHERE id::text = $4
        AND (NOT $5 OR (total_toman > 0 AND NOT EXISTS (
          SELECT 1 FROM order_items WHERE order_id = orders.id AND unit_toman <= 0
        )))
        AND ($1 <> 'cancelled' OR NOT EXISTS (
        SELECT 1 FROM payments WHERE order_id = orders.id AND NOT sandbox AND state IN ('creating','pending','verified','review')
      ))
    `, [status, tracking, note, id, confirmedNow])).rowCount;
  });
  if (!rowCount) redirect(url + "?error=1");
  if (status === "cancelled") {
    await revokeOrderPaymentTokens(id);
    redirect(url + "?saved=1");
  }
  if (old === "pending" && status === "confirmed") {
    const mail = await issueAndEmailPaymentLink(id);
    redirect(url + (mail.sent ? "?confirmed=1" : "?confirmed=1&mailError=1"));
  }
  redirect(url + "?saved=1");
}

export async function confirmOrderAndSendPaymentLink(data: FormData) {
  await requireAdmin();
  const id = field(data, "id");
  if (!/^[\da-f-]{36}$/i.test(id)) redirect("/admin");
  const destination = "/admin/orders/" + id;
  const confirmed = await transaction(async (client) => {
    const { rows: [order] } = await client.query<{ status: OrderStatus }>(
      "SELECT status FROM orders WHERE id::text = $1 FOR UPDATE",
      [id]
    );
    if (order?.status !== "pending") return false;
    const { rows } = await client.query<{ product_id: string; quantity: number }>(
      "SELECT product_id, quantity FROM order_items WHERE order_id = $1",
      [id]
    );
    if (!rows.length) return false;
    const prices: { productId: string; unit: number }[] = [];
    let total = 0;
    for (const item of rows) {
      const raw = normalizeDigits(field(data, "quote-" + item.product_id)).replace(/[,،٬]/g, "");
      if (!/^[1-9]\d{0,11}$/.test(raw)) return false;
      const unit = Number(raw);
      prices.push({ productId: item.product_id, unit });
      total += unit * item.quantity;
    }
    if (!Number.isSafeInteger(total * 10)) return false;
    for (const price of prices) {
      await client.query(
        "UPDATE order_items SET unit_toman = $1 WHERE order_id = $2 AND product_id = $3",
        [price.unit, id, price.productId]
      );
    }
    await client.query(
      "UPDATE orders SET total_toman = $1, status = 'confirmed', quote_confirmed_at = now(), updated_at = now() WHERE id = $2",
      [total, id]
    );
    return true;
  });
  if (!confirmed) redirect(destination + "?error=1");
  const mail = await issueAndEmailPaymentLink(id);
  redirect(destination + (mail.sent ? "?confirmed=1" : "?confirmed=1&mailError=1"));
}

export async function resendOrderPaymentLink(data: FormData) {
  await requireAdmin();
  const id = field(data, "id");
  if (!/^[\da-f-]{36}$/i.test(id)) redirect("/admin");
  const mail = await issueAndEmailPaymentLink(id);
  redirect("/admin/orders/" + id + (mail.sent ? "?mailSent=1" : "?mailError=1"));
}

export async function reviseOrderQuote(data: FormData) {
  await requireAdmin();
  const id = field(data, "id");
  if (!/^[\da-f-]{36}$/i.test(id)) redirect("/admin");
  const destination = "/admin/orders/" + id;
  const status = await transaction(async (client) => {
    const { rows: [order] } = await client.query<{ status: OrderStatus }>("SELECT status FROM orders WHERE id::text = $1 FOR UPDATE", [id]);
    if (order?.status !== "pending") return false;
    const { rows } = await client.query<{ product_id: string; quantity: number }>("SELECT product_id, quantity FROM order_items WHERE order_id = $1", [id]);
    if (!rows.length) return false;
    const prices: { productId: string; unit: number }[] = [];
    let total = 0;
    for (const item of rows) {
      const raw = normalizeDigits(field(data, "quote-" + item.product_id)).replace(/[,،٬]/g, "");
      if (!/^[1-9]\d{0,11}$/.test(raw)) return false;
      const unit = Number(raw);
      prices.push({ productId: item.product_id, unit });
      total += unit * item.quantity;
    }
    if (!Number.isSafeInteger(total * 10)) return false;
    for (const price of prices) {
      await client.query("UPDATE order_items SET unit_toman = $1 WHERE order_id = $2 AND product_id = $3", [price.unit, id, price.productId]);
    }
    await client.query("UPDATE orders SET total_toman = $1, updated_at = now() WHERE id = $2", [total, id]);
    return true;
  });
  redirect(destination + (status ? "?saved=1" : "?error=1"));
}

export async function savePricingProfile(data: FormData) {
  await requireAdmin();
  const url = "/admin/settings";
  const read = (key: string, min: number, max: number, optional = false) => {
    const raw = normalizeDigits(field(data, key)).replace(/[,،٬]/g, "").replace("٫", ".");
    if (!raw && optional) return 0;
    if (!/^\d{1,12}(?:\.\d{1,4})?$/.test(raw)) throw new Error("Invalid numeric value");
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error("Numeric value out of range");
    return n;
  };
  let valid = false;
  try {
    const previous = await pricingProfile();
    const rates = {
      AED: read("AED", 1, 50_000_000), USD: read("USD", 1, 50_000_000),
      GBP: read("GBP", 0, 50_000_000, true), EUR: read("EUR", 0, 50_000_000, true),
    };
    const sameRates = Object.keys(rates).every((key) => rates[key as keyof typeof rates] === previous.rates[key as keyof typeof rates]);
    await storePricingProfile({
      rates,
      margin: read("margin", 0, 500),
      roundTo: Math.round(read("roundTo", 1, 1_000_000_000)),
      ratesUpdatedAt: sameRates && previous.ratesUpdatedAt ? previous.ratesUpdatedAt : new Date().toISOString(),
      rateSource: sameRates && previous.ratesUpdatedAt ? previous.rateSource : "manual",
    });
    valid = true;
  } catch { /* Invalid input or database unavailable. */ }
  redirect(url + (valid ? "?saved=1" : "?error=1"));
}

export async function refreshExchangeRates() {
  await requireAdmin();
  let success = false;
  try {
    const rates = await navasanRates();
    await storePricingProfile({ ...(await pricingProfile()), ...rates });
    success = true;
  } catch { /* Keep saved rates when the provider is unavailable. */ }
  redirect("/admin/settings" + (success ? "?saved=1" : "?ratesError=1"));
}

export async function saveProductRequest(data: FormData) {
  await requireAdmin();
  const id = field(data, "id");
  const q = field(data, "q").slice(0, 100);
  const filterStatus = field(data, "filterStatus");
  const status = field(data, "status") as ProductRequestStatus;
  const quotedRaw = normalizeDigits(field(data, "quotedToman")).replace(/[,،٬]/g, "");
  const estimatedDelivery = field(data, "estimatedDelivery");
  const adminNote = field(data, "adminNote");
  const notify = field(data, "notify") === "1";

  const backParams = new URLSearchParams({ view: "requests" });
  if (q) backParams.set("q", q);
  if (filterStatus && Object.hasOwn(PRODUCT_REQUEST_STATUS_LABELS, filterStatus)) {
    backParams.set("status", filterStatus);
  }
  const returnTo = "/admin?" + backParams.toString();

  if (
    !/^[\da-f-]{36}$/i.test(id) ||
    !Object.hasOwn(PRODUCT_REQUEST_STATUS_LABELS, status) ||
    (quotedRaw && !/^[1-9]\d{0,11}$/.test(quotedRaw)) ||
    estimatedDelivery.length > 120 ||
    adminNote.length > 1000
  ) {
    redirect(returnTo + "&error=1");
  }

  const quotedToman = quotedRaw ? Number(quotedRaw) : null;
  if (quotedToman !== null && !Number.isSafeInteger(quotedToman * 10)) {
    redirect(returnTo + "&error=1");
  }

  const updated = await updateProductRequest({
    id,
    status,
    quotedToman,
    estimatedDelivery,
    adminNote,
  });
  if (!updated) {
    redirect(returnTo + "&error=1");
  }

  if (notify) {
    if (!updated.email) {
      redirect(returnTo + "&mailError=1");
    }
    const sent = await sendProductRequestQuoteEmail({
      to: updated.email,
      fullName: updated.full_name,
      requestCode: updated.code,
      productUrl: updated.product_url,
      quotedToman: updated.quoted_toman ? Number(updated.quoted_toman) : null,
      estimatedDelivery: updated.estimated_delivery,
      adminNote: updated.admin_note,
    });
    redirect(returnTo + (sent ? "&mailSent=1" : "&mailError=1"));
  }

  redirect(returnTo + "&saved=1");
}
