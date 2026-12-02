"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { CartItem, SourceCurrency } from "@/types/product";
import { sumByCurrency, type CurrencyTotal } from "@/lib/format";

export interface ServerPriceUpdate {
  productId: string;
  sourcePrice?: number | null;
  sourceCurrency?: SourceCurrency | null;
  unitToman: number | null;
}

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  applyServerPrices: (prices: ServerPriceUpdate[]) => void;
  clearCart: () => void;
  totalItems: number;
  subtotalToman: number;
  sourceTotals: CurrencyTotal[];
  combinedDeliveryRange: { minWeeks: number; maxWeeks: number } | null;
}

const STORAGE_KEY = "campiq_live_cart_v3";
const CartContext = createContext<CartContextValue | null>(null);
const VALID_CURRENCIES = new Set<string>(["AED", "USD", "EUR", "GBP"]);

function isValidCartItem(raw: unknown): raw is CartItem {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  const hasSource =
    typeof candidate.sourcePriceAmount === "number" &&
    Number.isFinite(candidate.sourcePriceAmount) &&
    candidate.sourcePriceAmount > 0 &&
    typeof candidate.sourcePriceCurrency === "string" &&
    VALID_CURRENCIES.has(candidate.sourcePriceCurrency);
  const hasToman =
    typeof candidate.priceToman === "number" &&
    Number.isFinite(candidate.priceToman) &&
    candidate.priceToman > 0;
  return (
    typeof candidate.productId === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.image === "string" &&
    typeof candidate.storeName === "string" &&
    typeof candidate.brand === "string" &&
    typeof candidate.sourcePriceAmount === "number" &&
    Number.isFinite(candidate.sourcePriceAmount) &&
    candidate.sourcePriceAmount >= 0 &&
    typeof candidate.priceToman === "number" &&
    Number.isFinite(candidate.priceToman) &&
    candidate.priceToman >= 0 &&
    (hasSource || hasToman) &&
    typeof candidate.minWeeks === "number" &&
    typeof candidate.maxWeeks === "number" &&
    typeof candidate.quantity === "number" &&
    Number.isInteger(candidate.quantity) &&
    candidate.quantity >= 1 &&
    candidate.quantity <= 10
  );
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setItems(parsed.filter(isValidCartItem));
        }
      }
    } catch {
      // Ignore malformed storage entries safely
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated]);

  const openCart = () => setIsOpen(true);
  const closeCart = () => setIsOpen(false);

  const addItem = (incoming: Omit<CartItem, "quantity">, quantity = 1) => {
    const safeQty = Math.min(10, Math.max(1, Math.round(quantity)));
    setItems((prev) => {
      const idx = prev.findIndex((entry) => entry.productId === incoming.productId);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...incoming,
          quantity: Math.min(10, updated[idx].quantity + safeQty),
        };
        return updated;
      }
      return [...prev, { ...incoming, quantity: safeQty }];
    });
    setIsOpen(true);
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(productId);
      return;
    }
    const clamped = Math.min(10, Math.max(1, Math.round(quantity)));
    setItems((prev) =>
      prev.map((entry) =>
        entry.productId === productId ? { ...entry, quantity: clamped } : entry
      )
    );
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((entry) => entry.productId !== productId));
  };

  const clearCart = () => setItems([]);

  const applyServerPrices = (prices: ServerPriceUpdate[]) => {
    const changes = new Map(prices.map((price) => [price.productId, price]));
    setItems((previous) => previous.flatMap((item) => {
      const current = changes.get(item.productId);
      if (!current) return [item];
      if (current.sourcePrice == null && current.unitToman == null) return [];
      if (current.sourcePrice != null && current.sourceCurrency) {
        return [{
          ...item,
          sourcePriceAmount: current.sourcePrice,
          sourcePriceCurrency: current.sourceCurrency,
        }];
      }
      return [{ ...item, priceToman: current.unitToman ?? item.priceToman }];
    }));
  };

  const totalItems = useMemo(
    () => items.reduce((sum, entry) => sum + entry.quantity, 0),
    [items]
  );

  const subtotalToman = useMemo(
    () => items.reduce(
      (sum, entry) =>
        entry.sourcePriceAmount > 0 && entry.sourcePriceCurrency ? sum : sum + entry.priceToman * entry.quantity,
      0
    ),
    [items]
  );

  const sourceTotals = useMemo(
    () =>
      sumByCurrency(
        items.flatMap((entry) =>
          entry.sourcePriceAmount > 0 && entry.sourcePriceCurrency
            ? [{ amount: entry.sourcePriceAmount, currency: entry.sourcePriceCurrency, quantity: entry.quantity }]
            : []
        )
      ),
    [items]
  );

  const combinedDeliveryRange = useMemo(() => {
    if (items.length === 0) return null;
    const minWeeks = Math.max(...items.map((entry) => entry.minWeeks));
    const maxWeeks = Math.max(...items.map((entry) => entry.maxWeeks));
    return { minWeeks, maxWeeks };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        openCart,
        closeCart,
        addItem,
        updateQuantity,
        removeItem,
        applyServerPrices,
        clearCart,
        totalItems,
        subtotalToman,
        sourceTotals,
        combinedDeliveryRange,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
