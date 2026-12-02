import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { sendProductRequestReceivedEmail } from "@/lib/mailer";
import { createProductRequest, parseProductRequestInput } from "@/lib/product-requests";
import { isSameOriginRequest } from "@/lib/request-origin";
import { consumeRateLimit, currentUser } from "@/lib/user-auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  }

  const raw = await request.text();
  if (raw.length > 8_000) {
    return NextResponse.json({ error: "حجم اطلاعات ارسالی بیش از حد مجاز است." }, { status: 413 });
  }

  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }

  const parsed = parseProductRequestInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "unknown";
    const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 32);

    const [ipAllowed, phoneAllowed] = await Promise.all([
      consumeRateLimit(`product-req:ip:${ipHash}`, 8, 900),
      consumeRateLimit(`product-req:phone:${parsed.data.phone}`, 5, 900),
    ]);
    if (!ipAllowed || !phoneAllowed) {
      return NextResponse.json(
        { error: "تعداد درخواست‌های ثبت‌شده زیاد است. لطفاً ۱۵ دقیقه دیگر دوباره تلاش کنید." },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    const user = await currentUser();
    const created = await createProductRequest(parsed.data, user?.id ?? null);

    if (parsed.data.email) {
      void sendProductRequestReceivedEmail({
        to: parsed.data.email,
        fullName: parsed.data.fullName,
        requestCode: created.code,
        productUrl: parsed.data.productUrl,
        storeHost: created.storeHost,
        quantity: parsed.data.quantity,
      });
    }

    return NextResponse.json(
      { code: created.code, storeHost: created.storeHost },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    console.error("[Campiq] Could not create custom product request.");
    return NextResponse.json(
      { error: "ثبت درخواست در حال حاضر انجام نشد. لطفاً کمی بعد دوباره تلاش کنید." },
      { status: 503 }
    );
  }
}
