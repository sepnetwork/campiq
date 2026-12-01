import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { verifyRegistrationCode } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const code = typeof body?.code === "string" ? body.code : "";
  try {
    const result = await verifyRegistrationCode({ email, code });
    if (result.kind === "ok") {
      return NextResponse.json({ user: result.user }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(
      { error: result.error },
      { status: result.kind === "rate_limited" ? 429 : 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "تأیید ایمیل انجام نشد. دوباره امتحان کن." }, { status: 503 });
  }
}
