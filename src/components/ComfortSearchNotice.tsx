import { formatTemperatureC } from "@/lib/format";

export function ComfortSearchNotice({ temperature, hasAlternatives }: { temperature: number; hasAlternatives: boolean }) {
  return (
    <p className="rounded-xl border border-rule bg-surface px-4 py-3 text-sm text-ink">
      کیسه‌خوابی با دمای راحتی تأییدشده برای {formatTemperatureC(temperature)} پیدا نشد.
      {hasAlternatives && " گزینه‌های زیر برای دماهای دیگرند."}
    </p>
  );
}
