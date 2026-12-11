"use client";

import { useState, useTransition } from "react";
import { tickItem } from "./actions";

/** Một ô tích trong bảng chọn việc, bấm là lưu luôn. */
export function Tick({ course, item, label, checked, text = "Làm" }: { course: string; item: string; label: string; checked: boolean; text?: string }) {
  const [on, setOn] = useState(checked);
  const [failed, setFailed] = useState(false);
  const [saving, start] = useTransition();
  return (
    <label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-token px-2 py-1 font-medium">
      <input
        type="checkbox"
        className="h-5 w-5 accent-emerald-600"
        aria-label={label}
        checked={on}
        disabled={saving}
        onChange={(e) => {
          const value = e.target.checked;
          setOn(value);
          setFailed(false);
          start(async () => {
            try {
              await tickItem(course, item, value);
            } catch {
              setOn(!value);
              setFailed(true);
            }
          });
        }}
      />
      <span>{saving ? "Đang lưu" : text}</span>
      {failed && <span className="text-red-700 dark:text-red-300">chưa lưu được</span>}
    </label>
  );
}
