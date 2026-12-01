import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { isMailerConfigured } from "@/lib/mailer";
import { pricingProfile } from "@/lib/pricing-profile";
import { refreshExchangeRates, savePricingProfile } from "../actions";

function NumberField({ name, label, value, optional = false }: { name: string; label: string; value: number; optional?: boolean }) {
  return <label className="grid gap-1 text-sm font-semibold">{label}
    <input required={!optional} dir="ltr" name={name} defaultValue={optional && !value ? "" : value}
      inputMode="decimal" className="min-h-11 w-full rounded-xl border border-rule bg-white px-3" />
  </label>;
}

export default async function AdminSettings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const profile = await pricingProfile();
  const params = await searchParams;
  const ratesProvider = Boolean(process.env.NAVASAN_API_KEY?.trim());
  const zibal = process.env.ZIBAL_MERCHANT?.trim();
  const zibalConfigured = Boolean(zibal && process.env.CAMPIQ_SITE_URL?.trim());
  return (
    <section className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7">
      <Link href="/admin" className="text-sm font-bold text-ember">بازگشت به مدیریت</Link>
      <h1 className="text-3xl font-black">ارز، ارسال و پرداخت</h1>
      {params.saved && <p role="status" className="text-sm font-bold text-verified">تنظیمات ذخیره شد.</p>}
      {params.error && <p role="alert" className="text-sm text-ember">اعداد واردشده را بررسی کن.</p>}
      {params.ratesError && <p role="alert" className="text-sm text-ember">نرخ معتبر از نوسان دریافت نشد. نرخ قبلی حفظ شد.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stage p-4 text-sm">
        <p>منبع نرخ: {profile.rateSource === "navasan" ? "نوسان" : profile.rateSource === "manual" ? "ورود دستی" : "مقدار اولیه"}
          {profile.ratesUpdatedAt && " · " + new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(profile.ratesUpdatedAt))}
        </p>
        {ratesProvider && <form action={refreshExchangeRates}><button className="rounded-xl bg-pine px-4 py-2 font-bold text-white cursor-pointer">دریافت نرخ روز از نوسان</button></form>}
        {!ratesProvider && <p className="text-xs text-muted">برای دریافت از نوسان، کلید سرویس را در تنظیمات سرور وارد کن.</p>}
      </div>
      <form action={savePricingProfile} className="space-y-5">
        <fieldset className="grid gap-3 rounded-2xl border border-rule bg-surface p-5 sm:grid-cols-4">
          <legend className="px-2 font-bold">نرخ هر واحد به تومان</legend>
          <NumberField name="USD" label="دلار آمریکا" value={profile.rates.USD} />
          <NumberField name="AED" label="درهم امارات" value={profile.rates.AED} />
          <NumberField name="EUR" label="یورو" optional value={profile.rates.EUR} />
          <NumberField name="GBP" label="پوند" optional value={profile.rates.GBP} />
        </fieldset>
        <fieldset className="space-y-4 rounded-2xl border border-rule bg-surface p-5">
          <legend className="px-2 font-bold">فرمول قیمت‌گذاری</legend>
          <p className="text-sm text-muted">قیمت نهایی کالا پس از تبدیل ارز با افزودن درصد زیر محاسبه می‌شود.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField name="margin" label="درصد اضافه به قیمت کالا" value={profile.margin} />
            <NumberField name="roundTo" label="واحد گرد کردن، تومان" value={profile.roundTo} />
          </div>
        </fieldset>
        <button className="rounded-xl bg-pine px-5 py-3 text-sm font-bold text-white cursor-pointer">ذخیرهٔ نرخ و فرمول</button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-rule bg-surface p-5">
          <h2 className="font-bold">درگاه پرداخت آنلاین</h2>
          <p className="mt-1 text-sm text-muted">{zibalConfigured ? zibal === "zibal" ? "درگاه در حالت آزمایشی تنظیم شده است." : "مرچنت و نشانی برگشت تنظیم شده‌اند." : "مرچنت یا نشانی عمومی برگشت در تنظیمات سرور وارد نشده است."}</p>
        </div>
        <div className="rounded-2xl border border-rule bg-surface p-5">
          <h2 className="font-bold">سرویس ارسال ایمیل</h2>
          <p className="mt-1 text-sm text-muted">{isMailerConfigured() ? "پیکربندی ارسال ایمیل ثبت‌نام و لینک پرداخت فعال است." : "تنظیمات ارسال ایمیل هنوز در متغیرهای سرور کامل نشده است."}</p>
        </div>
      </div>
    </section>
  );
}
