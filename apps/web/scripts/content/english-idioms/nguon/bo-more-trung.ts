/**
 * Gỡ dòng «Read more» ở mọi mục thành ngữ mà hộp nguồn gốc phía trên đã có đường dẫn nguồn (khoá English Idioms).
 * Chỉ gỡ đúng dòng đó, chữ khác giữ nguyên; ghi bản cũ ra --backup trước khi sửa; chạy lại an toàn.
 * Chạy trong container có DB (idiom-attach trên 224):
 *
 *   npx tsx scripts/content/english-idioms/nguon/bo-more-trung.ts --backup <thư mục> [--dry-run]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { dropRepeatedMore } from "./chen-hop";

async function main() {
  const at = process.argv.indexOf("--backup"), dir = at > 0 ? process.argv[at + 1] : undefined, dry = process.argv.includes("--dry-run");
  if (!dir) throw new Error("thiếu --backup <thư mục>");
  mkdirSync(dir, { recursive: true });
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  const items = await prisma.contentItem.findMany({ where: { type: "richtext", lesson: { module: { courseId: course.id } } }, select: { id: true } });
  let changed = 0, lines = 0;
  for (const { id } of items) {
    // đọc lại từng khối ngay trước khi sửa: máy gắn tranh, phim có thể vừa ghi vào cùng khối
    const item = await prisma.contentItem.findUniqueOrThrow({ where: { id }, select: { payload: true } });
    const payload = item.payload as { html?: unknown };
    if (typeof payload.html !== "string") continue;
    const next = dropRepeatedMore(payload.html);
    if (!next.dropped) continue;
    changed++, (lines += next.dropped);
    if (dry) continue;
    writeFileSync(join(dir, `${id}.json`), JSON.stringify({ id, payload: item.payload }));
    await updateContentItem(owner.userId, id, { payload: { ...(item.payload as object), html: next.html } }, prisma);
  }
  console.log(`${dry ? "(thử, chưa ghi) " : ""}${changed} khối bài, gỡ ${lines} dòng Read more trùng`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
