"use client";

import { useSyncExternalStore } from "react";

/**
 * Các bài đã tích để "Chốt theo đề xuất AI" ở trang chấm. Hộp tích nằm trong từng thẻ bài (`EssayApplyCheckbox`) còn
 * nút chốt nằm ở khung AI (`EssayAiBatchPanel`) — hai thành phần client riêng nên dùng chung một kho nhỏ này.
 */
let selected: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const EMPTY: ReadonlySet<string> = new Set();

function emit(next: ReadonlySet<string>) {
  selected = next;
  listeners.forEach((l) => l());
}

export function toggleEssaySelection(id: string) {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  emit(next);
}

export function setEssaySelection(ids: string[]) {
  emit(new Set(ids));
}

export function clearEssaySelection() {
  if (selected.size > 0) emit(new Set());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useEssaySelection(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => selected, () => EMPTY);
}
