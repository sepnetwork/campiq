"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MagnifyingGlass, ShoppingBag, List, X, Sparkle, UserCircle } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { toPersianDigits } from "@/lib/format";
import { SearchModal } from "@/components/SearchModal";

const NAV_LINKS = [
  { href: "/shop?activity=camping", label: "کمپینگ" },
  { href: "/shop?activity=mountaineering", label: "کوهنوردی" },
  { href: "/shop?activity=overland", label: "آفرود و خودرو" },
  { href: "/shop?activity=kitchen-power", label: "آشپزی و برق" },
  { href: "/shop?activity=water-sports", label: "تفریحات آبی" },
  { href: "/shop", label: "همه تجهیزات" },
];

export function Header() {
  const { user } = useAuth();
  const { totalItems, openCart } = useCart();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-rule">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex shrink-0 items-center rounded-md" aria-label="کمپیک، صفحهٔ اصلی">
            <img src="/brand/campiq-horizontal-olive.svg" alt="" width="1010" height="256" className="w-28 sm:w-37 h-auto" />
          </Link>

            <nav aria-label="منوی اصلی" className="hidden lg:flex items-center gap-4 xl:gap-7">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-xs xl:text-sm font-semibold text-muted hover:text-ember transition-colors py-2 whitespace-nowrap"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/#ai-finder"
              className="hidden sm:inline-flex h-11 px-4 items-center gap-1.5 rounded-full bg-stage text-ember-hover hover:bg-lime text-xs font-bold transition-colors"
            >
              <Sparkle className="w-3.5 h-3.5" />
              <span>دستیار هوشمند</span>
            </Link>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="جستجو و مقایسهٔ قیمت تجهیزات"
              className="size-11 flex items-center justify-center rounded-full hover:bg-stage text-ink transition-colors cursor-pointer"
            >
              <MagnifyingGlass className="size-5" />
            </button>

            <Link
              href={user ? "/account" : "/auth"}
              className="hidden sm:inline-flex h-11 px-3.5 items-center gap-1.5 rounded-full border border-rule bg-canvas hover:bg-stage text-xs font-semibold text-ink transition-colors"
            >
              <UserCircle className="w-4 h-4 text-pine" />
              <span className="max-w-28 truncate">{user ? (user.fullName || "حساب کاربری") : "ورود / ثبت‌نام"}</span>
            </Link>

            <button
              type="button"
              onClick={openCart}
              aria-label="مشاهده سبد سفارش"
              className="h-11 px-2.5 sm:px-3.5 flex items-center gap-1.5 sm:gap-2 rounded-full bg-pine hover:bg-pine-light text-canvas text-xs font-semibold transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline lg:hidden xl:inline">سبد سفارش</span>
              <span className="min-w-5 h-5 px-1.5 flex items-center justify-center rounded-full bg-lime text-ink text-xs font-bold">
                {toPersianDigits(totalItems)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "بستن منو" : "باز کردن منو"}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden size-11 flex items-center justify-center rounded-full hover:bg-stage text-ink cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <List className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-rule bg-surface px-4 py-4 space-y-1">
            <Link
              href={user ? "/account" : "/auth"}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 py-2.5 px-2 text-sm font-bold text-pine border-b border-rule/60"
            >
              <UserCircle className="w-4 h-4" />
              <span>{user ? `${user.fullName || "حساب کاربری"} (سفارش‌ها و آدرس‌ها)` : "ورود یا ثبت‌نام"}</span>
            </Link>
            <Link
              href="/#ai-finder"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 py-2.5 px-2 text-sm font-bold text-ember border-b border-rule/60"
            >
              <Sparkle className="w-4 h-4" />
              <span>دستیار هوشمند یافتن تجهیزات</span>
            </Link>
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 px-2 text-sm font-medium text-ink hover:text-ember border-b border-rule/60 last:border-b-0"
              >
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
