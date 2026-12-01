"use client";

import React from "react";
import Link from "next/link";
import {
  Tent,
  MoonStars,
  Backpack,
  Armchair,
  Flame,
  Snowflake,
  Flashlight,
  Sneaker,
  BatteryCharging,
  Waves,
} from "@phosphor-icons/react";
import { DEPARTMENTS } from "@/config/uae-stores";
import type { DepartmentInfo } from "@/types/product";

const ICON_MAP: Record<DepartmentInfo["iconName"], React.ComponentType<{ className?: string }>> = {
  Tent,
  MoonStars,
  Backpack,
  Armchair,
  Flame,
  Snowflake,
  Flashlight,
  Sneaker,
  BatteryCharging,
  Waves,
};

export function DepartmentStrip() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-6" aria-labelledby="department-title">
      <h2 id="department-title" className="mb-4 text-lg sm:text-2xl font-black">دسته‌های تجهیزات</h2>
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2 sm:gap-3">
        {DEPARTMENTS.map((dept) => {
          const IconComponent = ICON_MAP[dept.iconName];
          return (
            <Link
              key={dept.id}
              href={`/shop?department=${dept.id}`}
              className="group flex flex-col items-center justify-center gap-2 rounded-2xl bg-surface border border-rule px-1.5 py-3 text-center hover:bg-stage hover:border-ember/35 transition-colors"
            >
              <div className="size-10 rounded-full bg-stage group-hover:bg-lime flex items-center justify-center text-ember-hover transition-colors" aria-hidden="true">
                <IconComponent className="size-5" />
              </div>
              <span className="text-xs font-bold text-ink group-hover:text-ember transition-colors">
                {dept.title}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
