import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { registerCustomer } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "اطلاعات ثبت‌نام معتبر نیست." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = typeof body.fullName === "string" ? body.fullName : "";

  try {
    const result = await registerCustomer({ email, password, fullName });
    if (result.kind === "ok") {
      return NextResponse.json({ email: result.email, verificationRequired: true }, { status: 201, headers: { "Cache-Control": "no-store" } });
    }
    const status =
      result.kind === "rate_limited" || result.kind === "cooldown" ? 429
      : result.kind === "already_exists" ? 409
      : result.kind === "mailer_unavailable" ? 503
      : 400;
    return NextResponse.json({ error: result.error }, { status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ثبت‌نام انجام نشد. دوباره امتحان کن." }, { status: 503 });
  }
}
