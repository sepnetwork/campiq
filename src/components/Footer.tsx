import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-ink text-canvas mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-canvas/15">
          <div className="md:col-span-4 space-y-4">
            <Link href="/" className="inline-block rounded-md" aria-label="کمپیک، صفحهٔ اصلی">
              <img src="/brand/campiq-horizontal-white.svg" alt="" width="1010" height="256" className="w-38 h-auto" />
            </Link>
            <p className="text-sm text-canvas/80 leading-relaxed max-w-sm">
              قیمت تجهیزات کمپینگ، کوهنوردی و سفر را مقایسه کن. سفارش‌های قابل تأمین از امارات در سراسر ایران تحویل داده می‌شوند.
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-canvas">مسیرهای سفر</h3>
            <ul className="space-y-2 text-sm text-canvas/75">
              <li>
                <Link href="/shop?activity=camping" className="hover:text-canvas transition-colors">
                  کمپینگ و شب‌مانی
                </Link>
              </li>
              <li>
                <Link
                  href="/shop?activity=mountaineering"
                  className="hover:text-canvas transition-colors"
                >
                  کوهنوردی و ارتفاع
                </Link>
              </li>
              <li>
                <Link href="/shop?activity=overland" className="hover:text-canvas transition-colors">
                  آفرود و کمپ خودرویی
                </Link>
              </li>
              <li>
                <Link
                  href="/shop?activity=kitchen-power"
                  className="hover:text-canvas transition-colors"
                >
                  آشپزی و برق سفر
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <Link href="/order-tracking" className="inline-flex text-sm font-bold text-lime hover:text-white">پیگیری و پرداخت سفارش</Link>
            <h3 className="text-sm font-bold text-canvas">شفافیت واردات از امارات</h3>
            <ul className="space-y-2 text-sm text-canvas/75">
              <li>
                <Link href="/#import-process" className="hover:text-canvas transition-colors">
                  مراحل تامین و ارسال از دبی
                </Link>
              </li>
              <li>اقلام سبک و هوایی: ۲ تا ۳ هفته</li>
              <li>تجهیزات سنگین و کارگو: ۳ تا ۴ هفته</li>
              <li>قیمت نهایی شامل هزینه گمرک و ارسال است</li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-bold text-canvas">پشتیبانی و پیگیری سفارش</h3>
            <div className="space-y-2 text-sm text-canvas/75">
              <p>ساعت پاسخ‌گویی: شنبه تا پنج‌شنبه، ۱۰ تا ۱۸</p>
              <p>
                تماس مستقیم:{" "}
                <bdi dir="ltr" className="text-canvas font-medium">
                  <a href="tel:03191095001"> ۰۳۱-۹۱۰۹۵۰۰۱</a>
                </bdi>
              </p>
              <p>
                ایمیل:{" "}
                <bdi dir="ltr" className="text-canvas/90">
                  support@campiq.ir
                </bdi>
              </p>
            </div>
          </div>
        </div>

        <div className="pt-7 text-xs text-canvas/70 space-y-1">
          <p>© ۱۴۰۵ کمپیک. تمامی حقوق محفوظ است.</p>
          <p>تحویل سفارش‌ها در تهران و تمام شهرستان‌ها با بسته‌بندی ایمن انجام می‌شود.</p>
        </div>
      </div>
    </footer>
  );
}
