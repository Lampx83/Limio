import type { Ledger } from "../types";

export interface English6Unit {
  n: number;
  en: string;
  vi: string;
  /** [từ, loại từ, phiên âm, nghĩa] */
  vocab: [string, string, string, string][];
  grammar: string[];
}

/**
 * Sổ cái của Tiếng Anh 6 (Global Success, Tập 1) từ `tieng-anh-6/units.json`: từ vựng và điểm ngữ pháp là hạt nhân,
 * mỗi Unit là một Lesson, cả Tập là một Book. Từ xuất hiện ở hai Unit chỉ tính một hạt nhân, ở Unit đầu.
 */
export function ledgerFromEnglish6Units(units: English6Unit[]): Ledger {
  const ledger: Ledger = {
    seriesKey: "english-global",
    title: "English Global",
    nuclei: [],
    groups: [{ code: "b1", tier: "book", title: "Lớp 6 · Tập 1", orderIndex: 1, parentCode: null }],
    placements: [],
    relations: [],
    gaps: ["Không có Collection: sách mới có 1 Book"],
  };
  const seen = new Set<string>();
  const repeated = new Set<string>();

  for (const unit of units) {
    const lessonCode = `u${unit.n}`;
    ledger.groups.push({ code: lessonCode, tier: "lesson", title: `Unit ${unit.n}: ${unit.en}`, orderIndex: unit.n, parentCode: "b1" });
    let position = 0;
    for (const [word, pos, ipa, meaning] of unit.vocab) {
      const key = word.trim();
      if (!key) continue;
      if (seen.has(key)) {
        repeated.add(key);
        continue;
      }
      seen.add(key);
      ledger.nuclei.push({ key, kind: "vocab", label: key, data: { pos, ipa, meaning, unit: unit.n } });
      ledger.placements.push({ lessonCode, nucleusKey: key, position: ++position });
    }
    unit.grammar.forEach((rule, i) => {
      const key = `${lessonCode}-g${i + 1}`;
      ledger.nuclei.push({ key, kind: "grammar", label: rule, data: { unit: unit.n } });
      ledger.placements.push({ lessonCode, nucleusKey: key, position: ++position });
    });
  }

  const ordered = [...units].sort((a, b) => a.n - b.n);
  ledger.relations = ordered.slice(1).map((u, i) => ({
    kind: "sequence",
    fromType: "group",
    fromCode: `u${ordered[i]!.n}`,
    toType: "group",
    toCode: `u${u.n}`,
    source: "thứ tự Unit trong sách",
  }));
  if (repeated.size) ledger.gaps.push(`Từ xuất hiện ở hai Unit, chỉ tính ở Unit đầu: ${[...repeated].join(", ")}`);
  return ledger;
}
