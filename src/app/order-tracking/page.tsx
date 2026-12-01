import { OrderTracking } from "@/components/OrderTracking";

export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const initialCode = typeof code === "string" && /^CMP-[A-F0-9]{12}$/i.test(code) ? code.toUpperCase() : "";
  return <section className="mx-auto max-w-lg space-y-5 px-4 py-9">
    <h1 className="text-3xl font-black">پیگیری و پرداخت سفارش</h1>
    <OrderTracking initialCode={initialCode} />
  </section>;
}
