import { NextResponse } from "next/server";
import { confirmZibalPayment, zibalConfig } from "@/lib/zibal";

export async function GET(request: Request) {
  const config = zibalConfig();
  if (!config) return NextResponse.json({ error: "درگاه تنظیم نشده است." }, { status: 503 });
  const target = new URL("/payment/result", config.origin);
  try {
    const token = new URL(request.url).searchParams.get("trackId") ?? "";
    const id = await confirmZibalPayment(token);
    if (id) target.searchParams.set("receipt", id);
    return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "نتیجهٔ پرداخت هنوز قابل بررسی نیست. همین صفحه را دوباره باز کن." }, { status: 503 });
  }
}
