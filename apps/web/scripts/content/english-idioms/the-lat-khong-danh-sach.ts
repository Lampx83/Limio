/**
 * Khoá English Idioms: các khối từ vựng (thẻ lật) chỉ hiện thẻ lật, bỏ nút «List» (thầy 07/12/2026: ở đây không cần danh sách).
 * Đặt `view: "cards"` vào payload; chạy lại được. Chạy trong container có mã dự án và DB (idiom-video-en):
 *
 *   npx tsx scripts/content/english-idioms/the-lat-khong-danh-sach.ts [--dry-run]
 */
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true, instructors: { select: { userId: true }, take: 1 } } });
  const actor = course.instructors[0]?.userId;
  if (!actor) throw new Error("khoá chưa có giảng viên để đứng tên");
  const items = await prisma.contentItem.findMany({ where: { type: "vocab_list", lesson: { module: { courseId: course.id } } }, select: { id: true, payload: true } });
  let changed = 0;
  for (const item of items) {
    const payload = (item.payload ?? {}) as Record<string, unknown>;
    if (payload.view === "cards") continue;
    changed++;
    if (!dryRun) await updateContentItem(actor, item.id, { payload: { ...payload, view: "cards" } });
  }
  console.log(`${items.length} khối từ vựng, ${dryRun ? "sẽ đổi" : "đã đổi"} ${changed}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
