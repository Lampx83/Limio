import type { ComponentKey } from "../courseProfiles";

/**
 * Sổ cái của máy tạo sách (docs/superpowers/specs/2026-12-17-book-machine-design.md): hạt nhân → Lesson → Book → Collection,
 * kèm quan hệ trước–sau. Chỉ là kiểu dữ liệu, không có logic.
 */

/** Một thành phần sống ở tầng nào: của từng hạt nhân, của cả Lesson, Book hay Collection. */
export type Tier = "nucleus" | "lesson" | "book" | "collection";
/** Tầng gom, từ nhỏ đến lớn là lesson → book → collection. */
export type GroupTier = "collection" | "book" | "lesson";
export type NucleusKindKey = "idiom" | "vocab" | "grammar";

export interface ComponentDef {
  key: string;
  label: string;
  tier: Tier;
  /** các thành phần phải có trước, cùng loại hạt nhân */
  needs: string[];
  resource?: "gpu" | "cpu";
  /** đo được trực tiếp trong database web theo ComponentKey có sẵn */
  measure?: ComponentKey;
  note?: string;
}

export interface NucleusKind {
  key: NucleusKindKey;
  label: string;
  components: ComponentDef[];
}

export interface LedgerNucleus {
  key: string;
  kind: NucleusKindKey;
  label: string;
  data: Record<string, unknown>;
}

export interface LedgerGroup {
  code: string;
  tier: GroupTier;
  title: string;
  orderIndex: number;
  parentCode: string | null;
}

export interface LedgerPlacement {
  lessonCode: string;
  nucleusKey: string;
  position: number;
}

export type RelationKind = "sequence" | "review_of" | "same_family";

export interface LedgerRelation {
  kind: RelationKind;
  fromType: "group" | "nucleus";
  fromCode: string;
  toType: "group" | "nucleus";
  toCode: string;
  source: string;
}

export interface Ledger {
  seriesKey: string;
  title: string;
  nuclei: LedgerNucleus[];
  groups: LedgerGroup[];
  placements: LedgerPlacement[];
  relations: LedgerRelation[];
  /** những chỗ chưa có dữ liệu thật, ghi bằng tiếng Việt */
  gaps: string[];
}
