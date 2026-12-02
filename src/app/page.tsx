import { getHomeShelves } from "@/lib/uae-search-engine";
import { AiGearFinderHero } from "@/components/home/AiGearFinderHero";
import { ActivityGateways } from "@/components/home/ActivityGateways";
import { DepartmentStrip } from "@/components/home/DepartmentStrip";
import { LiveProductShelf } from "@/components/home/LiveProductShelf";
import { UaeStoresNetwork } from "@/components/home/UaeStoresNetwork";
import { EditorialStory } from "@/components/home/EditorialStory";
import { CustomProductRequestSection } from "@/components/home/CustomProductRequestSection";
import { ImportTimeline } from "@/components/home/ImportTimeline";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const shelves = await getHomeShelves();

  return (
    <>
      <AiGearFinderHero />
      <ActivityGateways />
      <DepartmentStrip />

      <LiveProductShelf
        eyebrow="تجهیزات منتخب کمپینگ"
        title="چادرها و سیستم‌های خواب آماده سفارش"
        viewAllHref="/shop?activity=camping"
        viewAllLabel="مشاهده همه تجهیزات شب‌مانی"
        products={shelves.shelterProducts}
      />

      <LiveProductShelf
        eyebrow="آشپزی و کمپ خودرویی"
        title="تجهیزات پرکاربرد فضای باز و آفرود"
        viewAllHref="/shop?activity=overland"
        viewAllLabel="مشاهده تجهیزات کمپ خودرویی"
        products={shelves.campLivingProducts}
      />

      <LiveProductShelf
        eyebrow="انتخاب‌های اقتصادی و میان‌رده"
        title="تجهیزات خوش‌قیمت دکتلون امارات"
        viewAllHref="/shop?store=decathlon&activity=mountaineering"
        viewAllLabel="مشاهده کالاهای دکتلون"
        products={shelves.valueProducts}
      />

      <EditorialStory />
      <UaeStoresNetwork />
      <CustomProductRequestSection />
      <ImportTimeline />
    </>
  );
}
