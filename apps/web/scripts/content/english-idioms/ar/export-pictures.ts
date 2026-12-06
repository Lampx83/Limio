/**
 * Bước 1 dựng tệp nhận diện tranh cho trang AR: tải tranh thành ngữ của Book 1 (chương đầu đang mở) từ kho về một thư
 * mục, kèm `plan.json` ghi thứ tự tranh. Chạy ở nơi có DATABASE_URL, S3_* của web:
 *
 *   npx tsx scripts/content/english-idioms/ar/export-pictures.ts <slug> <thư mục ra>
 *
 * Bước 2: `python3 compile.py <thư mục ra> <thư mục mind-ar> <thư mục kết quả>` (cần Chromium của Playwright).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { prisma } from "@feedbackme/db";
import { targetPictures } from "../../../../src/lib/ar/cards";
import { lessonImageKeyFromFilename } from "../../../../src/lib/storage-keys";
import { resolveKey } from "../../../../src/lib/storage-serve";

async function main() {
  const [slug, out] = process.argv.slice(2);
  if (!slug || !out) throw new Error("dùng: export-pictures.ts <slug> <thư mục ra>");
  const book = await prisma.module.findFirstOrThrow({
    where: { course: { slug }, isHidden: false, isLocked: false },
    orderBy: { orderIndex: "asc" },
    select: {
      lessons: {
        where: { isHidden: false, isLocked: false },
        orderBy: { orderIndex: "asc" },
        select: { id: true, title: true, contentItems: { where: { isHidden: false, type: { in: ["richtext", "vocab_list"] } }, orderBy: { orderIndex: "asc" }, select: { type: true, payload: true } } },
      },
    },
  });
  mkdirSync(out, { recursive: true });
  const plan: { lessonId: string; title: string; targets: { term: string; file: string }[] }[] = [];
  for (const lesson of book.lessons) {
    const html = lesson.contentItems.filter((c) => c.type === "richtext").map((c) => String((c.payload as { html?: unknown }).html ?? "")).join("\n");
    const vocab = lesson.contentItems.filter((c) => c.type === "vocab_list").flatMap((c) => ((c.payload as { items?: unknown[] }).items ?? []));
    const targets: { term: string; file: string }[] = [];
    for (const [n, picture] of targetPictures(html, vocab).entries()) {
      const stored = await resolveKey(lessonImageKeyFromFilename(picture.src.split("/").pop()!));
      if (!stored) throw new Error(`không thấy tranh của «${picture.term}» trong kho`);
      const file = `${lesson.id}-${n}.png`;
      // 640 px bề ngang là đủ cho việc nhận diện; lớn hơn chỉ làm tệp .mind nặng thêm.
      writeFileSync(join(out, file), await sharp(await stored.get()).resize({ width: 640, withoutEnlargement: true }).png().toBuffer());
      targets.push({ term: picture.term, file });
    }
    if (targets.length) plan.push({ lessonId: lesson.id, title: lesson.title, targets });
    console.log(lesson.title, targets.length, "tranh");
  }
  writeFileSync(join(out, "plan.json"), JSON.stringify(plan, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
