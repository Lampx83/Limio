/**
 * Đưa chính tả Mỹ vào bài web Book 1 và đổi tên module «Everyday Favourites» → «Everyday Favorites» (chạy trong container có DB):
 *   npx tsx scripts/content/english-idioms/book/us-spelling.ts --backup <thư mục> [--dry-run]
 * Chỉ đổi CHỮ (cùng bộ luật CHUNG của us_english.py), sửa tại chỗ (giữ id mục), ghi bản cũ ra --backup trước.
 * Không đổi cấu trúc, id, tiến độ học viên. Chạy lại an toàn (không còn gì để đổi thì không ghi).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { toUsSpelling } from "./usSpelling";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || !process.argv[i + 1]) throw new Error(`thiếu --${name}`);
  return process.argv[i + 1]!;
};

async function main() {
  const backupDir = arg("backup"), dry = process.argv.includes("--dry-run");
  mkdirSync(backupDir, { recursive: true });
  const stamp = Date.now();
  const mods = await prisma.module.findMany({
    where: { course: { slug: "english-idioms" }, title: { startsWith: "Book 1:", contains: "Favourites" } },
    select: { id: true, title: true },
  });
  for (const m of mods) {
    const [title, n] = toUsSpelling(m.title);
    console.log(`module «${m.title}» → «${title}»${dry ? " (dry-run)" : ""}`);
    if (!dry && n) {
      writeFileSync(join(backupDir, `us-module-${m.id}-${stamp}.json`), JSON.stringify({ id: m.id, title: m.title }));
      await prisma.module.update({ where: { id: m.id }, data: { title } });
    }
  }
  const lessons = await prisma.lesson.findMany({
    where: { title: { startsWith: "Lesson " }, isHidden: false, module: { isHidden: false, title: { startsWith: "Book 1:" }, course: { slug: "english-idioms" } } },
    select: { id: true, title: true, module: { select: { courseId: true } }, contentItems: { select: { id: true, type: true, payload: true } } },
    orderBy: { title: "asc" },
  });
  let total = 0;
  for (const lesson of lessons) {
    const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
    for (const item of lesson.contentItems) {
      const [json, n] = toUsSpelling(JSON.stringify(item.payload));
      if (!n) continue;
      total += n;
      console.log(`${lesson.title} · ${item.type} ${item.id}: ${n} chỗ${dry ? " (dry-run)" : ""}`);
      if (dry) continue;
      writeFileSync(join(backupDir, `us-${item.id}-${stamp}.json`), JSON.stringify({ id: item.id, payload: item.payload }));
      await updateContentItem(owner.userId, item.id, { payload: JSON.parse(json) }, prisma);
    }
  }
  console.log(`tổng ${total} chỗ${dry ? " (dry-run, chưa ghi)" : ""}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
