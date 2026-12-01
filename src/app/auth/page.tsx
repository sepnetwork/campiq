import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/user-auth";
import { AuthClient } from "@/components/auth/AuthClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "ورود و ثبت‌نام | کمپیک",
  robots: { index: false, follow: false },
};

function safeNextPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/account";
  }
  return raw;
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const user = await currentUser();
  if (user) {
    redirect(nextPath);
  }

  return (
    <section className="mx-auto max-w-md space-y-5 px-4 py-10">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl sm:text-3xl font-black text-ink">حساب کاربری کمپیک</h1>
        <p className="text-sm text-muted">
          برای ثبت سفارش، ذخیرهٔ آدرس‌های ارسال و پیگیری وضعیت پرداخت وارد شوید یا ثبت‌نام کنید.
        </p>
      </div>
      <AuthClient nextPath={nextPath} />
    </section>
  );
}
