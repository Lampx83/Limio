/**
 * Tạo bài «Start here» cho Book 2 … 33 (thầy 07/12/2026), khuôn lấy từ «Start here» của Book 1 (lesson d64b85a8…), xem start-here.ts.
 * Mỗi Book nhận một bài ở vị trí 0 (các bài cũ dời xuống một), gồm khối chữ chính và khối tóm tắt. Chạy lại được: Book đã có bài này thì bỏ qua.
 * Chưa có dàn nhân vật riêng cho Book 2+ nên bài chưa có mục giới thiệu nhân vật (xem start-here.ts).
 *
 *   docker exec -w /app/apps/web idiom-attach npx tsx scripts/content/english-idioms/tao-start-here-book-sau.ts --dry-run
 *   docker exec -w /app/apps/web idiom-attach npx tsx scripts/content/english-idioms/tao-start-here-book-sau.ts [--only 2]
 */
import { prisma } from "@feedbackme/db";
import { createContentItem, createLesson, reorderLessons } from "@feedbackme/core-lms";
import { START_DESC, START_TITLE, startHereHtml } from "./start-here";

const BOOK1_START = "d64b85a8-f39b-467b-b869-b4a920b2f9b7";
const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const dry = process.argv.includes("--dry-run");
  const only = arg("only") ? Number(arg("only")) : null;
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;

  const items = await prisma.contentItem.findMany({ where: { lessonId: BOOK1_START, type: "richtext", isHidden: false }, orderBy: { orderIndex: "asc" }, select: { payload: true } });
  const htmls = items.map((i) => String((i.payload as { html?: string }).html ?? ""));
  const main = htmls.find((h) => h.includes("muc-lam-quen-voi-nha-rosie"));
  const summary = htmls.find((h) => h.includes('aria-label="Lesson summary"'));
  if (!main || !summary) throw new Error("không tìm thấy khối chữ chính hoặc khối tóm tắt của Start here Book 1");

  const mods = await prisma.module.findMany({
    where: { courseId: course.id, isHidden: false },
    orderBy: { orderIndex: "asc" },
    select: { id: true, title: true, lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true, orderIndex: true } } },
  });
  let made = 0;
  for (const m of mods) {
    const mt = /^Book (\d+): (.+)$/.exec(m.title);
    if (!mt) continue;
    const n = Number(mt[1]);
    if (n < 2 || (only && n !== only)) continue;
    if (m.lessons.some((l) => l.title === START_TITLE)) { console.log(`= Book ${n}: đã có Start here`); continue; }
    const html = startHereHtml(main, n, mt[2]!);
    console.log(`+ Book ${n}: ${mt[2]} (${m.lessons.length} bài → ${m.lessons.length + 1}), khối chữ ${html.length} ký tự`);
    if (dry) continue;
    const top = Math.max(-1, ...m.lessons.map((l) => l.orderIndex));
    const { lessonId } = await createLesson(owner, m.id, { title: START_TITLE, description: START_DESC, orderIndex: top + 1 });
    await createContentItem(owner, lessonId, { type: "richtext", orderIndex: 0, payload: { html } });
    await createContentItem(owner, lessonId, { type: "richtext", orderIndex: 1, payload: { html: summary } });
    await reorderLessons(owner, m.id, [lessonId, ...m.lessons.map((l) => l.id)]);
    made++;
  }
  console.log(dry ? "dry-run: chưa ghi gì" : `xong: ${made} bài Start here mới`);
}
main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
