"use client";

import { groupRailItems, railItemLabel, type RailItem } from "@/lib/examRoomFrame";

/**
 * Cột số câu của phòng thi thử / luyện đề: nhóm theo đoạn, mỗi câu một nút. Trạng thái nói bằng chữ (aria-label)
 * chứ không chỉ bằng màu. docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md (AC1, AC2).
 */
export default function QuestionRail({
  items,
  onJump,
  onAfterJump,
}: {
  items: RailItem[];
  onJump: (questionId: string) => void;
  /** Gọi sau khi nhảy (đóng ngăn kéo ở màn hẹp). */
  onAfterJump?: () => void;
}) {
  const groups = groupRailItems(items);
  const answered = items.filter((i) => i.answered).length;
  return (
    <nav aria-label="Số câu" className="space-y-3" data-testid="question-rail">
      <p className="text-xs text-faint">
        <span className="font-semibold text-emerald-700">{answered}</span> / {items.length} câu đã trả lời
      </p>
      {groups.map((g) => (
        <div key={g.key}>
          <p className="mb-1.5 text-xs font-semibold text-muted">{g.label}</p>
          <div className="grid grid-cols-5 gap-1.5">
            {g.items.map((it) => (
              <button
                key={it.questionId}
                type="button"
                onClick={() => {
                  onJump(it.questionId);
                  onAfterJump?.();
                }}
                aria-label={railItemLabel(it)}
                aria-current={it.active ? "true" : undefined}
                className={[
                  "relative flex h-9 items-center justify-center rounded-lg border text-sm font-medium tabular-nums transition-colors",
                  it.active
                    ? "border-[rgb(var(--brand))] bg-[rgb(var(--brand))] text-white"
                    : it.answered
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-token bg-[rgb(var(--surface))] text-muted hover:bg-[rgb(var(--surface-muted))]",
                ].join(" ")}
              >
                {it.displayNumber}
                {it.flagged && (
                  <span aria-hidden className="absolute -right-1 -top-1 text-[11px] leading-none text-amber-500">
                    ★
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
