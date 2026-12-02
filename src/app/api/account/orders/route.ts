import { NextResponse } from "next/server";
import { listUserOrders, ORDER_STATUS_LABELS } from "@/lib/orders";
import { currentUser } from "@/lib/user-auth";
import { zibalConfig } from "@/lib/zibal";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "برای مشاهدهٔ سفارش‌ها وارد شوید." }, { status: 401 });
  const rows = await listUserOrders(user.id);
  const gatewayReady = Boolean(zibalConfig());
  const orders = rows.map(({ order, items, payment }) => ({
    id: order.id,
    code: order.code,
    status: order.status,
    statusLabel: ORDER_STATUS_LABELS[order.status],
    totalToman: Number(order.total_toman),
    fullName: order.full_name,
    phone: order.phone,
    province: order.province,
    city: order.city,
    postalCode: order.postal_code,
    address: order.address,
    deliveryNote: order.delivery_note,
    trackingCode: order.tracking_code,
    paymentEnabled: order.status === "confirmed" && gatewayReady && payment?.state !== "review",
    bankRef: payment?.state === "verified" && !payment.sandbox ? payment.bank_ref : null,
    quoteConfirmedAt: order.quote_confirmed_at?.toISOString() ?? null,
    createdAt: order.created_at.toISOString(),
    items: items.map((item) => ({
      productId: item.product_id,
      title: item.title,
      storeName: item.store_name,
      quantity: item.quantity,
      unitToman: Number(item.unit_toman),
      sourcePrice: item.source_price != null ? Number(item.source_price) : null,
      sourceCurrency: item.source_currency ?? null,
    })),
  }));
  return NextResponse.json({ orders }, { headers: { "Cache-Control": "no-store" } });
}
