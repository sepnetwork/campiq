"use client";

import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react";
import { ACTIVITY_GATEWAYS } from "@/config/uae-stores";

const activityPhotos: Record<string, string> = {
  camping: "/images/activity-camping.webp",
  mountaineering: "/images/activity-mountaineering.webp",
  overland: "/images/activity-overland.webp",
  "kitchen-power": "/images/activity-kitchen.webp",
  "water-sports": "/images/activity-water.webp",
};

export function ActivityGateways() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-11 sm:pt-16 pb-7">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pb-5">
        <h2 className="text-2xl sm:text-4xl font-black text-ink">تجهیزات برای هر سفر</h2>
        <Link
          href="/shop"
          className="inline-flex items-center gap-2 rounded-full bg-surface border border-rule px-4 min-h-11 text-xs sm:text-sm font-bold text-pine hover:bg-stage transition-colors"
        >
          <span>همهٔ تجهیزات</span>
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 lg:gap-4">
        {ACTIVITY_GATEWAYS.map((item) => (
          <Link
            key={item.slug}
            href={`/shop?activity=${item.slug}`}
            className="group relative isolate flex min-h-42 sm:min-h-52 lg:min-h-67 items-end overflow-hidden rounded-2xl bg-pine p-3 sm:p-4 text-white first:col-span-2 lg:first:col-span-1"
          >
            <img
              src={activityPhotos[item.slug]}
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/95 via-black/30 to-transparent" />
            <div className="flex w-full items-end justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold">
                {item.title}
              </h3>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/20 group-hover:bg-lime group-hover:text-ink transition-colors">
                <ArrowLeft aria-hidden="true" className="size-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
