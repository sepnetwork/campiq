import { redirect } from "next/navigation";
import { adminUser } from "@/lib/admin-auth";
import { signIn } from "../actions";

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await adminUser()) redirect("/admin");
  const { error } = await searchParams;
  return (
    <section className="mx-auto max-w-md px-4 py-14">
      <form action={signIn} className="space-y-5 rounded-3xl border border-rule bg-surface p-7">
        <h1 className="text-2xl font-black">ورود به مدیریت کمپیک</h1>
        {error && <p role="alert" className="rounded-xl bg-stage p-3 text-sm">ورود انجام نشد. اطلاعات را بررسی کن و دوباره تلاش کن.</p>}
        <label className="block text-sm font-bold">
          نام کاربری
          <input required name="username" autoComplete="username" maxLength={120} dir="ltr" className="mt-1 h-11 w-full rounded-xl border border-rule px-3" />
        </label>
        <label className="block text-sm font-bold">
          رمز عبور
          <input required name="password" type="password" autoComplete="current-password" maxLength={512} dir="ltr" className="mt-1 h-11 w-full rounded-xl border border-rule px-3" />
        </label>
        <button className="h-11 w-full rounded-xl bg-pine font-bold text-white cursor-pointer">ورود</button>
      </form>
    </section>
  );
}
