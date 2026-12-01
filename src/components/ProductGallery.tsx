"use client";

import { useState } from "react";
import { toPersianDigits } from "@/lib/format";
import { largerProductImage } from "@/lib/product-images";

export function ProductGallery({ images, thumbnails, title }: {
  images: string[];
  thumbnails?: Record<string, string>;
  title: string;
}) {
  const [active, setActive] = useState(0);
  const safeIndex = Math.min(active, Math.max(images.length - 1, 0));
  if (!images.length) return <div className="grid aspect-square place-items-center rounded-3xl bg-stage text-muted">تصویر کالا در دسترس نیست</div>;
  return (
    <div className="min-w-0 space-y-3">
      <div className="grid min-h-70 place-items-center overflow-hidden rounded-3xl border border-rule bg-white sm:min-h-96">
        <img src={largerProductImage(images[safeIndex])} alt={title} className="h-auto max-h-[34rem] w-full object-contain p-4" referrerPolicy="no-referrer" />
      </div>
      {images.length > 1 && (
        <div className="space-y-2">
          <p className="text-xs text-muted">تصویر {toPersianDigits(safeIndex + 1)} از {toPersianDigits(images.length)}</p>
          <div className="flex gap-2 overflow-x-auto p-1" aria-label="تصاویر کالا">
          {images.map((url, index) => (
            <button type="button" key={url} aria-pressed={safeIndex === index} aria-label={`تصویر ${toPersianDigits(index + 1)}`}
              onClick={() => setActive(index)} className={`size-18 shrink-0 cursor-pointer rounded-xl border-2 bg-white p-1 ${safeIndex === index ? "border-ember" : "border-rule"}`}>
              <img src={thumbnails?.[url] ?? url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
            </button>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
