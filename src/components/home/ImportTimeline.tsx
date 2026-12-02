"use client";

import React, { useState } from "react";
import { AirplaneTilt, Package, CheckCircle, MapPin } from "@phosphor-icons/react";

const STAGES = [
  {
    step: "۰۱",
    title: "ثبت سفارش و قفل قیمت",
    detail: "پس از ثبت درخواست سفارش، قیمت نهایی تومانی توسط تیم پشتیبانی بررسی و تأیید شده و لینک پرداخت ارسال می‌شود.",
    icon: CheckCircle,
  },
  {
    step: "۰۲",
    title: "تامین و کنترل اصالت در دبی",
    detail: "کالا در مرکز کنترل کیفیت امارات از نظر سلامت دوخت، تیرک و اصالت بسته‌بندی بررسی می‌شود.",
    icon: Package,
  },
  {
    step: "۰۳",
    title: "ارسال تخصصی و ترخیص",
    detail: "بسته به وزن و ابعاد، مرسوله از مسیر هوایی سریع یا کارگو تخصصی وارد ایران می‌شود.",
    icon: AirplaneTilt,
  },
  {
    step: "۰۴",
    title: "تحویل در سراسر ایران",
    detail: "پس از ورود به انبار تهران، بسته با بیمه‌نامه معتبر به نشانی شما در هر شهری ارسال می‌شود.",
    icon: MapPin,
  },
];

export function ImportTimeline() {
  const [activeTab, setActiveTab] = useState<"fast-air" | "standard-cargo">("fast-air");

  return (
    <section id="import-process" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5">
      <div className="rounded-3xl bg-pine text-canvas px-5 sm:px-9 lg:px-12 py-9 sm:py-12 space-y-6">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-black text-canvas">
              از دبی تا نشانی شما
            </h2>
            <p className="text-sm text-canvas/80 leading-relaxed">
              تحویل بین ۲ تا ۴ هفته طول می‌کشد. زمان تحویل هر کالا را روی کارت محصول و در سبد سفارش ببینید.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:w-fit rounded-2xl border border-canvas/20 bg-pine-light/40 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("fast-air")}
              aria-pressed={activeTab === "fast-air"}
              className={`min-h-11 rounded-xl px-2.5 sm:px-4 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === "fast-air"
                  ? "bg-lime text-ink"
                  : "text-canvas/80 hover:text-canvas"
              }`}
            >
              هوایی · ۲ تا ۳ هفته
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("standard-cargo")}
              aria-pressed={activeTab === "standard-cargo"}
              className={`min-h-11 rounded-xl px-2.5 sm:px-4 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === "standard-cargo"
                  ? "bg-lime text-ink"
                  : "text-canvas/80 hover:text-canvas"
              }`}
            >
              کارگو · ۳ تا ۴ هفته
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 rounded-2xl bg-pine-light/60 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          {activeTab === "fast-air" ? (
            <>
              <div className="space-y-1">
                <span className="text-xs font-bold text-lime">اقلام زیر ۳ کیلوگرم و کم‌حجم</span>
                <h3 className="text-base sm:text-lg font-bold text-canvas">
                  سرشعله و ظروف تیتانیوم، چراغ کمپ، پوشاک فنی، صندلی سبک و کوله‌پشتی
                </h3>
              </div>
              <div className="text-xs sm:text-sm rounded-xl bg-pine border border-canvas/20 px-4 py-2.5 shrink-0">
                زمان تحویل از ثبت سفارش: <strong className="text-canvas">۱۴ تا ۲۱ روز کاری</strong>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <span className="text-xs font-bold text-lime">تجهیزات حجیم، عایق‌دار و اکسپدیشن</span>
                <h3 className="text-base sm:text-lg font-bold text-canvas">
                  چادرهای چهارفصل با تیرک بلند، کیسه‌خواب‌های حجیم پر و یخچال‌های ۴۵ لیتری
                </h3>
              </div>
              <div className="text-xs sm:text-sm rounded-xl bg-pine border border-canvas/20 px-4 py-2.5 shrink-0">
                زمان تحویل از ثبت سفارش: <strong className="text-canvas">۲۱ تا ۲۸ روز کاری</strong>
              </div>
            </>
          )}
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {STAGES.map((stage) => {
            const IconComponent = stage.icon;
            return (
              <li
                key={stage.step}
                className="rounded-2xl border border-canvas/15 p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-black text-lime">{stage.step}</span>
                  <IconComponent aria-hidden="true" className="size-5 text-canvas/75" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-canvas">{stage.title}</h3>
                  <p className="text-xs sm:text-sm text-canvas/75 leading-relaxed">
                    {stage.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
