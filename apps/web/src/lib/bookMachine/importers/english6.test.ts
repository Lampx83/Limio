import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { assertValid } from "../validate";
import { ledgerFromEnglish6Units, type English6Unit } from "./english6";

const units: English6Unit[] = [
  { n: 1, en: "MY NEW SCHOOL", vi: "Ngôi trường mới", vocab: [["activity", "n", "/ækˈtɪvəti/", "hoạt động"], ["art", "n", "/ɑːt/", "mỹ thuật"]], grammar: ["Present simple"] },
  { n: 2, en: "MY HOUSE", vi: "Ngôi nhà", vocab: [["art", "n", "/ɑːt/", "mỹ thuật"], ["attic", "n", "/ˈætɪk/", "gác mái"]], grammar: ["There is / There are", "Prepositions of place"] },
];

describe("ledgerFromEnglish6Units", () => {
  it("mỗi Unit là một Lesson, từ vựng và ngữ pháp là hạt nhân của Unit đó", () => {
    const l = ledgerFromEnglish6Units(units);
    assertValid(l);
    expect(l.seriesKey).toBe("english-global");
    expect(l.groups.filter((g) => g.tier === "lesson").map((g) => g.code)).toEqual(["u1", "u2"]);
    expect(l.nuclei.filter((n) => n.kind === "grammar").map((n) => n.key)).toEqual(["u1-g1", "u2-g1", "u2-g2"]);
    expect(l.placements.filter((p) => p.lessonCode === "u2").map((p) => [p.nucleusKey, p.position])).toEqual([["attic", 1], ["u2-g1", 2], ["u2-g2", 3]]);
  });

  it("từ xuất hiện ở hai Unit chỉ là một hạt nhân, ở Unit đầu, và được ghi lại", () => {
    const l = ledgerFromEnglish6Units(units);
    expect(l.nuclei.filter((n) => n.key === "art")).toHaveLength(1);
    expect(l.placements.find((p) => p.nucleusKey === "art")!.lessonCode).toBe("u1");
    expect(l.gaps.join(" ")).toContain("art");
  });

  it("dữ liệu thật: số hạt nhân từ vựng bằng số từ khác nhau, mỗi Unit có ngữ pháp", () => {
    const real = JSON.parse(readFileSync(resolve(__dirname, "../../../../scripts/content/tieng-anh-6/units.json"), "utf8")) as English6Unit[];
    const l = ledgerFromEnglish6Units(real);
    assertValid(l);
    const distinct = new Set(real.flatMap((u) => u.vocab.map((v) => v[0].trim())));
    expect(l.nuclei.filter((n) => n.kind === "vocab")).toHaveLength(distinct.size);
    expect(real.every((u) => u.grammar.length >= 1)).toBe(true);
    expect(l.groups.filter((g) => g.tier === "lesson")).toHaveLength(real.length);
  });
});
