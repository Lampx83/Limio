"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/apiUrl";

const HEARTBEAT_MS = 10_000;
const NOTICE_MS = 8_000;

/**
 * Thời lượng của lượt vấn đáp đang thi, kèm nhịp tim cho trang Live. Giảng viên cộng giờ thì
 * `durationSec` tăng theo nhịp tim kế tiếp, không phải tải lại trang (tải lại sẽ mất chữ đang gõ).
 */
export function useOralClock({
  attemptId,
  initialDurationSec,
  disabled,
  onExtended,
}: {
  attemptId: string;
  initialDurationSec: number;
  /** Bản thử của giảng viên: không có lượt thi trên máy chủ. */
  disabled?: boolean;
  onExtended?: () => void;
}) {
  const [durationSec, setDurationSec] = useState(initialDurationSec);
  const [addedMinutes, setAddedMinutes] = useState<number | null>(null);
  const durationRef = useRef(initialDurationSec);
  const extendedRef = useRef(onExtended);
  extendedRef.current = onExtended;

  const request = useCallback(
    async (method: "GET" | "POST") => {
      try {
        const res = await fetch(apiUrl(`/api/exam-attempts/${attemptId}/heartbeat`), { method });
        if (!res.ok) return;
        const next = ((await res.json()) as { durationSec?: number }).durationSec;
        if (typeof next !== "number" || next <= durationRef.current) return;
        // Làm tròn xuống: lượt đã quá hạn được cộng tính từ lúc bấm nên chênh lệch nhỉnh hơn số phút bấm.
        setAddedMinutes(Math.floor((next - durationRef.current) / 60));
        durationRef.current = next;
        setDurationSec(next);
        extendedRef.current?.();
      } catch {
        // Mất mạng: nhịp sau thử lại.
      }
    },
    [attemptId],
  );

  useEffect(() => {
    if (disabled) return;
    void request("POST");
    const t = setInterval(() => void request("POST"), HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [disabled, request]);

  useEffect(() => {
    if (addedMinutes === null) return;
    const t = setTimeout(() => setAddedMinutes(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [addedMinutes]);

  /** Hỏi máy chủ ngay lúc đồng hồ về 0. Trả true nếu hạn đã được nới (đừng kết thúc buổi). */
  const refresh = useCallback(async () => {
    if (disabled) return false;
    const before = durationRef.current;
    await request("GET");
    return durationRef.current > before;
  }, [disabled, request]);

  return { durationSec: disabled ? initialDurationSec : durationSec, addedMinutes, refresh };
}
