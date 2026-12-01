"use client";

import React from "react";
import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
      <div className="bg-surface border border-rule p-8 sm:p-12 space-y-4">
        <p className="text-xs font-bold text-ember">اختلال موقت در بارگذاری</p>
        <h1 className="text-2xl font-black text-ink">
          در نمایش این بخش مشکلی پیش آمد
        </h1>
        <p className="text-sm text-muted leading-relaxed">
          لطفاً صفحه را دوباره بارگذاری کنید یا به صفحه اصلی فروشگاه برگردید.
        </p>
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="h-11 px-6 bg-ember hover:bg-ember-hover text-canvas text-xs font-bold transition-colors cursor-pointer"
          >
            تلاش دوباره
          </button>
          <Link
            href="/"
            className="h-11 px-6 inline-flex items-center border border-rule bg-canvas hover:border-ink text-ink text-xs font-bold transition-colors"
          >
            صفحه اصلی
          </Link>
        </div>
      </div>
    </div>
  );
}
