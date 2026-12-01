import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { logoutUser } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  await logoutUser();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
