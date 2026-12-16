"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Còn việc đang chờ máy thì tải lại số liệu định kỳ, khỏi phải bấm F5. Đang gõ góp ý thì thôi. */
export function AutoRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!(document.activeElement instanceof HTMLTextAreaElement) && !document.hidden) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
