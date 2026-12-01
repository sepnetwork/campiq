import { NextResponse } from "next/server";
import { currentUser } from "@/lib/user-auth";

export async function GET() {
  try {
    const user = await currentUser();
    return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
