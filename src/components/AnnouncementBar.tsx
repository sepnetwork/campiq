import Link from "next/link";
import { Truck } from "@phosphor-icons/react/dist/ssr";

export function AnnouncementBar() {
  return (
    <div className="bg-pine text-canvas text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-center sm:justify-between gap-3">
        <p className="flex items-center gap-2 font-medium">
          <Truck aria-hidden="true" className="size-4 text-lime" />
          ارسال مستقیم از امارات · تحویل ۲ تا ۴ هفته در ایران
        </p>
        <Link
          href="/#import-process"
          className="hidden sm:inline text-canvas/85 hover:text-lime transition-colors"
        >
          جزئیات ارسال
        </Link>
      </div>
    </div>
  );
}
