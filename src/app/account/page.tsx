import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listUserAddresses } from "@/lib/addresses";
import { listUserOrders, ORDER_STATUS_LABELS } from "@/lib/orders";
import { currentUser } from "@/lib/user-auth";
import { zibalConfig } from "@/lib/zibal";
import { AccountClient, type AccountOrderView } from "@/components/account/AccountClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "حساب کاربری و سفارش‌ها | کمپیک",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const user = await currentUser();
  if (!user) {
    redirect("/auth?next=/account");
  }

  const [rawOrders, addresses] = await Promise.all([
    listUserOrders(user.id),
    listUserAddresses(user.id),
  ]);
  const gatewayReady = Boolean(zibalConfig());
  const orders: AccountOrderView[] = rawOrders.map(({ order, items, payment }) => ({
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

  return <AccountClient user={user} initialOrders={orders} initialAddresses={addresses} />;
}
