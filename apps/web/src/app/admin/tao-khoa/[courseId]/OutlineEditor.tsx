"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/apiUrl";
import { lessonCount, type CourseOutline } from "@/lib/courseFactory/outline";
import { confirmOutlineAction, saveOutlineAction } from "../actions";

const ERRORS: Record<string, string> = {
  openai_not_configured: "Máy chủ chưa cấu hình AI.",
  global_token_cap: "Đã hết hạn mức AI hôm nay. Mai soạn tiếp được.",
};
const FAILED = "AI chưa soạn được. Dàn bài đang có vẫn giữ nguyên, bấm thử lại.";

/** Bước 2: AI soạn dàn bài, sửa tay hoặc ghi yêu cầu để soạn lại, rồi chốt. */
export function OutlineEditor({ courseId, initial }: { courseId: string; initial: CourseOutline }) {
  const router = useRouter();
  const [outline, setOutline] = useState(initial);
  const [request, setRequest] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState("");
  const [confirming, startConfirm] = useTransition();
  const busy = drafting || confirming;
  const empty = outline.chapters.length === 0;

  function save(next: CourseOutline) {
    saveOutlineAction(courseId, next).catch(() => setError("Chưa lưu được thay đổi. Kiểm tra mạng rồi sửa lại."));
  }
  function change(next: CourseOutline, now = false) {
    setOutline(next);
    if (now) save(next);
  }
  const setChapter = (i: number, chapter: CourseOutline["chapters"][number] | null, now = false) =>
    change({ chapters: outline.chapters.flatMap((c, n) => (n !== i ? [c] : chapter ? [chapter] : [])) }, now);

  async function draft() {
    setDrafting(true);
    setError("");
    try {
      const res = await fetch(apiUrl(`/api/admin/tao-khoa/${courseId}/outline`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: request || undefined, current: empty ? undefined : outline }),
      });
      // Phản hồi là các dòng JSON: ping giữ kết nối, dòng cuối là kết quả.
      const lines = (await res.text()).trim().split("\n");
      const last = JSON.parse(lines[lines.length - 1] ?? "{}") as { type?: string; outline?: CourseOutline; error?: string };
      if (last.type === "done" && last.outline) {
        setOutline(last.outline);
        setRequest("");
      } else setError(ERRORS[last.error ?? ""] ?? FAILED);
    } catch {
      setError(FAILED);
    }
    setDrafting(false);
  }

  // Vừa khai báo xong thì soạn luôn, khỏi bấm thêm một nút.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || initial.chapters.length) return;
    started.current = true;
    void draft();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy một lần khi mở trang
  }, []);

  return (
    <div className="space-y-3">
      {outline.chapters.map((chapter, i) => (
        <section key={i} className="card space-y-2">
          <div className="flex items-center gap-2">
            <span className="shrink-0 font-semibold">Chương {i + 1}</span>
            <input
              className="input min-w-0 flex-1 font-semibold"
              aria-label={`Tên chương ${i + 1}`}
              value={chapter.title}
              disabled={busy}
              onChange={(e) => setChapter(i, { ...chapter, title: e.target.value })}
              onBlur={() => save(outline)}
            />
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setChapter(i, null, true)}>Bỏ chương</button>
          </div>
          <ol className="space-y-1">
            {chapter.lessons.map((lesson, j) => (
              <li key={j} className="flex items-center gap-2 sm:pl-6">
                <span className="w-14 shrink-0 text-sm text-muted">Bài {j + 1}</span>
                <input
                  className="input min-w-0 flex-1"
                  aria-label={`Tên bài ${j + 1} của chương ${i + 1}`}
                  value={lesson}
                  disabled={busy}
                  onChange={(e) => setChapter(i, { ...chapter, lessons: chapter.lessons.map((l, n) => (n === j ? e.target.value : l)) })}
                  onBlur={() => save(outline)}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={`Bỏ bài ${j + 1} của chương ${i + 1}`}
                  disabled={busy}
                  onClick={() => setChapter(i, { ...chapter, lessons: chapter.lessons.filter((_, n) => n !== j) }, true)}
                >
                  Bỏ
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setChapter(i, { ...chapter, lessons: [...chapter.lessons, ""] })}>
            Thêm bài
          </button>
        </section>
      ))}

      {!empty && (
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => change({ chapters: [...outline.chapters, { title: "", lessons: [""] }] })}>
          Thêm chương
        </button>
      )}

      <div className="card space-y-3">
        <div>
          <label className="label" htmlFor="request">{empty ? "Muốn dàn bài thế nào (không bắt buộc)" : "Muốn sửa gì thì ghi vào đây"}</label>
          <textarea
            id="request"
            className="input w-full"
            rows={2}
            maxLength={2000}
            value={request}
            disabled={busy}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="Ví dụ: thêm một bài ôn cuối mỗi chương"
          />
        </div>
        {error && <p role="alert" className="banner-danger">{error}</p>}
        {drafting && <p role="status" className="banner-info">AI đang soạn, thường mất khoảng một phút; tài liệu dài thì lâu hơn vì AI đọc hết cả cuốn.</p>}
        <div className="flex flex-wrap gap-2">
          {!empty && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || lessonCount(outline) === 0}
              onClick={() =>
                startConfirm(async () => {
                  try {
                    await confirmOutlineAction(courseId, outline);
                    router.refresh();
                  } catch {
                    setError("Chưa chốt được. Kiểm tra mỗi chương có tên và ít nhất một bài, rồi bấm lại.");
                  }
                })
              }
            >
              {confirming ? "Đang tạo chương, bài" : `Chốt dàn bài (${lessonCount(outline)} bài)`}
            </button>
          )}
          <button type="button" className={`btn ${empty ? "btn-primary" : "btn-secondary"}`} disabled={busy} onClick={draft}>
            {drafting ? "Đang soạn" : empty ? "AI soạn dàn bài" : "AI soạn lại"}
          </button>
        </div>
      </div>
    </div>
  );
}
