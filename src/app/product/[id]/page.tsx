import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductGallery } from "@/components/ProductGallery";
import { ProductPurchase } from "@/components/ProductPurchase";
import { DEPARTMENTS } from "@/config/uae-stores";
import { formatSourcePrice, formatToman, toPersianDigits } from "@/lib/format";
import { storedProductContent } from "@/lib/product-content";
import { completeProducts } from "@/lib/product-enrichment-queue";
import { storeProduct } from "@/lib/store-product";
import { canOrder, isCompleteProduct, productById } from "@/lib/products";
import type { ContentBlock } from "@/types/product-content";

const getProduct = cache(async (id: string) => {
  const record = await productById(id);
  if (!record || isCompleteProduct(record.product) || !record.product.sourceUrl) return record;
  await completeProducts([id]);
  return productById(id);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const record = await getProduct((await params).id);
  return record ? { title: (record.product.titleFa ?? record.product.title) + " | کمپیک" } : { title: "کالا پیدا نشد | کمپیک" };
}

function SourceBlock({ block }: { block: ContentBlock }) {
  if (block.kind === "heading") return <h3 dir="auto" className="text-xl font-black">{block.text}</h3>;
  if (block.kind === "paragraph") return <p dir="auto" className="leading-loose text-ink/90">{block.text}</p>;
  if (block.kind === "image") return (
    <figure className="space-y-2">
      <img src={block.url} alt={block.caption} loading="lazy" referrerPolicy="no-referrer" className="mx-auto max-h-[52rem] w-auto max-w-full rounded-xl object-contain" />
      {block.caption && <figcaption dir="auto" className="text-center text-sm text-muted">{block.caption}</figcaption>}
    </figure>
  );
  if (block.kind === "video") return <video src={block.url} poster={block.poster} preload="none" controls className="mx-auto w-full max-w-3xl rounded-xl" />;
  if (block.kind === "list") {
    const List = block.ordered ? "ol" : "ul";
    return <List className={(block.ordered ? "list-decimal" : "list-disc") + " space-y-2 ps-5"}>{block.items.map((item, index) => <li key={index} dir="auto">{item}</li>)}</List>;
  }
  if (block.kind !== "table") return null;
  return (
    <div className="overflow-x-auto rounded-xl border border-rule">
      <table className="w-full border-collapse text-sm"><tbody>
        {block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => {
          const Cell = cell.heading ? "th" : "td";
          return <Cell key={j} dir="auto" colSpan={cell.colspan} rowSpan={cell.rowspan} className={"border border-rule p-3 text-start " + (cell.heading ? "bg-stage" : "")}>
            {cell.text}{cell.media?.map((image) => <img key={image.url} src={image.url} alt={image.caption} loading="lazy" referrerPolicy="no-referrer" className="max-w-full" />)}
          </Cell>;
        })}</tr>)}
      </tbody></table>
    </div>
  );
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const record = await getProduct((await params).id);
  if (!record) notFound();
  const { product, saved } = record;
  const title = product.titleFa ?? product.title;
  const sourceUrl = storeProduct(product.sourceUrl)?.url.href;
  if (!isCompleteProduct(product)) {
    return (
      <section className="mx-auto max-w-3xl space-y-4 px-4 py-10 sm:px-7">
        <h1 className="text-2xl font-black text-ink" dir="auto">{title}</h1>
        <p className="text-sm text-muted">نمایش این کالا به تأیید قیمت و تصویر از فروشگاه مرجع نیاز دارد.</p>
        {sourceUrl && (
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-full border border-rule px-4 text-sm font-bold hover:bg-stage">صفحهٔ کالا در فروشگاه مرجع ↗</a>
        )}
      </section>
    );
  }
  const info = storedProductContent(product, saved);
  const department = DEPARTMENTS.find(({ id }) => id === product.departmentId);
  const orderable = canOrder(product);
  const expired = (product.offerExpiresAt ?? Infinity) <= Date.now();
  const hasSource = product.sourcePriceAmount > 0 && Boolean(product.sourcePriceCurrency);
  return (
    <section className="mx-auto max-w-7xl space-y-9 px-4 py-8 sm:px-7">
      <Link href="/shop" className="inline-flex text-sm font-bold text-ember hover:underline">بازگشت به فروشگاه</Link>
      <div className="grid gap-7 lg:grid-cols-[1.1fr_0.9fr]">
        <ProductGallery images={info.images} thumbnails={info.thumbnails} title={title} />
        <section className="min-w-0 space-y-5 self-start rounded-3xl border border-rule bg-surface p-5 sm:p-8">
          <p className="text-sm text-muted"><bdi>{product.storeName}</bdi> · {product.categoryLabel}{department ? ` · ${department.title}` : ""}</p>
          <h1 className="text-2xl font-black leading-snug sm:text-4xl" dir="auto">{title}</h1>
          {orderable ? (
            <div className="space-y-1">
              <p className="text-2xl font-black">
                {hasSource ? (
                  <bdi dir="ltr">{formatSourcePrice(product.sourcePriceAmount, product.sourcePriceCurrency!)}</bdi>
                ) : (
                  formatToman(product.priceToman)
                )}
              </p>
              <p className="text-sm text-muted">
                {hasSource ? "قیمت اصلی فروشگاه مرجع" : "با تحویل در ایران"} · تحویل در ایران در {toPersianDigits(product.minWeeks ?? 0)} تا {toPersianDigits(product.maxWeeks ?? 0)} هفته
              </p>
              {hasSource && (
                <p className="text-xs text-muted">قیمت نهایی تومانی پس از ثبت درخواست سفارش و بررسی اعلام می‌شود.</p>
              )}
            </div>
          ) : !expired && (hasSource || product.priceToman > 0) ? (
            <div className="space-y-1">
              <p className="text-2xl font-black">
                {hasSource ? (
                  <bdi dir="ltr">{formatSourcePrice(product.sourcePriceAmount, product.sourcePriceCurrency!)}</bdi>
                ) : (
                  formatToman(product.priceToman)
                )}
              </p>
              <p className="text-sm text-muted">قیمت اصلی فروشگاه مرجع · امکان ارسال نیاز به استعلام دارد.</p>
            </div>
          ) : !expired && <p className="rounded-xl bg-stage p-3 text-sm">برای قیمت این کالا به فروشگاه مرجع مراجعه کن.</p>}
          {expired && !orderable && <p className="rounded-xl bg-stage p-3 text-sm">قیمت در حال به‌روزرسانی است.</p>}
          {orderable && <ProductPurchase product={product} />}
          {sourceUrl ? (
            <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-full border border-rule px-4 text-sm font-bold hover:bg-stage">صفحهٔ کالا در فروشگاه مرجع ↗</a>
          ) : <p className="text-sm text-muted">لینک مستقیم این کالا هنوز پیدا نشده است.</p>}
        </section>
      </div>
      {(info.blocks.length > 0 || info.specs.length > 0 || product.specsHighlights.length > 0) && (
        <section className="space-y-5 rounded-3xl border border-rule bg-surface p-5 sm:p-8">
          <h2 className="text-2xl font-black">توضیحات و مشخصات</h2>
          {info.referenceUrl && (
            <a href={info.referenceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex text-sm text-ember hover:underline">
              مرجع توضیحات و مشخصات کالا ↗
            </a>
          )}
          {!info.translated && info.blocks.length > 0 && <p className="text-xs text-muted">متن اصلی فروشنده برای بخش‌هایی که ترجمه در دسترس نیست نمایش داده می‌شود.</p>}
          {info.specs.length > 0 && <dl className="divide-y divide-rule rounded-xl border border-rule">
            {info.specs.map((spec, i) => <div key={i} className="grid grid-cols-2 gap-3 p-3 text-sm"><dt dir="auto" className="font-bold">{spec.label}</dt><dd dir="auto">{spec.value}</dd></div>)}
          </dl>}
          {product.specsHighlights.length > 0 && <ul className="flex flex-wrap gap-2">
            {product.specsHighlights.map((item) => <li key={item} dir="auto" className="rounded-full bg-stage px-3 py-1 text-sm">{item}</li>)}
          </ul>}
          <div className="space-y-5">{info.blocks.map((block, i) => <SourceBlock key={i} block={block} />)}</div>
        </section>
      )}
      {!info.blocks.length && !info.specs.length && !product.specsHighlights.length && (
        <section className="space-y-2 rounded-3xl border border-rule bg-surface p-5 sm:p-8">
          <h2 className="text-xl font-black">توضیحات و مشخصات</h2>
          <p className="text-sm text-muted">توضیحات کامل این کالا هنوز از فروشنده دریافت نشده است.</p>
        </section>
      )}
    </section>
  );
}
