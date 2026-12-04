/**
 * Bỏ khung «Mục tiêu bài học» (cùng dải số phút trong khối đó) khỏi bài mở đầu khoá English Idioms (thầy, 04/12/2026).
 * Ẩn khối chứ không xoá, bật lại được ở trang soạn bài. Chạy trong container idiom-attach:
 *
 *   npx tsx scripts/content/english-idioms/bo-muc-tieu-mo-dau.ts [--dry-run]
 */
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";

const LESSON = "d64b85a8-f39b-467b-b869-b4a920b2f9b7";
const OBJECTIVES = /<section aria-label="Mục tiêu bài học"[\s\S]*?<\/section>/;

async function main() {
  const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: LESSON }, select: { title: true, module: { select: { courseId: true } } } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
  const items = await prisma.contentItem.findMany({ where: { lessonId: LESSON, type: "richtext", isHidden: false }, select: { id: true, payload: true } });
  const found = items.filter((i) => OBJECTIVES.test((i.payload as { html?: string }).html ?? ""));
  if (found.length === 0) return console.log("không còn khung mục tiêu nào đang hiện");
  for (const i of found) {
    // Khối còn nội dung khác ngoài dải số phút thì không ẩn cả khối được.
    const rest = (i.payload as { html: string }).html.replace(OBJECTIVES, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    console.log(`${lesson.title} — khối ${i.id}, ngoài mục tiêu còn: «${rest}»`);
    if (rest.length > 40) throw new Error("khối còn nội dung khác, dừng lại");
    if (!process.argv.includes("--dry-run")) await updateContentItem(owner.userId, i.id, { isHidden: true });
  }
  console.log(process.argv.includes("--dry-run") ? "(dry-run) chưa sửa gì" : "đã ẩn");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
