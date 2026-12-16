/**
 * Khung phòng thi cho Thi thử và Luyện đề (docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md).
 * Hàm thuần: điều kiện bật khung, nhóm câu cho cột số câu, nhãn truy cập của từng câu.
 */

export interface RailItem {
  questionId: string;
  displayNumber: number;
  /** Khoá nhóm (đoạn/bài đọc hoặc phần). */
  group: string;
  groupLabel: string;
  answered: boolean;
  active: boolean;
  flagged: boolean;
}

export interface RailGroup {
  key: string;
  label: string;
  items: RailItem[];
}

/** Khung mới chỉ cho phòng thi thử: thi thật, phiếu khảo sát và bản thử của giáo viên giữ giao diện cũ. */
export function shouldUseRoomFrame(p: { mock?: unknown; preview?: boolean; survey?: boolean }): boolean {
  return Boolean(p.mock) && !p.preview && !p.survey;
}

/** Gom theo `group`, giữ thứ tự xuất hiện; không bao giờ có nhóm rỗng. */
export function groupRailItems(items: RailItem[]): RailGroup[] {
  const groups = new Map<string, RailGroup>();
  for (const it of items) {
    let g = groups.get(it.group);
    if (!g) {
      g = { key: it.group, label: it.groupLabel, items: [] };
      groups.set(it.group, g);
    }
    g.items.push(it);
  }
  return [...groups.values()];
}

/** Nhãn đọc được bằng chữ (không chỉ màu): "Câu 7 — đã trả lời, đã đánh dấu, đang làm". */
export function railItemLabel(it: Pick<RailItem, "displayNumber" | "answered" | "flagged" | "active">): string {
  const parts = [it.answered ? "đã trả lời" : "chưa trả lời"];
  if (it.flagged) parts.push("đã đánh dấu");
  if (it.active) parts.push("đang làm");
  return `Câu ${it.displayNumber} — ${parts.join(", ")}`;
}

/** Luyện đề: dựng mục cho cột số câu. Nhóm theo đoạn; câu độc lập nhóm theo tên phần; đánh số liên tục từ 1. */
export function practiceRailItems(p: {
  questions: Array<{ id: string; passageId: string | null; sectionTitle: string }>;
  passages: Array<{ id: string; title: string }>;
  answeredIds: ReadonlySet<string>;
  activeIds: ReadonlySet<string>;
  flags: ReadonlySet<string>;
}): RailItem[] {
  const titleOf = new Map(p.passages.map((x) => [x.id, x.title]));
  return p.questions.map((q, i) => ({
    questionId: q.id,
    displayNumber: i + 1,
    group: q.passageId ? `passage:${q.passageId}` : `section:${q.sectionTitle}`,
    groupLabel: q.passageId ? titleOf.get(q.passageId) || q.sectionTitle : q.sectionTitle,
    answered: p.answeredIds.has(q.id),
    active: p.activeIds.has(q.id),
    flagged: p.flags.has(q.id),
  }));
}
