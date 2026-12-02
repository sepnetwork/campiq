"use client";

import { useState } from "react";
import type { LiveProduct } from "@/types/product";
import { useCart } from "@/context/CartContext";
import { useOfferExpired } from "./useOfferExpired";

export function ProductPurchase({ product }: { product: LiveProduct }) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const expiry = product.manualPrice ? undefined : product.offerExpiresAt;
  const expired = useOfferExpired(expiry);
  if (!product.deliveryTier || !product.available || expired) return null;
  const add = () => {
    if (!product.deliveryTier || (expiry ?? Infinity) <= Date.now()) return;
    addItem({
      productId: product.id, title: product.title, image: product.image, brand: product.brand,
      storeName: product.storeName,
      sourcePriceAmount: product.sourcePriceAmount,
      sourcePriceCurrency: product.sourcePriceCurrency,
      priceToman: product.priceToman, minWeeks: product.minWeeks, maxWeeks: product.maxWeeks,
    }, quantity);
  };
  return (
    <div className="flex items-end gap-3">
      <label className="grid gap-1 text-sm font-bold">
        تعداد
        <select value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="h-12 rounded-xl border border-rule bg-white px-3">
          {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{new Intl.NumberFormat("fa-IR").format(i + 1)}</option>)}
        </select>
      </label>
      <button onClick={add} type="button" className="h-12 flex-1 rounded-xl bg-pine px-5 font-bold text-white hover:bg-pine-light cursor-pointer">افزودن به سبد سفارش</button>
    </div>
  );
}
