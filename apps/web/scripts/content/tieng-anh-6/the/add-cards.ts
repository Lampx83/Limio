/**
 * Đưa thẻ lật từ vựng vào khoá Tiếng Anh 6 và gắn tranh, tiếng khi có. Chạy lại bao nhiêu lần cũng được.
 *
 *   tsx scripts/content/tieng-anh-6/the/add-cards.ts --dir <thư mục làm việc> [--fix-sentences] [--apply]
 *
 * <dir>/media/<id thẻ>.webp | .mp3 | .ex.mp3  — tranh ĐÃ QUA SOÁT, tiếng đọc từ, tiếng đọc câu ví dụ (tệp nào chưa có thì bỏ qua)
 * <dir>/uploaded.json                          — tệp nào đã tải lên (theo nội dung), để không tải lại
 *
 * Mặc định CHẠY THỬ: không tải, không ghi. Khối chưa có thì tạo, đặt ngay sau phần mở đầu của bài «Từ vựng và phát âm»;
 * khối đã có thì chỉ thay trường tranh / tiếng (chữ giảng viên sửa trên web được giữ).
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createContentItem, reorderLessonActivities, updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../../src/lib/storage";
import { lessonAudioKey, lessonImageKey } from "../../../../src/lib/storage-keys";
import { applyMedia, fixSentences, newItems, SENTENCE_FIXES, type Card, type Media } from "./cards-plan";
import cardsByUnit from "./cards.json";

const SLUG = "tieng-anh-6-tap-1";
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const KINDS = [
  { field: "imageUrl", suffix: ".webp", route: "images", ext: "webp", type: "image/webp", key: lessonImageKey },
  { field: "audioUrl", suffix: ".mp3", route: "audio", ext: "mp3", type: "audio/mpeg", key: lessonAudioKey },
  { field: "exampleAudioUrl", suffix: ".ex.mp3", route: "audio", ext: "mp3", type: "audio/mpeg", key: lessonAudioKey },
] as const;

async function main() {
  const dir = arg("dir");
  if (!dir) throw new Error("usage: --dir <thư mục làm việc> [--fix-sentences] [--apply]");
  const apply = process.argv.includes("--apply");
  const mapFile = join(dir, "uploaded.json");
  const uploaded: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};

  async function mediaFor(cards: Card[]): Promise<Record<string, Media>> {
    const out: Record<string, Media> = {};
    for (const card of cards) {
      for (const k of KINDS) {
        const file = join(dir!, "media", `${card.id}${k.suffix}`);
        if (!existsSync(file)) continue;
        const buf = readFileSync(file);
        const hash = `${card.id}${k.suffix}:${createHash("sha1").update(buf).digest("hex")}`;
        let url = uploaded[hash];
        if (!url) {
          const now = new Date();
          const filename = `ta6-${now.getTime()}-${randomBytes(8).toString("hex")}.${k.ext}`;
          url = `/api/lesson-media/${k.route}/${filename}`;
          if (apply) {
            const key = k.key(now, filename);
            await storageFor(key).put(key.key, buf, k.type);
            uploaded[hash] = url;
            writeFileSync(mapFile, JSON.stringify(uploaded, null, 1));
          }
        }
        (out[card.id] ??= {})[k.field] = url;
      }
    }
    return out;
  }

  const course = await prisma.course.findUnique({ where: { slug: SLUG }, select: { id: true } });
  if (!course) throw new Error(`không thấy khoá ${SLUG}`);
  const owner = await prisma.courseInstructor.findFirst({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("khoá chưa có chủ");

  for (const [unit, payload] of Object.entries(cardsByUnit as Record<string, { title: string; readingLabel: string; items: Card[] }>)) {
    const title = `Unit ${unit} · Từ vựng và phát âm`;
    const lessons = await prisma.lesson.findMany({
      where: { title, module: { courseId: course.id, isHidden: false } },
      select: { id: true, contentItems: { orderBy: { orderIndex: "asc" }, select: { id: true, type: true, orderIndex: true, payload: true } } },
    });
    if (lessons.length !== 1) throw new Error(`cần đúng 1 bài «${title}», thấy ${lessons.length}`);
    const lesson = lessons[0]!;

    if (process.argv.includes("--fix-sentences")) {
      for (const block of lesson.contentItems.filter((c) => c.type === "richtext")) {
        const p = block.payload as { html?: string };
        const html = fixSentences(p.html ?? "", SENTENCE_FIXES);
        if (html === (p.html ?? "")) continue;
        console.log(`Unit ${unit}: sửa câu ví dụ trong bài chữ`);
        if (apply) await updateContentItem(owner.userId, block.id, { payload: { ...p, html } }, prisma);
      }
    }

    const media = await mediaFor(payload.items);
    const count = (f: keyof Media) => Object.values(media).filter((m) => m[f]).length;
    const have = `${count("imageUrl")} tranh, ${count("audioUrl")} tiếng từ, ${count("exampleAudioUrl")} tiếng câu`;
    const block = lesson.contentItems.find((c) => c.type === "vocab_list");

    if (!block) {
      console.log(`Unit ${unit}: tạo ${payload.items.length} thẻ (${have})`);
      if (!apply) continue;
      const orderIndex = Math.max(-1, ...lesson.contentItems.map((c) => c.orderIndex)) + 1;
      const { contentItemId } = await createContentItem(
        owner.userId,
        lesson.id,
        { type: "vocab_list", orderIndex, payload: { ...payload, items: newItems(payload.items, media) } },
        prisma,
      );
      // Đưa khối thẻ lên ngay sau phần mở đầu.
      const activities = await prisma.lessonActivity.findMany({ where: { lessonId: lesson.id }, orderBy: { orderIndex: "asc" }, select: { id: true, contentItemId: true } });
      const mine = activities.find((a) => a.contentItemId === contentItemId)!;
      const rest = activities.filter((a) => a.id !== mine.id);
      await reorderLessonActivities(owner.userId, lesson.id, [...rest.slice(0, 1), mine, ...rest.slice(1)].map((a) => a.id), prisma);
    } else {
      const current = block.payload as { items: Card[] };
      const { items, changed } = applyMedia(current.items, media);
      console.log(`Unit ${unit}: đã có thẻ (${have}), cần cập nhật ${changed} thẻ`);
      if (apply && changed) await updateContentItem(owner.userId, block.id, { payload: { ...current, items } }, prisma);
    }
  }
  console.log(apply ? "XONG (đã ghi)" : "CHẠY THỬ — chưa ghi gì");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
