import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { confirmPasswordReset } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const code = typeof body?.code === "string" ? body.code : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
  try {
    const result = await confirmPasswordReset({ email, code, newPassword });
    if (result.kind === "ok") {
      return NextResponse.json({ user: result.user }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(
      { error: result.error },
      { status: result.kind === "rate_limited" ? 429 : 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "تغییر رمز عبور انجام نشد." }, { status: 503 });
  }
}
