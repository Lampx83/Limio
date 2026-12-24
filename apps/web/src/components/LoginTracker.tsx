"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { finishLogin } from "@/lib/analytics";

/** Ghi sự kiện GA "login" khi quay về từ Google/Microsoft hoặc sau đăng nhập bằng mật khẩu. Header có `data-user-menu` nghĩa là đã vào. */
export default function LoginTracker() {
  const pathname = usePathname();
  useEffect(() => {
    finishLogin(document.querySelector("[data-user-menu]") !== null);
  }, [pathname]);
  return null;
}
