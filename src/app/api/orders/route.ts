import { NextResponse } from "next/server";
import { createOrder, orderInput } from "@/lib/orders";
import { isSameOriginRequest } from "@/lib/request-origin";
import { currentUser } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "برای ثبت سفارش ابتدا وارد حساب کاربری شوید." }, { status: 401 });
  }
  const raw = await request.text();
  if (raw.length > 18_000) return NextResponse.json({ error: "درخواست بیش از حد بزرگ است." }, { status: 413 });
  let input;
  try {
    input = orderInput(JSON.parse(raw));
  } catch {
    input = null;
  }
  if (!input) return NextResponse.json({ error: "اطلاعات سفارش یا نشانی ارسال کامل نیست." }, { status: 400 });
  try {
    const result = await createOrder(input, { id: user.id, email: user.email });
    if (result.kind === "invalid_address") {
      return NextResponse.json({ error: "آدرس انتخاب‌شده معتبر نیست." }, { status: 400 });
    }
    if (result.kind === "changed") {
      return NextResponse.json({ prices: result.prices, error: "قیمت یا وضعیت تأمین کالا تغییر کرده است. سبد را بررسی کن." }, { status: 409 });
    }
    if (result.kind === "duplicate") {
      return NextResponse.json({ error: "سفارشی با این شناسه قبلاً ثبت شده است." }, { status: 409 });
    }
    return NextResponse.json({ code: result.code, totalToman: result.totalToman, sourceTotals: result.sourceTotals }, { status: 201 });
  } catch {
    console.error("[Campiq] Could not register an order.");
    return NextResponse.json({ error: "ثبت سفارش انجام نشد. دوباره امتحان کن." }, { status: 503 });
  }
}
