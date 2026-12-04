"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/apiUrl";

/** Nút học viên tự rời khoá (gỡ ghi danh). Không xoá dữ liệu học tập: chỉ chuyển trạng thái. */
export default function LeaveCourseButton({ courseSlug }: { courseSlug: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLeave() {
    if (
      !confirm(
        "Rời khoá học này? Bạn sẽ không còn vào được bài học cho tới khi ghi danh lại. Tiến độ học vẫn được giữ.",
      )
    )
      return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/courses/${courseSlug}/enroll`), { method: "DELETE" });
      if (!res.ok) {
        setError("Không rời được khoá. Thử lại sau.");
        return;
      }
      router.push(`/catalog/${courseSlug}`);
      router.refresh();
    } catch {
      setError("Lỗi mạng. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="text-base font-semibold">Rời khoá học</h2>
      <p className="mt-1 text-xs text-faint">
        Tiến độ học vẫn được giữ. Bạn có thể ghi danh lại bất cứ lúc nào.
      </p>
      <button
        type="button"
        onClick={handleLeave}
        disabled={busy}
        className="mt-3 w-full rounded-lg border border-token px-3 py-2 text-sm font-medium text-danger-700 hover:bg-danger-50 disabled:opacity-60"
      >
        {busy ? "Đang rời khoá…" : "Rời khoá"}
      </button>
      {error && <p className="mt-2 text-xs text-danger-700">{error}</p>}
    </section>
  );
}
