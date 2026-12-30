"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ListeningPart, ListeningView } from "@feedbackme/core-lms";
import { apiUrl } from "@/lib/apiUrl";

const DRAFT_DELAY_MS = 800;
const ERRORS: Record<string, string> = {
  post_locked: "Bạn đã bắt đầu bài sau nên phiếu của bài này không sửa được nữa.",
  file_too_large: "Bản ghi quá lớn. Bạn hãy ghi lại ngắn hơn.",
  unsupported_media_type: "Trình duyệt này ghi âm ở định dạng Limio chưa nhận. Bạn thử trình duyệt khác, hoặc bấm “Tôi đã đọc theo”.",
  unauthorized: "Phiên đăng nhập đã hết. Bạn hãy đăng nhập lại; phần đã lưu vẫn còn.",
};
const FALLBACK = "Chưa lưu được. Bạn kiểm tra kết nối mạng rồi thử lại.";

/** Trạng thái của bài nghe: gọi máy chủ, giữ chữ đang gõ và tự lưu nháp. */
export function useListening(initial: ListeningView) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const pending = useRef(new Map<string, { dialogueId: string; part: ListeningPart; values: Record<string, string>; timer: ReturnType<typeof setTimeout> }>());
  const steps = useRef(initial.steps.done);
  const url = `/api/listening/${initial.contentItemId}`;

  const send = useCallback(
    async (key: string, path: string, init: RequestInit): Promise<boolean> => {
      setBusy(key);
      setError(null);
      try {
        const res = await fetch(apiUrl(path), { method: "POST", ...init });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body) {
          setError(ERRORS[body?.error as string] ?? FALLBACK);
          return false;
        }
        const next = body as ListeningView;
        setView(next);
        // Thanh tiến độ của bài do trang dựng ở máy chủ: chỉ nạp lại khi số phần đã xong đổi.
        if (next.steps.done !== steps.current) {
          steps.current = next.steps.done;
          router.refresh();
        }
        return true;
      } catch {
        setError(FALLBACK);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [router],
  );
  const act = useCallback((key: string, body: object) => send(key, url, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), [send, url]);

  const flush = useCallback(
    (id: string) => {
      const p = pending.current.get(id);
      if (!p) return;
      clearTimeout(p.timer);
      pending.current.delete(id);
      void fetch(apiUrl(url), {
        method: "POST",
        keepalive: true, // rời trang giữa chừng vẫn lưu
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "draft", dialogueId: p.dialogueId, part: p.part, values: p.values }),
      }).then((r) => { if (!r.ok) setError(FALLBACK); }, () => setError(FALLBACK));
    },
    [url],
  );
  useEffect(() => {
    const all = () => [...pending.current.keys()].forEach(flush);
    window.addEventListener("pagehide", all);
    return () => {
      window.removeEventListener("pagehide", all);
      all();
    };
  }, [flush]);

  const valuesOf = (dialogueId: string, part: ListeningPart): Record<string, string> => ({
    ...view.dialogues.find((d) => d.id === dialogueId)?.[part].values,
    ...drafts[`${dialogueId}:${part}`],
  });
  const type = (dialogueId: string, part: ListeningPart, rowId: string, value: string) => {
    const id = `${dialogueId}:${part}`;
    const values = { ...valuesOf(dialogueId, part), [rowId]: value };
    setDrafts((d) => ({ ...d, [id]: values }));
    const old = pending.current.get(id);
    if (old) clearTimeout(old.timer);
    pending.current.set(id, { dialogueId, part, values, timer: setTimeout(() => flush(id), DRAFT_DELAY_MS) });
  };
  const check = (dialogueId: string, part: ListeningPart, reveal = false) => {
    const id = `${dialogueId}:${part}`;
    const p = pending.current.get(id);
    if (p) clearTimeout(p.timer);
    pending.current.delete(id); // lần kiểm tra gửi kèm chữ mới nhất
    const attempt = view.dialogues.find((d) => d.id === dialogueId)![part].checks;
    return act(`check:${id}`, { action: "check", dialogueId, part, values: valuesOf(dialogueId, part), attempt, ...(reveal ? { reveal } : {}) });
  };
  const uploadRecording = (dialogueId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return send(`shadow:${dialogueId}`, `${url}/recording/${dialogueId}`, { body: form });
  };
  const reset = async () => {
    if (await act("reset", { action: "reset" })) setDrafts({});
  };
  return { view, busy, error, act, type, check, valuesOf, uploadRecording, reset };
}
export type ListeningApi = ReturnType<typeof useListening>;
