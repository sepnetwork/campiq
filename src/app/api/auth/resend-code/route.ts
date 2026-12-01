import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { resendVerificationCode } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  try {
    const result = await resendVerificationCode(email);
    if (result.kind === "ok") {
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    const status =
      result.kind === "rate_limited" || result.kind === "cooldown" ? 429
      : result.kind === "mailer_unavailable" ? 503
      : 400;
    return NextResponse.json({ error: result.error }, { status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ارسال مجدد کد انجام نشد." }, { status: 503 });
  }
}
