"use client";

import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react";
import type { LiveProduct } from "@/types/product";
import { LiveProductCard } from "@/components/LiveProductCard";

interface LiveProductShelfProps {
  eyebrow: string;
  title: string;
  viewAllHref: string;
  viewAllLabel: string;
  products: LiveProduct[];
}

export function LiveProductShelf({
  eyebrow,
  title,
  viewAllHref,
  viewAllLabel,
  products,
}: LiveProductShelfProps) {

  return (
    <>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-ember">{eyebrow}</p>
            <h2 className="text-xl sm:text-2xl font-black text-ink">{title}</h2>
          </div>

          <Link
            href={viewAllHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rule bg-surface px-4 text-xs sm:text-sm font-bold text-pine hover:bg-stage transition-colors"
          >
            <span>{viewAllLabel}</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        {products.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {products.map((product) => <LiveProductCard key={product.id} product={product} />)}
          </div>
        )}
      </section>
    </>
  );
}
