import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { formatSourcePrice, formatToman, toPersianDigits } from "@/lib/format";
import { listOrders, normalizeDigits, ORDER_STATUS_LABELS } from "@/lib/orders";
import { calculateIranTomanPrice } from "@/lib/pricing";
import { adminProducts, productHref } from "@/lib/products";
import { savePrice, saveProductRequest, signOut } from "./actions";
import { listProductRequests, PRODUCT_REQUEST_STATUS_LABELS } from "@/lib/product-requests";
import { pricingProfile } from "@/lib/pricing-profile";
import { withOfferPrice } from "@/lib/products";

export const metadata: Metadata = { title: "مدیریت کمپیک", robots: { index: false, follow: false } };

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(date);
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const params = await searchParams;
  const view = params.view === "pricing" ? "pricing" : params.view === "requests" ? "requests" : "orders";
  const query = typeof params.q === "string" ? normalizeDigits(params.q.trim()).slice(0, 100) : "";
  const statusMap = view === "requests" ? PRODUCT_REQUEST_STATUS_LABELS : ORDER_STATUS_LABELS;
  const status = params.status && Object.hasOwn(statusMap, params.status) ? params.status : "";
  const page = /^\d{1,4}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const orders = view === "orders" ? await listOrders(status, query, page) : [];
  const products = view === "pricing" ? await adminProducts(query, page) : [];
  const requests = view === "requests" ? await listProductRequests(status, query, page) : [];
  const profile = view === "pricing" ? await pricingProfile() : undefined;
  const count = view === "orders" ? orders.length : view === "requests" ? requests.length : products.length;
  const href = (next: number) => "/admin?" + new URLSearchParams({ view, q: query, status, page: String(next) });
  const inputStyle = "min-h-10 rounded-xl border border-rule bg-white px-3 text-sm";

  return (
    <section className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-7">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-black">مدیریت کمپیک</h1>
        <form action={signOut}><button className="min-h-10 rounded-full border border-rule bg-surface px-4 text-sm cursor-pointer">خروج</button></form>
      </div>
      <nav aria-label="مدیریت" className="flex flex-wrap gap-2">
        <Link aria-current={view === "orders" ? "page" : undefined} href="/admin" className={view === "orders" ? "rounded-full bg-pine px-5 py-2 text-sm text-white" : "rounded-full border border-rule bg-surface px-5 py-2 text-sm"}>سفارش‌ها</Link>
        <Link aria-current={view === "requests" ? "page" : undefined} href="/admin?view=requests" className={view === "requests" ? "rounded-full bg-pine px-5 py-2 text-sm text-white" : "rounded-full border border-rule bg-surface px-5 py-2 text-sm"}>درخواست‌های کالا</Link>
        <Link aria-current={view === "pricing" ? "page" : undefined} href="/admin?view=pricing" className={view === "pricing" ? "rounded-full bg-pine px-5 py-2 text-sm text-white" : "rounded-full border border-rule bg-surface px-5 py-2 text-sm"}>قیمت‌گذاری کالاها</Link>
        <Link href="/admin/settings" className="rounded-full border border-rule bg-surface px-5 py-2 text-sm">ارز، ارسال و پرداخت</Link>
      </nav>
      <form method="get" className="flex flex-wrap gap-2 rounded-2xl bg-stage p-4">
        <input type="hidden" name="view" value={view} />
        <input
          className={inputStyle + " min-w-0 flex-1"}
          type="search"
          name="q"
          defaultValue={query}
          aria-label="عبارت جستجو"
          placeholder={
            view === "orders"
              ? "کد سفارش، نام یا شمارهٔ تماس"
              : view === "requests"
              ? "کد درخواست، نام، شمارهٔ تماس یا لینک"
              : "نام کالا یا فروشگاه"
          }
        />
        {(view === "orders" || view === "requests") && (
          <select className={inputStyle} name="status" defaultValue={status} aria-label="وضعیت">
            <option value="">همهٔ وضعیت‌ها</option>
            {Object.entries(statusMap).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
        <button className="rounded-xl bg-pine px-4 text-sm font-bold text-white cursor-pointer">جستجو</button>
      </form>
      {params.saved && (
        <p role="status" className="text-sm font-bold text-verified">
          {view === "requests" ? "تغییرات درخواست کالا ذخیره شد." : "قیمت ذخیره شد."}
        </p>
      )}
      {params.mailSent && (
        <p role="status" className="text-sm font-bold text-verified">
          درخواست ذخیره شد و ایمیل اعلام قیمت و زمان تحویل به کاربر ارسال گردید.
        </p>
      )}
      {params.mailError && (
        <p role="alert" className="text-sm font-bold text-ember">
          اطلاعات ذخیره شد اما ارسال ایمیل انجام نشد. نشانی ایمیل کاربر یا تنظیمات ارسال را بررسی کنید.
        </p>
      )}
      {params.error && (
        <p role="alert" className="text-sm font-bold text-ember">
          {view === "requests" ? "مقادیر واردشده برای درخواست کالا معتبر نیست." : "قیمت یا بازهٔ تحویل معتبر نیست."}
        </p>
      )}
      {view === "orders" ? (
        <div className="overflow-x-auto rounded-2xl border border-rule bg-surface">
          {orders.length ? (
            <table className="w-full text-start text-sm">
              <thead className="bg-stage text-start"><tr>{["کد سفارش", "خریدار", "شهر", "مبلغ", "وضعیت", "تاریخ"].map((label) => <th key={label} scope="col" className="p-3 text-start">{label}</th>)}</tr></thead>
              <tbody>
                {orders.slice(0, 40).map((order) => (
                  <tr key={order.id} className="border-t border-rule">
                    <td className="whitespace-nowrap p-3"><Link className="font-bold text-ember hover:underline" href={"/admin/orders/" + order.id}><bdi>{order.code}</bdi></Link></td>
                    <td className="p-3">{order.full_name}</td><td className="p-3">{order.city}</td>
                    <td className="whitespace-nowrap p-3">
                      {Number(order.total_toman) > 0 ? formatToman(Number(order.total_toman)) : "در انتظار قیمت‌گذاری"}
                    </td>
                    <td className="whitespace-nowrap p-3">{ORDER_STATUS_LABELS[order.status]}</td><td className="whitespace-nowrap p-3">{dateLabel(order.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="p-6 text-sm text-muted">سفارشی برای نمایش وجود ندارد.</p>}
        </div>
      ) : view === "requests" ? (
        <div className="space-y-4">
          {!requests.length && <p className="rounded-2xl border border-rule bg-surface p-6 text-sm text-muted">درخواست کالایی برای نمایش وجود ندارد.</p>}
          {requests.slice(0, 40).map((req) => {
            const safeExternalUrl = /^https?:\/\//i.test(req.product_url) ? req.product_url : null;
            return (
              <article key={req.id} className="rounded-2xl border border-rule bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <strong className="font-black text-ember"><bdi dir="ltr">{req.code}</bdi></strong>
                    <span className="rounded-full bg-stage px-3 py-0.5 text-xs font-bold text-ink">
                      {PRODUCT_REQUEST_STATUS_LABELS[req.status]}
                    </span>
                    <span className="text-xs text-muted">
                      <bdi dir="ltr">{req.store_host}</bdi> · {toPersianDigits(req.quantity)} عدد
                    </span>
                  </div>
                  <span className="text-xs text-muted">{dateLabel(req.created_at)}</span>
                </div>

                <div className="grid gap-3 md:grid-cols-2 text-sm">
                  <div className="space-y-1.5">
                    <p><strong>نام:</strong> {req.full_name}</p>
                    <p>
                      <strong>شمارهٔ همراه:</strong>{" "}
                      <a dir="ltr" href={"tel:" + req.phone} className="text-ember hover:underline">
                        {toPersianDigits(req.phone)}
                      </a>
                    </p>
                    {req.email && (
                      <p>
                        <strong>ایمیل:</strong> <bdi dir="ltr">{req.email}</bdi>
                      </p>
                    )}
                    {req.notes && (
                      <p className="text-xs text-muted leading-relaxed">
                        <strong>توضیح کاربر:</strong> {req.notes}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-bold">لینک محصول:</p>
                    {safeExternalUrl ? (
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        dir="ltr"
                        className="block text-xs text-ember hover:underline break-all"
                      >
                        {safeExternalUrl}
                      </a>
                    ) : (
                      <span dir="ltr" className="block text-xs text-muted break-all">{req.product_url}</span>
                    )}
                  </div>
                </div>

                <form action={saveProductRequest} className="grid gap-3 border-t border-rule pt-4 md:grid-cols-3 items-end">
                  <input type="hidden" name="id" value={req.id} />
                  <input type="hidden" name="q" value={query} />
                  <input type="hidden" name="filterStatus" value={status} />

                  <label className="grid gap-1 text-xs font-semibold">
                    وضعیت
                    <select name="status" defaultValue={req.status} className={inputStyle}>
                      {Object.entries(PRODUCT_REQUEST_STATUS_LABELS).map(([id, label]) => (
                        <option key={id} value={id}>{label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="grid gap-1 text-xs font-semibold">
                    قیمت اعلامی (تومان)
                    <input
                      inputMode="numeric"
                      dir="ltr"
                      name="quotedToman"
                      defaultValue={req.quoted_toman ?? ""}
                      placeholder="مثلاً ۸۵۰۰۰۰۰"
                      className={inputStyle}
                    />
                  </label>

                  <label className="grid gap-1 text-xs font-semibold">
                    زمان تحویل
                    <input
                      name="estimatedDelivery"
                      maxLength={120}
                      defaultValue={req.estimated_delivery}
                      placeholder="مثلاً ۲ تا ۳ هفته"
                      className={inputStyle}
                    />
                  </label>

                  <label className="grid gap-1 text-xs font-semibold md:col-span-3">
                    پاسخ یا یادداشت
                    <input
                      name="adminNote"
                      maxLength={1000}
                      defaultValue={req.admin_note}
                      placeholder="توضیحات قیمت، رنگ، یا شرایط ارسال"
                      className={inputStyle}
                    />
                  </label>

                  <div className="flex flex-wrap gap-2 md:col-span-3">
                    <button type="submit" className="min-h-10 rounded-xl bg-pine px-4 text-xs sm:text-sm font-bold text-white cursor-pointer">
                      ذخیره
                    </button>
                    {req.email && (
                      <button
                        type="submit"
                        name="notify"
                        value="1"
                        className="min-h-10 rounded-xl bg-ember px-4 text-xs sm:text-sm font-bold text-white cursor-pointer"
                      >
                        ذخیره و ارسال ایمیل استعلام
                      </button>
                    )}
                  </div>
                </form>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted">با خالی گذاشتن قیمت دستی، قیمت خودکار برمی‌گردد. برای فروش کالایی که ارسال خودکار ندارد، قیمت و بازهٔ تحویل را وارد کن.</p>
          {!products.length && <p className="rounded-xl bg-surface p-5 text-sm text-muted">کالایی برای نمایش وجود ندارد.</p>}
          {products.slice(0, 40).map((row) => {
            const offer = withOfferPrice({ ...row, manual_price: null }, profile);
            const hasSource = offer.sourcePriceAmount > 0 && offer.sourcePriceCurrency;
            const autoToman = hasSource && profile && profile.rates[offer.sourcePriceCurrency!] > 0
              ? calculateIranTomanPrice(offer.sourcePriceAmount, profile, offer.sourcePriceCurrency!)
              : 0;
            return (
              <article key={row.id} className="grid gap-3 rounded-2xl border border-rule bg-surface p-4 md:grid-cols-[1fr_auto] md:items-end">
                <div className="min-w-0">
                  <Link href={productHref(row.id)} className="font-bold hover:underline"><bdi>{row.snapshot.title}</bdi></Link>
                  <p className="mt-1 text-xs text-muted">
                    <bdi>{row.snapshot.storeName}</bdi> · {row.snapshot.deliveryTier ? "قیمت مرجع" : "قیمت بازار"}
                    {hasSource ? (
                      <>
                        {" "}
                        <bdi dir="ltr">{formatSourcePrice(offer.sourcePriceAmount, offer.sourcePriceCurrency!)}</bdi>
                        {autoToman > 0 ? ` (برآورد: ${formatToman(autoToman)})` : ""}
                      </>
                    ) : offer.priceToman > 0 ? ` ${formatToman(offer.priceToman)}` : " نامشخص"}
                  </p>
                </div>
                <form action={savePrice} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={row.id} /><input type="hidden" name="q" value={query} />
                  <label className="grid gap-1 text-xs">قیمت دستی، تومان<input inputMode="numeric" name="price" defaultValue={row.manual_price ?? ""} placeholder="خودکار" className={inputStyle + " w-35"} /></label>
                  <label className="grid gap-1 text-xs">از هفته<input inputMode="numeric" name="minWeeks" defaultValue={row.manual_min_weeks ?? ""} className={inputStyle + " w-17"} /></label>
                  <label className="grid gap-1 text-xs">تا هفته<input inputMode="numeric" name="maxWeeks" defaultValue={row.manual_max_weeks ?? ""} className={inputStyle + " w-17"} /></label>
                  <button className="min-h-10 rounded-xl bg-pine px-4 text-sm text-white cursor-pointer">ذخیره</button>
                </form>
              </article>
            );
          })}
        </div>
      )}
      {(page > 1 || count > 40) && (
        <nav className="flex items-center gap-4 text-sm" aria-label="صفحات نتایج">
          {page > 1 && <Link href={href(page - 1)} className="text-ember">قبلی</Link>}
          <span>صفحهٔ {toPersianDigits(page)}</span>
          {count > 40 && <Link href={href(page + 1)} className="text-ember">بعدی</Link>}
        </nav>
      )}
    </section>
  );
}
