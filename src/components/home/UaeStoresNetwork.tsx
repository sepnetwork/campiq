"use client";

import Link from "next/link";
import { Storefront, ArrowLeft } from "@phosphor-icons/react";
import { UAE_STORES } from "@/config/uae-stores";

export function UaeStoresNetwork() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
      <div className="pb-6">
        <h2 className="text-2xl sm:text-3xl font-black text-ink">
          فروشگاه‌های پیشنهادی امارات
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {UAE_STORES.map((store) => (
          <Link
            key={store.id}
            href={`/shop?store=${store.id}`}
            className="group min-w-0 p-4 sm:p-5 rounded-2xl border border-rule bg-surface hover:border-ember/50 transition-colors flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-stage text-ember-hover">
                  <Storefront aria-hidden="true" className="size-4" />
                </span>
                <h3 className="text-base font-black text-ink group-hover:text-ember transition-colors">
                  <bdi dir="ltr">{store.name}</bdi>
                </h3>
              </div>

              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  store.priority === "very-high"
                    ? "bg-ember/10 text-ember border-ember/30"
                    : store.priority === "high"
                    ? "bg-verified/10 text-verified border-verified/30"
                    : "bg-stage text-muted border-rule"
                }`}
              >
                {store.priorityLabelFa}
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-xs sm:text-sm text-ink/90 font-medium">{store.roleFa}</p>
              <p className="text-[11px] text-muted">
                <bdi dir="ltr">{store.domain}</bdi>
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-rule/70 text-xs font-semibold text-pine group-hover:text-ember">
              <span className="inline-flex items-center gap-1.5">
                <span>مشاهده کالاهای این فروشگاه</span>
              </span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
