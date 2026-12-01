import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { orderById, NEXT_ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/lib/orders";
import { formatToman, toPersianDigits } from "@/lib/format";
import { confirmOrderAndSendPaymentLink, resendOrderPaymentLink, reviseOrderQuote, saveOrder } from "../../actions";

function dateTimeLabel(date: Date | null) {
  if (!date) return null;
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(date);
}

export default async function OrderDetails({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string; confirmed?: string; mailSent?: string; mailError?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const detail = await orderById(id);
  if (!detail) notFound();
  const { order, items, payments } = detail;
  const { saved, error, confirmed, mailSent, mailError } = await searchParams;
  const sentLabel = dateTimeLabel(order.payment_link_sent_at);

  return (
    <section className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7">
      <Link href="/admin" className="text-sm font-bold text-ember">بازگشت به سفارش‌ها</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">سفارش <bdi>{order.code}</bdi></h1>
        <span className="rounded-full bg-stage px-3 py-1 text-xs font-bold text-ink">{ORDER_STATUS_LABELS[order.status]}</span>
      </div>

      {confirmed && !mailError && (
        <p role="status" className="rounded-xl border border-verified/40 bg-verified/10 p-3 text-sm font-bold text-verified">
          قیمت نهایی سفارش تأیید شد و لینک پرداخت به ایمیل مشتری ارسال گردید.
        </p>
      )}
      {mailSent && (
        <p role="status" className="rounded-xl border border-verified/40 bg-verified/10 p-3 text-sm font-bold text-verified">
          لینک پرداخت مجدداً به ایمیل مشتری ارسال شد.
        </p>
      )}
      {mailError && (
        <p role="alert" className="rounded-xl border border-ember/40 bg-ember/10 p-3 text-sm font-bold text-ember">
          سفارش تأیید شد اما ارسال ایمیل انجام نشد. تنظیمات ایمیل یا نشانی ایمیل مشتری را بررسی کن.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <article className="space-y-2 rounded-2xl border border-rule bg-surface p-5 text-sm">
          <h2 className="font-bold text-base">اطلاعات گیرنده و ارسال</h2>
          <p><strong>نام گیرنده:</strong> {order.full_name}</p>
          {order.customer_email && <p><strong>ایمیل:</strong> <bdi dir="ltr">{order.customer_email}</bdi></p>}
          <p><strong>تلفن همراه:</strong> <a dir="ltr" href={"tel:" + order.phone}>{toPersianDigits(order.phone)}</a></p>
          <p><strong>مقصد:</strong> {order.province ? `${order.province}، ${order.city}` : order.city}</p>
          {order.postal_code && <p><strong>کد پستی:</strong> <bdi dir="ltr">{toPersianDigits(order.postal_code)}</bdi></p>}
          <p><strong>نشانی:</strong> {order.address}</p>
          {order.delivery_note && <p className="text-muted"><strong>توضیح ارسال:</strong> {order.delivery_note}</p>}
        </article>
        <form action={saveOrder} className="space-y-3 rounded-2xl border border-rule bg-surface p-5">
          <h2 className="font-bold">وضعیت و پیگیری</h2>
          {saved && <p role="status" className="text-sm text-verified">سفارش به‌روز شد.</p>}
          {error && <p role="alert" className="text-sm text-ember">تغییر ثبت نشد. وضعیت تازهٔ سفارش را بررسی کن.</p>}
          <input type="hidden" name="id" value={id} /><input type="hidden" name="oldStatus" value={order.status} />
          <label className="grid gap-1 text-sm">وضعیت<select name="status" defaultValue={order.status} className="rounded-xl border border-rule p-2">
            {[order.status, ...NEXT_ORDER_STATUSES[order.status]].map((status) => <option key={status} value={status}>{ORDER_STATUS_LABELS[status]}</option>)}
          </select></label>
          <label className="grid gap-1 text-sm">کد رهگیری مرسوله<input name="tracking" maxLength={120} defaultValue={order.tracking_code} className="rounded-xl border border-rule p-2" /></label>
          <label className="grid gap-1 text-sm">یادداشت داخلی<textarea name="note" maxLength={1600} defaultValue={order.admin_note} className="rounded-xl border border-rule p-2" /></label>
          <button className="rounded-xl bg-pine px-4 py-2 text-sm font-bold text-white cursor-pointer">ذخیرهٔ تغییرات</button>
        </form>
      </div>

      <article className="rounded-2xl border border-rule bg-surface p-5">
        <h2 className="font-bold">اقلام سفارش</h2>
        <ul className="divide-y divide-rule">
          {items.map((item) => (
            <li key={item.product_id} className="flex flex-wrap justify-between gap-2 py-4 text-sm">
              <div><Link href={"/product/" + item.product_id} className="font-bold hover:underline"><bdi>{item.title}</bdi></Link><p className="text-muted"><bdi>{item.store_name}</bdi></p></div>
              <bdi>{toPersianDigits(item.quantity)} × {formatToman(Number(item.unit_toman))}</bdi>
            </li>
          ))}
        </ul>
        <p className="border-t border-rule pt-3 font-bold">جمع سفارش · {formatToman(Number(order.total_toman))}</p>
      </article>

      {order.status === "pending" && (
        <form action={confirmOrderAndSendPaymentLink} className="space-y-3 rounded-2xl border border-rule bg-surface p-5">
          <h2 className="font-bold">بررسی و تأیید قیمت نهایی سفارش</h2>
          <p className="text-sm text-muted">
            مشتری تا پیش از تأیید قیمت امکان پرداخت ندارد. پس از بررسی و در صورت نیاز اصلاح قیمت هر واحد، با تأیید نهایی لینک پرداخت برای مشتری ایمیل می‌شود.
          </p>
          <input type="hidden" name="id" value={id} />
          {items.map((item) => (
            <label key={item.product_id} className="grid gap-1 text-sm sm:grid-cols-[1fr_12rem] sm:items-center">
              <bdi>{item.title} ({toPersianDigits(item.quantity)} عدد)</bdi>
              <input required name={"quote-" + item.product_id} defaultValue={item.unit_toman} inputMode="numeric"
                dir="ltr" className="rounded-xl border border-rule p-2" />
            </label>
          ))}
          <div className="flex flex-wrap gap-3 pt-2">
            <button type="submit" className="rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-white cursor-pointer">
              تأیید نهایی قیمت و ارسال لینک پرداخت
            </button>
            <button type="submit" formAction={reviseOrderQuote} className="rounded-xl border border-rule bg-canvas px-4 py-2.5 text-sm font-semibold text-ink cursor-pointer">
              ذخیرهٔ پیش‌نویس قیمت
            </button>
          </div>
        </form>
      )}

      {order.status === "confirmed" && (
        <article className="space-y-3 rounded-2xl border border-rule bg-surface p-5">
          <h2 className="font-bold">لینک پرداخت مشتری</h2>
          <p className="text-sm text-muted">
            این سفارش تأیید شده است{sentLabel ? ` و آخرین لینک پرداخت در ${sentLabel} ارسال شده است.` : "."}
          </p>
          {order.customer_email ? (
            <form action={resendOrderPaymentLink}>
              <input type="hidden" name="id" value={id} />
              <button className="rounded-xl bg-pine px-4 py-2.5 text-sm font-bold text-white cursor-pointer">
                ارسال مجدد لینک پرداخت به ایمیل مشتری
              </button>
            </form>
          ) : (
            <p className="text-xs text-ember">ایمیل مشتری برای این سفارش ثبت نشده است.</p>
          )}
        </article>
      )}

      {payments.length > 0 && <article className="rounded-2xl border border-rule bg-surface p-5">
        <h2 className="font-bold">سوابق پرداخت</h2>
        <ul className="divide-y divide-rule">
          {payments.map((payment, index) => <li key={index} className="flex flex-wrap gap-3 py-3 text-sm">
            <span>{({
              creating: "در حال اتصال", pending: "منتظر تأیید", verified: "تأییدشده", failed: "ناموفق", review: "نیازمند بررسی",
            } as Record<string, string>)[payment.state]}{payment.sandbox && " · آزمایشی"}</span>
            <span>{formatToman(Number(payment.amount_rial) / 10)}</span>
            {payment.track_id && <span>شناسهٔ تراکنش <bdi>{payment.track_id}</bdi></span>}
            {payment.bank_ref && <span>مرجع بانکی <bdi>{payment.bank_ref}</bdi></span>}
          </li>)}
        </ul>
      </article>}
    </section>
  );
}
