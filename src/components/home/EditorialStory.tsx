import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";

export function EditorialStory() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="grid overflow-hidden rounded-3xl bg-stage lg:grid-cols-[5fr_7fr]">
        <div className="order-2 lg:order-1 flex flex-col items-start justify-center gap-5 p-6 sm:p-10 lg:p-12">
          <h2 className="text-2xl sm:text-4xl font-black">آشپزخانه‌ات را به طبیعت ببر.</h2>
          <p className="max-w-sm text-sm sm:text-base text-muted leading-relaxed">
            از یک قهوهٔ صبحگاهی تا شام کنار چادر، سرشعله، ظروف و وسایل برق سفری را پیدا کن و قیمت‌ها را مقایسه کن.
          </p>
          <Link
            href="/shop?activity=kitchen-power"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-pine px-5 text-sm font-bold text-white hover:bg-pine-light transition-colors"
          >
            تجهیزات آشپزی و برق سفر
            <ArrowLeft aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <div className="order-1 lg:order-2 relative min-h-56 sm:min-h-80 lg:min-h-96">
          <img
            src="/images/camp-kitchen.webp"
            alt="قهوه‌جوش و ماگ‌های فلزی روی میز کمپ در کوهستان"
            loading="lazy"
            className="absolute inset-0 size-full object-cover object-[35%_center]"
          />
        </div>
      </div>
    </section>
  );
}
