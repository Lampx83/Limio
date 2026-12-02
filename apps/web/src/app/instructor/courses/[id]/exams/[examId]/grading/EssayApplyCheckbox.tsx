"use client";

import { toggleEssaySelection, useEssaySelection } from "./essayApplySelection";

/** Hộp tích chọn bài để chốt hàng loạt theo đề xuất AI (xem EssayAiBatchPanel). */
export default function EssayApplyCheckbox({ answerId }: { answerId: string }) {
  const selected = useEssaySelection();
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-violet-900">
      <input type="checkbox" checked={selected.has(answerId)} onChange={() => toggleEssaySelection(answerId)} />
      Chọn để chốt theo đề xuất AI
    </label>
  );
}
