import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { beginTokenZibalPayment, verifyTokenPayment } from "@/lib/zibal";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  const action = body?.action === "verify" ? "verify" : "pay";
  try {
    if (action === "verify") {
      await verifyTokenPayment(token);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    const payment = await beginTokenZibalPayment(token);
    return NextResponse.json(payment, {
      status: "paymentUrl" in payment && payment.paymentUrl ? 200 : 409,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "ارتباط با درگاه پرداخت برقرار نشد." }, { status: 503 });
  }
}
