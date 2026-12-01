import { NextResponse } from "next/server";
import { createUserAddress, listUserAddresses, parseAddressInput } from "@/lib/addresses";
import { isSameOriginRequest } from "@/lib/request-origin";
import { currentUser } from "@/lib/user-auth";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "برای مشاهدهٔ آدرس‌ها وارد حساب کاربری شوید." }, { status: 401 });
  const addresses = await listUserAddresses(user.id);
  return NextResponse.json({ addresses }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "برای ثبت آدرس وارد حساب کاربری شوید." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const input = parseAddressInput(body);
  if (!input) {
    return NextResponse.json({ error: "اطلاعات آدرس یا کد پستی ۱۰ رقمی معتبر نیست." }, { status: 400 });
  }
  try {
    const result = await createUserAddress(user.id, input);
    if (result.kind === "limit") {
      return NextResponse.json({ error: "حداکثر ۱۰ آدرس قابل ذخیره است." }, { status: 409 });
    }
    return NextResponse.json({ address: result.address }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ذخیرهٔ آدرس انجام نشد." }, { status: 503 });
  }
}
