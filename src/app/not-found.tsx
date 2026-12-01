import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-6">
      <div className="bg-surface border border-rule p-8 sm:p-12 space-y-4">
        <p className="text-xs font-bold text-ember">خطای ۴۰۴</p>
        <h1 className="text-2xl sm:text-3xl font-black text-ink">
          صفحه مورد نظر پیدا نشد
        </h1>
        <p className="text-sm text-muted leading-relaxed">
          نشانی که وارد کرده‌اید جابه‌جا شده یا در دسترس نیست. می‌توانید از صفحه اصلی یا بخش فروشگاه جستجوی تجهیزات را ادامه دهید.
        </p>
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="h-11 px-6 inline-flex items-center bg-pine hover:bg-pine-light text-canvas text-xs font-bold transition-colors"
          >
            بازگشت به صفحه اصلی
          </Link>
          <Link
            href="/shop"
            className="h-11 px-6 inline-flex items-center border border-rule bg-canvas hover:border-ink text-ink text-xs font-bold transition-colors"
          >
            ورود به فروشگاه
          </Link>
        </div>
      </div>
    </div>
  );
}
