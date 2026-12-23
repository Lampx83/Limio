"use client";

import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { isFestivePath } from "@/lib/season";
import { setSnowOn, useSnowOn } from "./snowPref";
import XmasTree from "./XmasTree";

/** Cây thông cạnh logo, kiêm nút tắt/bật tuyết rơi. */
export default function XmasTreeToggle() {
  const t = useT();
  const on = useSnowOn();
  const pathname = usePathname() ?? "";
  if (!isFestivePath(pathname)) return null;
  const label = t(on ? "header.snowOff" : "header.snowOn");
  return (
    <button
      type="button"
      onClick={() => setSnowOn(!on)}
      aria-label={label}
      title={label}
      className="hidden shrink-0 rounded-lg p-1 transition-transform hover:scale-110 sm:block"
    >
      <XmasTree className="h-9 w-auto short:h-7" />
    </button>
  );
}
