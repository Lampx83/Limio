/**
 * Đồng bộ phần "khung" của khoá english-idioms từ dev sang prod (không đụng tiến độ học viên):
 * tên + mô tả khoá, bài mở đầu (tiêu đề/mô tả/khối richtext), module + bài kiểm tra cuối đợt 1–50.
 *   DATABASE_URL=<dev>  tsx scripts/sync-idiom-meta.ts --export meta.json
 *   DATABASE_URL=<prod> tsx scripts/sync-idiom-meta.ts --apply meta.json [--dry-run]
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const a = process.argv;
const exp = a.includes("--export"), app = a.includes("--apply");
const file = a[(exp ? a.indexOf("--export") : a.indexOf("--apply")) + 1]!;
const dry = a.includes("--dry-run");

async function load() {
  const c = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true, title: true, description: true } });
  const intro = await prisma.lesson.findFirstOrThrow({
    where: { module: { courseId: c.id }, title: { startsWith: "Bài mở đầu" } },
    select: { id: true, title: true, description: true, contentItems: { where: { type: "richtext" }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } },
  });
  const exam = await prisma.lesson.findFirstOrThrow({
    where: { module: { courseId: c.id }, title: { startsWith: "Kiểm tra làm chủ" } },
    orderBy: [{ module: { orderIndex: "asc" } }, { orderIndex: "asc" }],
    select: { id: true, title: true, description: true, module: { select: { id: true, title: true } } },
  });
  return { c, intro, exam };
}

async function main() {
  const cur = await load();
  if (exp) {
    writeFileSync(file, JSON.stringify(cur, null, 1));
    console.log("đã xuất", cur.c.title, "|", cur.intro.title, "|", cur.exam.title);
    return;
  }
  const src = JSON.parse(readFileSync(file, "utf8")) as typeof cur;
  if (src.intro.contentItems.length !== cur.intro.contentItems.length) throw new Error("số khối richtext bài mở đầu khác nhau");
  mkdirSync("/tmp/claude-501-idiom-meta-backup", { recursive: true });
  writeFileSync(`/tmp/claude-501-idiom-meta-backup/prod-meta-${Date.now()}.json`, JSON.stringify(cur));
  const ops = [
    () => prisma.course.update({ where: { id: cur.c.id }, data: { title: src.c.title, description: src.c.description }, select: { id: true } }),
    () => prisma.lesson.update({ where: { id: cur.intro.id }, data: { title: src.intro.title, description: src.intro.description }, select: { id: true } }),
    ...cur.intro.contentItems.map((it, i) => () => prisma.contentItem.update({ where: { id: it.id }, data: { payload: src.intro.contentItems[i]!.payload as object }, select: { id: true } })),
    () => prisma.lesson.update({ where: { id: cur.exam.id }, data: { title: src.exam.title, description: src.exam.description }, select: { id: true } }),
    () => prisma.module.update({ where: { id: cur.exam.module.id }, data: { title: src.exam.module.title }, select: { id: true } }),
  ];
  console.log(`${dry ? "(dry-run) " : ""}${ops.length} thao tác:`, cur.c.title, "→", src.c.title);
  if (!dry) for (const op of ops) await op();
  console.log(dry ? "chưa ghi" : "đã đồng bộ");
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
