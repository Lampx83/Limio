/**
 * Đặt lại bố cục mọi mục thành ngữ có phim của khoá English Idioms: phim ngay dưới tên và IPA, ảnh màu nước xuống sau Examples (arrange.ts).
 * Chạy mãi được (cron 15 phút trên 224, trong container idiom-video-en, cùng khoá /tmp/limio-nhap-224.lock): chỉ bài nào đổi mới ghi lại.
 *
 *   npx tsx scripts/content/english-idioms/video/arrange-pictures.ts --backup <thư mục> [--lesson "Lesson 7 ·"] [--dry-run]
 *
 * Chỉ đổi khung phim và khung ảnh có dấu data-lk-picture; các khối khác của mục (Practice tip, Behind the words, Read more…) giữ nguyên từng chữ.
 * Bản cũ của mỗi bài sắp đổi ghi ra <backup>/bocuc-<bài>-<giờ>.json trước. Đọc lại ngay trước khi ghi để không đè lên việc khác vừa sửa khối chữ.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { pictureBelow } from "./arrange";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const backupDir = arg("backup"), only = arg("lesson");
  if (!backupDir) throw new Error("thiếu --backup");
  const dryRun = process.argv.includes("--dry-run");
  const lessons = await prisma.lesson.findMany({
    where: { isHidden: false, module: { isHidden: false, course: { slug: "english-idioms" } }, ...(only ? { title: { startsWith: only } } : {}) },
    // chỉ đọc loại richtext: prod có loại nội dung mới hơn client
    select: { id: true, title: true, module: { select: { courseId: true } }, contentItems: { where: { type: "richtext" }, select: { id: true, payload: true } } },
  });
  let changed = 0, sections = 0;
  const odd: string[] = [];
  for (const lesson of lessons) {
    for (const item of lesson.contentItems) {
      const html = String((item.payload as { html?: string }).html ?? "");
      if (!html.includes("data-watch-key")) continue;
      const result = pictureBelow(html);
      if (result.skipped.length) odd.push(`${lesson.title}: ${result.skipped.join(", ")}`);
      if (!result.moved) continue;
      if (!dryRun) {
        mkdirSync(backupDir, { recursive: true });
        writeFileSync(join(backupDir, `bocuc-${lesson.id}-${Date.now()}.json`), JSON.stringify({ lesson: lesson.title, itemId: item.id, payload: item.payload }, null, 1));
        const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
        const fresh = await prisma.contentItem.findUniqueOrThrow({ where: { id: item.id }, select: { payload: true } });
        const again = pictureBelow(String((fresh.payload as { html: string }).html));
        if (again.moved) await updateContentItem(owner.userId, item.id, { payload: { ...(fresh.payload as object), html: again.html } }, prisma);
      }
      changed++; sections += result.moved;
      console.log(`${dryRun ? "(dry-run) " : ""}${lesson.title}: ${result.moved} mục`);
    }
  }
  console.log(`${dryRun ? "dry-run xong, chưa ghi gì" : "xong"}: ${changed} bài đổi, ${sections} mục${odd.length ? `; mục có phim mà không có Examples: ${odd.join(" | ")}` : ""}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
