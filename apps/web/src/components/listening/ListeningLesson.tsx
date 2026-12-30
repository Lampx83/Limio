"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import type { ListeningView } from "@feedbackme/core-lms";
import { useListening } from "./useListening";
import PreStage from "./PreStage";
import WhileStage, { dialogueDone } from "./WhileStage";
import PostStage from "./PostStage";

type Stage = "pre" | "while" | "post";

/** Bài nghe ba giai đoạn của A2 Listening Practice. Đáp án và lời thoại do máy chủ quyết định khi nào gửi, không ẩn ở đây. */
export default function ListeningLesson({ initial }: { initial: ListeningView }) {
  const api = useListening(initial);
  const { view } = api;
  const finished = view.dialogues.filter(dialogueDone).length;
  const [stage, setStage] = useState<Stage>(!initial.pre ? "pre" : initial.post && finished === initial.dialogues.length ? "post" : "while");
  const top = useRef<HTMLDivElement>(null);
  const go = (s: Stage) => {
    setStage(s);
    top.current?.scrollIntoView({ block: "start" });
  };
  const stages: Array<{ key: Stage; name: string; note: string; done: boolean; locked: boolean }> = [
    { key: "pre", name: "Pre", note: "Chuẩn bị, 5 phút", done: !!view.pre, locked: false },
    { key: "while", name: "While", note: view.pre ? `Xong ${finished}/${view.dialogues.length} hội thoại` : "Nghe, 35 phút", done: finished === view.dialogues.length, locked: !view.pre },
    { key: "post", name: "Post", note: "Nhìn lại, 10 phút", done: !!view.post, locked: !view.postOpen },
  ];
  return (
    <div ref={top} data-lesson-practice className="scroll-mt-24 space-y-6 pt-4">
      {view.role === "staff" && (
        <div className="banner-info flex-wrap items-center">
          <p className="min-w-0 flex-1 basis-60">Bạn đang làm thử với quyền người dạy. Bài làm được lưu để bạn đi hết luồng, nhưng không tính vào dữ liệu học của khoá.</p>
          <button type="button" className="btn-secondary min-h-11" disabled={api.busy !== null} onClick={() => { if (confirm("Xoá bài làm thử của bạn và làm lại từ đầu?")) void api.reset().then(() => go("pre")); }}>Làm lại từ đầu</button>
        </div>
      )}
      <nav aria-label="Ba giai đoạn của bài nghe" className="grid grid-cols-3 border-b border-token">
        {stages.map((s) => (
          <button
            key={s.key}
            type="button"
            disabled={s.locked}
            aria-current={stage === s.key ? "step" : undefined}
            onClick={() => go(s.key)}
            className={`-mb-px min-h-14 border-b-4 px-2 pb-2 text-left ${stage === s.key ? "border-brand-600" : "border-transparent text-muted enabled:hover:text-[rgb(var(--text))]"} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            <span className="flex items-center gap-1.5 text-h4">{s.name}{s.done && <Check size={18} aria-label="đã xong" className="text-success-700" />}</span>
            <span className="block text-sm">{s.note}</span>
          </button>
        ))}
      </nav>
      {api.error && <p className="banner-danger" role="alert">{api.error}</p>}
      {stage !== "post" && view.tip && (
        <details open={view.steps.done <= 1} className="rounded-xl border-2 border-brand-600 p-5" data-testid="listening-tip">
          <summary className="cursor-pointer text-h4">Lời nhắc cho bài này</summary>
          <p className="mt-3 text-body">{view.tip.observation}</p>
          {view.tip.items.map((i) => (
            <p key={i.code} className="mt-2 text-body"><strong>{i.name}.</strong> {i.text}</p>
          ))}
        </details>
      )}
      {stage === "pre" && <PreStage key={view.pre ? "done" : "todo"} api={api} onDone={() => go("while")} />}
      {stage === "while" && view.pre && <WhileStage api={api} onPost={() => go("post")} />}
      {stage === "post" && view.postOpen && <PostStage api={api} />}
    </div>
  );
}
