import { NextResponse } from "next/server";
import { beginZibalPayment, customerOrder, trackingFields, verifyCustomerPayment } from "@/lib/zibal";
import { isSameOriginRequest } from "@/lib/request-origin";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const input = trackingFields(body);
  if (!input) return NextResponse.json({ error: "کد سفارش و شمارهٔ همراه را بررسی کن." }, { status: 400 });
  try {
    if (body.action === "pay") {
      const payment = await beginZibalPayment(input.code, input.phone);
      return NextResponse.json(payment, { status: "paymentUrl" in payment && payment.paymentUrl ? 200 : 409 });
    }
    if (body.action === "verify") await verifyCustomerPayment(input.code, input.phone);
    const order = await customerOrder(input.code, input.phone);
    if (!order) return NextResponse.json({ error: "سفارشی با این اطلاعات پیدا نشد." }, { status: 404 });
    return NextResponse.json({ order }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ارتباط با فروشگاه برقرار نشد. دوباره امتحان کن." }, { status: 503 });
  }
}
