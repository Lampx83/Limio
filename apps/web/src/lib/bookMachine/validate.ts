import type { GroupTier, Ledger } from "./types";

/** Cha hợp lệ của mỗi tầng: Lesson nằm trong Book, Book nằm trong Collection hoặc đứng riêng, Collection đứng riêng. */
const PARENT_TIER: Record<GroupTier, GroupTier | null> = { lesson: "book", book: "collection", collection: null };

/**
 * Kiểm tra mọi ràng buộc của sổ cái; trả danh sách lỗi tiếng Việt, rỗng là hợp lệ.
 * Placement chỉ ghi `nucleusKey` nên khoá hạt nhân phải duy nhất trong cả sổ cái, không chỉ trong một loại.
 */
export function validateLedger(ledger: Ledger): string[] {
  const errors: string[] = [];

  const nucleusKeys = new Set<string>();
  for (const n of ledger.nuclei) {
    if (nucleusKeys.has(n.key)) errors.push(`Hạt nhân «${n.key}» lặp trong sổ cái ${ledger.seriesKey}`);
    nucleusKeys.add(n.key);
  }

  const groups = new Map<string, Ledger["groups"][number]>();
  for (const g of ledger.groups) {
    if (groups.has(g.code)) errors.push(`Mã nhóm «${g.code}» lặp`);
    groups.set(g.code, g);
  }
  for (const g of ledger.groups) {
    if (g.parentCode === null) {
      if (g.tier === "lesson") errors.push(`Lesson «${g.code}» phải thuộc một Book`);
      continue;
    }
    const parent = groups.get(g.parentCode);
    if (!parent) errors.push(`Nhóm «${g.code}» có cha «${g.parentCode}» không có trong sổ cái`);
    else if (PARENT_TIER[g.tier] !== parent.tier) errors.push(`Nhóm «${g.code}» (${g.tier}) không thể nằm trong «${parent.code}» (${parent.tier}): sai tầng`);
  }

  const pairs = new Set<string>();
  const lessonOf = new Map<string, string>();
  const positions = new Map<string, number[]>();
  for (const p of ledger.placements) {
    const lesson = groups.get(p.lessonCode);
    if (!lesson || lesson.tier !== "lesson") errors.push(`Placement trỏ tới Lesson «${p.lessonCode}» không có`);
    if (!nucleusKeys.has(p.nucleusKey)) errors.push(`Placement trỏ tới hạt nhân «${p.nucleusKey}» không có`);
    const pair = `${p.lessonCode}|${p.nucleusKey}`;
    if (pairs.has(pair)) errors.push(`Hạt nhân «${p.nucleusKey}» xếp hai lần trong Lesson «${p.lessonCode}»`);
    pairs.add(pair);
    const first = lessonOf.get(p.nucleusKey);
    if (first !== undefined && first !== p.lessonCode) errors.push(`Hạt nhân «${p.nucleusKey}» nằm ở hai Lesson («${first}» và «${p.lessonCode}»)`);
    else lessonOf.set(p.nucleusKey, p.lessonCode);
    positions.set(p.lessonCode, [...(positions.get(p.lessonCode) ?? []), p.position]);
  }
  for (const [lesson, list] of positions) {
    const sorted = [...list].sort((a, b) => a - b);
    if (sorted.some((v, i) => v !== i + 1)) errors.push(`Lesson «${lesson}»: vị trí hạt nhân không liền từ 1 (${sorted.join(", ")})`);
  }

  const edges = new Map<string, string[]>();
  for (const r of ledger.relations) {
    const exists = (type: "group" | "nucleus", code: string) => (type === "group" ? groups.has(code) : nucleusKeys.has(code));
    if (!exists(r.fromType, r.fromCode)) errors.push(`Quan hệ ${r.kind}: «${r.fromCode}» (${r.fromType}) không có trong sổ cái`);
    if (!exists(r.toType, r.toCode)) errors.push(`Quan hệ ${r.kind}: «${r.toCode}» (${r.toType}) không có trong sổ cái`);
    if (r.kind === "sequence") {
      const from = `${r.fromType}:${r.fromCode}`;
      edges.set(from, [...(edges.get(from) ?? []), `${r.toType}:${r.toCode}`]);
    }
  }
  const state = new Map<string, 1 | 2>();
  const visit = (node: string): boolean => {
    if (state.get(node) === 2) return false;
    if (state.get(node) === 1) return true;
    state.set(node, 1);
    const cyclic = (edges.get(node) ?? []).some(visit);
    state.set(node, 2);
    return cyclic;
  };
  for (const node of edges.keys()) {
    if (visit(node)) {
      errors.push("Quan hệ sequence tạo vòng: cái này trước cái kia nhưng cái kia lại trước cái này");
      break;
    }
  }
  return errors;
}

export function assertValid(ledger: Ledger): void {
  const errors = validateLedger(ledger);
  if (errors.length) throw new Error(`Sổ cái ${ledger.seriesKey} không hợp lệ:\n- ${errors.join("\n- ")}`);
}
