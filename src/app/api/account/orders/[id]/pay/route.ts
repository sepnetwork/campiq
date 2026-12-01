import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { currentUser } from "@/lib/user-auth";
import { beginUserZibalPayment, verifyUserPayment } from "@/lib/zibal";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const action = body?.action === "verify" ? "verify" : "pay";
  try {
    if (action === "verify") {
      await verifyUserPayment(user.id, id);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    const payment = await beginUserZibalPayment(user.id, id);
    return NextResponse.json(payment, {
      status: "paymentUrl" in payment && payment.paymentUrl ? 200 : 409,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "ارتباط با درگاه پرداخت برقرار نشد." }, { status: 503 });
  }
}
