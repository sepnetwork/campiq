import type { Metadata } from "next";
import { ACTIVITY_GATEWAYS, DEPARTMENTS, UAE_STORES } from "@/config/uae-stores";
import { searchUaeGear } from "@/lib/uae-search-engine";
import type { UaeStoreId } from "@/types/product";
import { LiveShopClient } from "@/components/shop/LiveShopClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "فروشگاه و مقایسهٔ قیمت تجهیزات | کمپیک",
  description:
    "تجهیزات کمپینگ، کوهنوردی و آفرود را پیدا کنید و قیمت گزینه‌های مناسب را به تومان مقایسه کنید.",
};

interface ShopPageProps {
  searchParams: Promise<{
    q?: string;
    activity?: string;
    department?: string;
    store?: string;
    delivery?: string;
  }>;
}

const VALID_STORES = new Set<string>(UAE_STORES.map((s) => s.id));

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const params = await searchParams;
  const matchedActivity = ACTIVITY_GATEWAYS.find((a) => a.slug === params.activity);
  const matchedDepartment = DEPARTMENTS.find(({ id }) => id === params.department);

  const initialQuery = typeof params.q === "string" ? params.q.trim() : "";

  const initialStore: UaeStoreId | "all" =
    params.store && VALID_STORES.has(params.store)
      ? (params.store as UaeStoreId)
      : "all";

  const initialDelivery: "all" | "fast-air" | "standard-cargo" =
    params.delivery === "fast-air" || params.delivery === "standard-cargo"
      ? params.delivery
      : "all";

  const initialResponse = await searchUaeGear({
    query: initialQuery,
    storeFilter: initialStore,
    deliveryFilter: initialDelivery,
    department: matchedDepartment?.id,
    activity: matchedActivity?.slug,
    catalog: !initialQuery,
    limit: 20,
  });

  return (
    <LiveShopClient
      key={JSON.stringify([initialQuery, initialStore, initialDelivery, matchedDepartment?.id, matchedActivity?.slug])}
      initialResponse={initialResponse}
      initialDelivery={initialDelivery}
      initialActivity={matchedActivity?.slug}
      initialDepartment={matchedDepartment?.id}
      initialStore={initialStore}
    />
  );
}
