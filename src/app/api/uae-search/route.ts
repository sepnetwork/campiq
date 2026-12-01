import { NextRequest, NextResponse } from "next/server";
import { UAE_STORES } from "@/config/uae-stores";
import { searchUaeGear } from "@/lib/uae-search-engine";
import type { UaeStoreId } from "@/types/product";

const VALID_STORES = new Set<string>(["all", ...UAE_STORES.map(({ id }) => id)]);

const VALID_SORTS = new Set<string>(["relevance", "price-asc", "price-desc", "fastest"]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").slice(0, 200);
  const rawStore = searchParams.get("store") ?? "all";
  const rawDelivery = searchParams.get("delivery") ?? "all";
  const rawSort = searchParams.get("sort") ?? "relevance";

  const storeFilter = (VALID_STORES.has(rawStore) ? rawStore : "all") as UaeStoreId | "all";
  const deliveryFilter =
    rawDelivery === "fast-air" || rawDelivery === "standard-cargo" ? rawDelivery : "all";
  const sort = (VALID_SORTS.has(rawSort) ? rawSort : "relevance") as
    | "relevance"
    | "price-asc"
    | "price-desc"
    | "fastest";

  const payload = await searchUaeGear({
    query: rawQuery,
    storeFilter,
    deliveryFilter,
    sort,
    department: searchParams.get("department") ?? undefined,
    activity: searchParams.get("activity") ?? undefined,
    catalog: searchParams.get("catalog") === "1",
    limit: 20,
  });

  return NextResponse.json(payload, {
    status: payload.searchUnavailable ? 503 : 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawQuery = typeof body?.query === "string" ? body.query.slice(0, 200) : "";
    const rawStore = typeof body?.store === "string" ? body.store : "all";
    const rawDelivery = typeof body?.delivery === "string" ? body.delivery : "all";
    const rawSort = typeof body?.sort === "string" ? body.sort : "relevance";

    const storeFilter = (VALID_STORES.has(rawStore) ? rawStore : "all") as UaeStoreId | "all";
    const deliveryFilter =
      rawDelivery === "fast-air" || rawDelivery === "standard-cargo" ? rawDelivery : "all";
    const sort = (VALID_SORTS.has(rawSort) ? rawSort : "relevance") as
      | "relevance"
      | "price-asc"
      | "price-desc"
      | "fastest";

    const payload = await searchUaeGear({
      query: rawQuery,
      storeFilter,
      deliveryFilter,
      sort,
      department: typeof body?.department === "string" ? body.department : undefined,
      activity: typeof body?.activity === "string" ? body.activity : undefined,
      catalog: body?.catalog === true,
      limit: 20,
      restoreArchived: typeof body?.query === "string" && Boolean(rawQuery.trim()),
    });

    return NextResponse.json(payload, { status: payload.searchUnavailable ? 503 : 200 });
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 });
  }
}
