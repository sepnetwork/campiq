import { NextResponse } from "next/server";
import { deleteUserAddress, parseAddressInput, setDefaultUserAddress, updateUserAddress } from "@/lib/addresses";
import { isSameOriginRequest } from "@/lib/request-origin";
import { currentUser } from "@/lib/user-auth";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);

  if (body && typeof body === "object" && Object.keys(body).length === 1 && body.isDefault === true) {
    const updated = await setDefaultUserAddress(user.id, id);
    if (!updated) return NextResponse.json({ error: "آدرس پیدا نشد." }, { status: 404 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const input = parseAddressInput(body);
  if (!input) {
    return NextResponse.json({ error: "اطلاعات آدرس یا کد پستی ۱۰ رقمی معتبر نیست." }, { status: 400 });
  }
  const address = await updateUserAddress(user.id, id, input);
  if (!address) return NextResponse.json({ error: "آدرس پیدا نشد." }, { status: 404 });
  return NextResponse.json({ address }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });
  const { id } = await context.params;
  const deleted = await deleteUserAddress(user.id, id);
  if (!deleted) return NextResponse.json({ error: "آدرس پیدا نشد." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
