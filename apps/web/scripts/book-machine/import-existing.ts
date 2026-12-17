/**
 * Nhập sổ cái hạt nhân của bốn sách có sẵn (docs/van-hanh/may-tao-sach.md).
 *
 *   pnpm --filter @feedbackme/web exec tsx scripts/book-machine/import-existing.ts            # chỉ nhập, kiểm tra, in báo cáo
 *   ... import-existing.ts --hsk-rows <hsk-rows.json>                                         # thêm HSK (xem hsk-rows.sql)
 *   ... import-existing.ts --compare                                                          # so Lesson English Idioms với bài trên web (cần DATABASE_URL)
 *   ... import-existing.ts --save                                                             # ghi vào database của DATABASE_URL
 *
 * Nhẹ: chỉ đọc vài tệp JSON và, khi --save hoặc --compare, vài truy vấn. Không đụng Course/Module/Lesson.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@feedbackme/db";
import { coverageForLessons, idiomLessonMatch } from "../../src/lib/bookMachine/coverage";
import { ledgerFromEnglish6Units, type English6Unit } from "../../src/lib/bookMachine/importers/english6";
import { ledgerFromIdiomSyllabus, type IdiomSyllabus } from "../../src/lib/bookMachine/importers/englishIdioms";
import { ledgerFromHskRows, type HskRow } from "../../src/lib/bookMachine/importers/hsk";
import { ledgerFromVietnameseBook1, type VietnameseBook1 } from "../../src/lib/bookMachine/importers/vietnameseIdioms";
import { prismaLedgerStore } from "../../src/lib/bookMachine/prismaStore";
import { saveLedger } from "../../src/lib/bookMachine/save";
import type { Ledger } from "../../src/lib/bookMachine/types";
import { validateLedger } from "../../src/lib/bookMachine/validate";
import type { LessonRow } from "../../src/lib/courseMaterials";

const content = resolve(__dirname, "../content");
const json = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? "") : null;
}
const flag = (name: string) => process.argv.includes(name);

function summary(l: Ledger): string {
  const count = (tier: string) => l.groups.filter((g) => g.tier === tier).length;
  const kinds = Object.entries(l.nuclei.reduce<Record<string, number>>((m, n) => ({ ...m, [n.kind]: (m[n.kind] ?? 0) + 1 }), {})).map(([k, n]) => `${n} ${k}`).join(", ");
  return `${l.seriesKey}: ${l.nuclei.length} hạt nhân (${kinds || "không có"}), ${count("lesson")} Lesson, ${count("book")} Book, ${count("collection")} Collection, ${l.relations.length} quan hệ`;
}

async function main() {
  const ledgers: Ledger[] = [
    ledgerFromIdiomSyllabus(json<IdiomSyllabus>(resolve(content, "english-idioms/syllabus/syllabus.json")), json(resolve(content, "english-idioms/syllabus/module_names.json"))),
    ledgerFromVietnameseBook1(json<VietnameseBook1>(resolve(content, "vietnamese-idioms/book1.json"))),
    ledgerFromEnglish6Units(json<English6Unit[]>(resolve(content, "tieng-anh-6/units.json"))),
  ];
  const hskFile = arg("--hsk-rows");
  if (hskFile) ledgers.push(ledgerFromHskRows(json<HskRow[]>(resolve(hskFile))));
  else console.log("HSK: chưa nhập (thiếu --hsk-rows)");

  let bad = 0;
  for (const l of ledgers) {
    const errors = validateLedger(l);
    console.log(errors.length ? `✗ ${summary(l)}\n  - ${errors.join("\n  - ")}` : `✓ ${summary(l)}`);
    for (const gap of l.gaps) console.log(`    chưa có: ${gap}`);
    bad += errors.length;
  }
  if (bad) throw new Error(`${bad} lỗi, không ghi gì`);

  const needsDb = flag("--save") || flag("--compare");
  if (!needsDb) return;
  if (!process.env.DATABASE_URL) throw new Error("Cần DATABASE_URL cho --save và --compare");
  const prisma = new PrismaClient();
  try {
    if (flag("--compare")) {
      const rows = await prisma.$queryRaw<{ moduleTitle: string; lessonTitle: string }[]>`
        SELECT m.title AS "moduleTitle", l.title AS "lessonTitle"
        FROM "Course" c JOIN "Module" m ON m."courseId" = c.id AND NOT m."isHidden" JOIN "Lesson" l ON l."moduleId" = m.id AND NOT l."isHidden"
        WHERE c.slug = 'english-idioms' ORDER BY m."orderIndex", l."orderIndex"`;
      const web = rows.map((r) => ({ ...r, has: {} }) as unknown as LessonRow);
      const result = coverageForLessons(ledgers[0]!, web, idiomLessonMatch);
      console.log(`\nSo với web (english-idioms): ${result.lessons.length - result.unmatchedLedger.length}/${result.lessons.length} Lesson khớp`);
      console.log(`  Lesson của sổ cái không có bài web: ${result.unmatchedLedger.join(", ") || "không"}`);
      console.log(`  Bài web không khớp Lesson nào (${result.unmatchedWeb.length}): ${result.unmatchedWeb.slice(0, 8).join(" | ")}${result.unmatchedWeb.length > 8 ? " …" : ""}`);
    }
    if (flag("--save")) {
      const store = prismaLedgerStore(prisma);
      for (const l of ledgers) {
        const r = await saveLedger(store, l);
        console.log(`đã lưu ${r.series}: ${r.groups} nhóm, ${r.nuclei} hạt nhân, ${r.placements} vị trí, ${r.relations} quan hệ; không còn trong nguồn (ẩn khi đọc lại, không xoá): ${r.stale.groups} nhóm, ${r.stale.nuclei} hạt nhân, ${r.stale.placements} vị trí, ${r.stale.relations} quan hệ`);
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
