"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/apiUrl";

export default function PlacementRetakeButton({ courseId, userId }: { courseId: string; userId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  async function grant() {
    setState("busy");
    const res = await fetch(apiUrl(`/api/courses/${courseId}/placement`), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId }) }).catch(() => null);
    if (!res?.ok) return setState("error");
    router.refresh();
  }
  return (
    <div className="mt-3">
      <button type="button" onClick={() => void grant()} disabled={state === "busy"} className="btn-secondary btn-sm">
        {state === "busy" ? "Đang mở…" : "Cho làm lại"}
      </button>
      {state === "error" && <p role="alert" className="mt-2 text-sm text-danger-600">Chưa mở được. Tải lại trang rồi thử lại.</p>}
    </div>
  );
}
