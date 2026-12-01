import Link from "next/link";
import { receiptById } from "@/lib/zibal";

export default async function PaymentResult({ searchParams }: { searchParams: Promise<{ receipt?: string }> }) {
  const { receipt } = await searchParams;
  const payment = typeof receipt === "string" ? await receiptById(receipt) : null;
  const message = payment?.state === "verified"
    ? payment.sandbox ? "پرداخت آزمایشی تأیید شد" : "پرداخت تأیید شد"
    : payment?.state === "review" ? "پرداخت نیاز به بررسی دارد"
    : "پرداخت هنوز تأیید نشده است";
  return (
    <section className="mx-auto max-w-lg px-4 py-10">
      <div className="space-y-4 rounded-3xl border border-rule bg-surface p-6">
        <h1 className="text-2xl font-black">{message}</h1>
        {payment && <p className="text-sm">کد سفارش · <bdi>{payment.code}</bdi></p>}
        {payment?.state === "verified" && payment.bank_ref && <p className="text-sm">شمارهٔ مرجع · <bdi>{payment.bank_ref}</bdi></p>}
        <Link href={payment ? "/order-tracking?code=" + payment.code : "/order-tracking"} className="inline-flex rounded-xl bg-pine px-5 py-3 text-sm font-bold text-white">پیگیری سفارش</Link>
      </div>
    </section>
  );
}
