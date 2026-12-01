const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function formatToman(amount: number): string {
  const safeAmount = Math.max(0, Math.round(amount));
  const formatted = safeAmount.toLocaleString("en-US");
  return `${toPersianDigits(formatted)} تومان`;
}

export function formatTemperatureC(celsius: number): string {
  const magnitude = toPersianDigits(String(Math.abs(celsius)).replace(".", "٫"));
  return `${celsius < 0 ? "منفی " : ""}${magnitude} درجهٔ سانتی‌گراد`;
}

export function formatWeight(grams: number): string {
  if (grams >= 1000) {
    const kg = (grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1);
    return `${toPersianDigits(kg)} کیلوگرم`;
  }
  return `${toPersianDigits(grams)} گرم`;
}

export function getEstimatedJalaliRange(
  minWeeks: number,
  maxWeeks: number,
  baseDate: Date = new Date()
): string {
  const msPerDay = 24 * 60 * 60 * 1000;
  const startDate = new Date(baseDate.getTime() + minWeeks * 7 * msPerDay);
  const endDate = new Date(baseDate.getTime() + maxWeeks * 7 * msPerDay);

  const formatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "long",
  });

  return `${formatter.format(startDate)} تا ${formatter.format(endDate)}`;
}
