"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/apiUrl";
import { useT } from "@/lib/i18n/client";

/** Bật/tắt thư nhắc ôn thẻ của một khoá. Mặc định tắt; người học tự bật. */
export default function ReviewReminderToggle({ courseId, initial }: { courseId: string; initial: boolean }) {
  const t = useT();
  const [on, setOn] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function change(enabled: boolean) {
    setSaving(true);
    setFailed(false);
    setOn(enabled);
    const ok = await fetch(apiUrl(`/api/courses/${courseId}/flashcards/reminder`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled }),
    })
      .then((r) => r.ok)
      .catch(() => false);
    if (!ok) {
      setOn(!enabled);
      setFailed(true);
    }
    setSaving(false);
  }

  return (
    <div className="mt-8 rounded-lg border border-token p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-1 h-4 w-4" checked={on} disabled={saving} onChange={(e) => change(e.target.checked)} />
        <span>
          <span className="text-body block font-medium">{t("learn.flash.reminder.label")}</span>
          <span className="text-meta block">{t("learn.flash.reminder.hint")}</span>
        </span>
      </label>
      {failed && <p role="alert" className="banner-danger mt-3">{t("learn.flash.reminder.failed")}</p>}
    </div>
  );
}
