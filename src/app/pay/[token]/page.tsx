import type { Metadata } from "next";
import Link from "next/link";
import { orderByPaymentToken, ORDER_STATUS_LABELS } from "@/lib/orders";
import { zibalConfig } from "@/lib/zibal";
import { formatCurrencyTotals, formatSourcePrice, formatToman, sumByCurrency, toPersianDigits } from "@/lib/format";
import { TokenPaymentClient } from "@/components/pay/TokenPaymentClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "فاکتور نهایی و پرداخت آنلاین | کمپیک",
  robots: { index: false, follow: false },
};

export default async function TokenPaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await orderByPaymentToken(token);

  if (result.state === "not_found") {
    return (
      <section className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-3xl border border-rule bg-surface p-6 sm:p-8 space-y-4 text-center">
          <h1 className="text-2xl font-black text-ink">لینک پرداخت معتبر نیست</h1>
          <p className="text-sm text-muted">
            این لینک پرداخت وجود ندارد یا نادرست وارد شده است. برای بررسی سفارش خود می‌توانید وارد حساب کاربری شوید.
          </p>
          <Link href="/account" className="inline-flex h-11 items-center rounded-xl bg-pine px-6 text-sm font-bold text-white">
            ورود به حساب کاربری
          </Link>
        </div>
      </section>
    );
  }

  if (result.state === "expired" || result.state === "revoked") {
    return (
      <section className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-3xl border border-rule bg-surface p-6 sm:p-8 space-y-4 text-center">
          <h1 className="text-2xl font-black text-ink">
            {result.state === "expired" ? "مهلت این لینک پرداخت تمام شده است" : "این لینک پرداخت منقضی شده است"}
          </h1>
          <p className="text-sm text-muted">
            سفارش <bdi dir="ltr" className="font-bold text-ink">{result.order.code}</bdi> — لطفاً از حساب کاربری خود وضعیت سفارش را بررسی کنید یا از پشتیبانی لینک جدید بخواهید.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/account" className="inline-flex h-11 items-center rounded-xl bg-pine px-6 text-sm font-bold text-white">
              حساب کاربری
            </Link>
            <Link href={"/order-tracking?code=" + encodeURIComponent(result.order.code)} className="inline-flex h-11 items-center rounded-xl border border-rule px-6 text-sm font-semibold text-ink">
              پیگیری سفارش
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const { order, items, payment } = result;
  const isPending = order.status === "pending" || Number(order.total_toman) <= 0;
  const isPaid = order.status === "paid" || order.status === "shipped" || order.status === "delivered";
  const isCancelled = order.status === "cancelled";
  const gatewayReady = Boolean(zibalConfig());
  const paymentEnabled = order.status === "confirmed" && Number(order.total_toman) > 0 && gatewayReady && payment?.state !== "review";
  const sourceTotals = sumByCurrency(
    items.flatMap((item) =>
      item.source_price != null && item.source_currency
        ? [{ amount: Number(item.source_price), currency: item.source_currency, quantity: item.quantity }]
        : []
    )
  );

  return (
    <section className="mx-auto max-w-2xl px-4 py-10 space-y-5">
      <div className="rounded-3xl border border-rule bg-surface p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
          <div>
            <h1 className="text-2xl font-black text-ink">فاکتور نهایی سفارش</h1>
            <p className="text-sm text-muted mt-1">
              کد سفارش: <bdi dir="ltr" className="font-bold text-ink">{order.code}</bdi>
            </p>
          </div>
          <span className="rounded-full bg-stage border border-rule px-3.5 py-1 text-xs font-bold text-ink">
            {ORDER_STATUS_LABELS[order.status]}
          </span>
        </div>

        <div className="rounded-2xl bg-canvas p-4 text-sm space-y-1">
          <p className="font-bold text-ink">تحویل‌گیرنده: {order.full_name}</p>
          <p className="text-xs text-muted">
            مقصد: {order.province ? `${order.province}، ${order.city}` : order.city}
          </p>
        </div>

        <ul className="divide-y divide-rule text-sm">
          {items.map((item) => (
            <li key={item.product_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-bold text-ink"><bdi>{item.title}</bdi></p>
                <p className="text-xs text-muted"><bdi>{item.store_name}</bdi></p>
              </div>
              <span className="font-bold text-ink">
                {isPending && item.source_price != null && item.source_currency ? (
                  <>
                    {toPersianDigits(item.quantity)} ×{" "}
                    <bdi dir="ltr">{formatSourcePrice(Number(item.source_price), item.source_currency)}</bdi>
                  </>
                ) : Number(item.unit_toman) > 0 ? (
                  `${toPersianDigits(item.quantity)} × ${formatToman(Number(item.unit_toman))}`
                ) : (
                  `${toPersianDigits(item.quantity)} عدد`
                )}
              </span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-rule pt-4">
          {isPending ? (
            <>
              <span className="text-sm font-bold text-muted">مبلغ سایت مرجع:</span>
              <span className="text-xl font-black text-ink">
                {sourceTotals.length > 0 ? (
                  <bdi dir="ltr">{formatCurrencyTotals(sourceTotals)}</bdi>
                ) : (
                  "در انتظار قیمت‌گذاری"
                )}
              </span>
            </>
          ) : (
            <>
              <span className="text-sm font-bold text-muted">مبلغ نهایی قابل پرداخت:</span>
              <span className="text-xl font-black text-ink">{formatToman(Number(order.total_toman))}</span>
            </>
          )}
        </div>

        {isPaid ? (
          <div className="rounded-2xl border border-verified/40 bg-verified/10 p-4 space-y-2 text-sm">
            <p className="font-bold text-verified">پرداخت این سفارش با موفقیت ثبت شده است.</p>
            {payment?.state === "verified" && !payment.sandbox && payment.bank_ref && (
              <p className="text-xs text-ink">شماره مرجع بانکی: <bdi dir="ltr">{payment.bank_ref}</bdi></p>
            )}
            <Link href="/account" className="inline-flex text-xs font-bold text-pine hover:underline">
              مشاهده سفارش در حساب کاربری ←
            </Link>
          </div>
        ) : isCancelled ? (
          <p className="rounded-2xl bg-stage p-4 text-sm text-muted">
            این سفارش لغو شده است و امکان پرداخت ندارد.
          </p>
        ) : order.status === "pending" ? (
          <p className="rounded-2xl bg-stage p-4 text-sm text-muted">
            این سفارش هنوز در انتظار تأیید قیمت نهایی توسط مدیریت است.
          </p>
        ) : payment?.state === "review" ? (
          <p className="rounded-2xl bg-stage p-4 text-sm text-ember">
            پرداخت قبلی این سفارش نیازمند بررسی پشتیبانی است. لطفاً با پشتیبانی تماس بگیرید.
          </p>
        ) : (
          <TokenPaymentClient token={token} paymentEnabled={paymentEnabled} />
        )}
      </div>
    </section>
  );
}
