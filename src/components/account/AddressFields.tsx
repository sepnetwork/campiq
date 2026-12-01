"use client";

import React from "react";
import { IRAN_PROVINCES } from "@/config/iran-provinces";

export interface AddressFormValues {
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  deliveryNote: string;
  isDefault: boolean;
}

export const EMPTY_ADDRESS_FORM: AddressFormValues = {
  label: "",
  recipientName: "",
  phone: "",
  province: "تهران",
  city: "",
  postalCode: "",
  address: "",
  deliveryNote: "",
  isDefault: false,
};

export function AddressFields({
  values,
  onChange,
  showLabel = true,
  showDefaultCheckbox = true,
  idPrefix = "addr",
}: {
  values: AddressFormValues;
  onChange: (next: AddressFormValues) => void;
  showLabel?: boolean;
  showDefaultCheckbox?: boolean;
  idPrefix?: string;
}) {
  const inputClass =
    "w-full h-11 rounded-xl border border-rule bg-canvas px-3 text-sm text-ink focus:outline-none focus:border-pine";

  return (
    <div className="space-y-3.5">
      {showLabel && (
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-label`} className="block text-xs font-bold text-ink">
            عنوان آدرس (اختیاری)
          </label>
          <input
            id={`${idPrefix}-label`}
            type="text"
            maxLength={40}
            value={values.label}
            onChange={(e) => onChange({ ...values, label: e.target.value })}
            placeholder="مثلاً منزل، محل کار"
            className={inputClass}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-name`} className="block text-xs font-bold text-ink">
            نام و نام خانوادگی تحویل‌گیرنده
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            required
            minLength={3}
            maxLength={100}
            value={values.recipientName}
            onChange={(e) => onChange({ ...values, recipientName: e.target.value })}
            placeholder="مثلاً سارا احمدی"
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-phone`} className="block text-xs font-bold text-ink">
            شماره همراه
          </label>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            dir="ltr"
            required
            maxLength={11}
            value={values.phone}
            onChange={(e) => onChange({ ...values, phone: e.target.value })}
            placeholder="09123456789"
            className={inputClass + " text-start"}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-province`} className="block text-xs font-bold text-ink">
            استان
          </label>
          <select
            id={`${idPrefix}-province`}
            required
            value={values.province}
            onChange={(e) => onChange({ ...values, province: e.target.value })}
            className={inputClass}
          >
            {IRAN_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-city`} className="block text-xs font-bold text-ink">
            شهر
          </label>
          <input
            id={`${idPrefix}-city`}
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={values.city}
            onChange={(e) => onChange({ ...values, city: e.target.value })}
            placeholder="تهران، شیراز…"
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-postal`} className="block text-xs font-bold text-ink">
            کد پستی (۱۰ رقم)
          </label>
          <input
            id={`${idPrefix}-postal`}
            type="text"
            dir="ltr"
            inputMode="numeric"
            required
            maxLength={10}
            value={values.postalCode}
            onChange={(e) => onChange({ ...values, postalCode: e.target.value })}
            placeholder="1234567890"
            className={inputClass + " text-start"}
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${idPrefix}-address`} className="block text-xs font-bold text-ink">
          نشانی کامل پستی
        </label>
        <textarea
          id={`${idPrefix}-address`}
          rows={3}
          required
          minLength={8}
          maxLength={600}
          value={values.address}
          onChange={(e) => onChange({ ...values, address: e.target.value })}
          placeholder="خیابان، کوچه، پلاک، طبقه و واحد"
          className="w-full rounded-xl border border-rule bg-canvas p-3 text-sm text-ink focus:outline-none focus:border-pine resize-none"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${idPrefix}-note`} className="block text-xs font-bold text-ink">
          توضیحات تکمیلی ارسال (اختیاری)
        </label>
        <input
          id={`${idPrefix}-note`}
          type="text"
          maxLength={300}
          value={values.deliveryNote}
          onChange={(e) => onChange({ ...values, deliveryNote: e.target.value })}
          placeholder="مثلاً هماهنگی پیش از ارسال یا ساعت تحویل"
          className={inputClass}
        />
      </div>

      {showDefaultCheckbox && (
        <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={values.isDefault}
            onChange={(e) => onChange({ ...values, isDefault: e.target.checked })}
            className="size-4 accent-pine"
          />
          <span>انتخاب به عنوان آدرس پیش‌فرض</span>
        </label>
      )}
    </div>
  );
}
