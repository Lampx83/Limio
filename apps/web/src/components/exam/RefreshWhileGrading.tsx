"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Bài chấm máy xong sau khi nộp vài giây: tự tải lại dữ liệu trong khoảng nửa phút, sau đó thôi (đề còn câu giảng viên chấm). */
export default function RefreshWhileGrading() {
  const router = useRouter();
  useEffect(() => {
    let left = 12;
    const id = setInterval(() => {
      router.refresh();
      if (--left <= 0) clearInterval(id);
    }, 2500);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
