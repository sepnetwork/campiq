import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { loginCustomer } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const password = typeof body?.password === "string" ? body.password : "";
  try {
    const result = await loginCustomer({ email, password });
    if (result.kind === "ok") {
      return NextResponse.json({ user: result.user }, { headers: { "Cache-Control": "no-store" } });
    }
    if (result.kind === "unverified") {
      return NextResponse.json(
        { error: result.error, verificationRequired: true, email: result.email },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      { error: result.error },
      { status: result.kind === "rate_limited" ? 429 : 401, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "ورود انجام نشد. دوباره امتحان کن." }, { status: 503 });
  }
}
