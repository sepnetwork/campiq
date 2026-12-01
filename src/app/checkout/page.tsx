import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listUserAddresses } from "@/lib/addresses";
import { currentUser } from "@/lib/user-auth";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "تکمیل اطلاعات ارسال و ثبت سفارش | کمپیک",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const user = await currentUser();
  if (!user) {
    redirect("/auth?next=/checkout");
  }
  const addresses = await listUserAddresses(user.id);
  return <CheckoutClient user={user} initialAddresses={addresses} />;
}
