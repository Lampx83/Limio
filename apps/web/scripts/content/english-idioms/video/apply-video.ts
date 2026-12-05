/**
 * Đưa bộ video tiếng Anh đã ráp vào một bài English Idioms (chạy trong container idiom-video-en):
 *
 *   npx tsx scripts/content/english-idioms/video/apply-video.ts --dir <thư mục có films.json> --backup <thư mục> [--dry-run]
 *
 * Sửa tại chỗ (giữ id mục), ghi bản cũ ra --backup trước; tệp cũ vẫn nằm trong kho. Bài không đúng khuôn thì dừng, không đổi gì.
 * Bài của đề cương 6 thành ngữ (mã 500+n = «Lesson n») chưa có video mở bài thì được thêm vào đầu bài.
 * Bài đã có sách lật thì phim cũng được chép vào sách.
 * Tên tệp đã tải lưu ở <dir>/media-map.json nên chạy lại không tải trùng.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createContentItem, reorderLessonActivities, updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey, lessonTranscriptKey, lessonVideoKey } from "../../../../src/lib/storage-keys";
import { bookFiles, introVideo, lessonNumber, placeVideos } from "./place";

type Files = { mp4: string; vtt: string; jpg: string };
type Spec = { lesson: number; intro: Files & { seconds: number }; films: (Files & { key: string; idiom: string })[] };

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const value = i >= 0 ? process.argv[i + 1] : undefined;
  if (!value) throw new Error(`thiếu --${name}`);
  return value;
}

async function main() {
  const dir = arg("dir"), backupDir = arg("backup");
  const dryRun = process.argv.includes("--dry-run");
  const spec = JSON.parse(readFileSync(join(dir, "films.json"), "utf8")) as Spec;

  const sixIdioms = spec.lesson >= 500, n = lessonNumber(spec.lesson);
  const found = await prisma.lesson.findMany({
    // bài đang hiện: bài 4 thành ngữ cũ trùng tiền tố «Lesson n ·» đã ẩn
    where: { title: { startsWith: `Lesson ${n} ·` }, isHidden: false, module: { isHidden: false, course: { slug: "english-idioms" } } },
    // chỉ đọc hai loại cần dùng: prod có loại nội dung mới hơn client
    select: {
      id: true, title: true, module: { select: { courseId: true } },
      contentItems: { where: { type: { in: ["video", "richtext"] } }, select: { id: true, type: true, orderIndex: true, payload: true } },
      activities: { orderBy: { orderIndex: "asc" }, select: { id: true, contentItemId: true } },
    },
  });
  if (found.length !== 1) throw new Error(`cần đúng một bài đang hiện «Lesson ${n} ·», thấy ${found.length}`);
  const lesson = found[0]!;
  const videos = lesson.contentItems.filter((i) => i.type === "video");
  const title = String((videos[0]?.payload as { title?: string } | undefined)?.title ?? "");
  const missing = sixIdioms && videos.length === 0;
  if (!missing && (videos.length !== 1 || !/^(Intro video|Video):/.test(title))) throw new Error(`${lesson.title}: cần đúng một video mở bài do công cụ gắn, thấy ${videos.length} («${title}»)`);
  const body = lesson.contentItems.find((i) => i.type === "richtext" && String((i.payload as { html?: string }).html).includes('id="muc-1-'));
  if (!body) throw new Error(`${lesson.title}: không thấy khối thành ngữ`);
  const html = String((body.payload as { html: string }).html);
  const layout = { allowBare: sixIdioms };
  placeVideos(html, spec.films.map((f) => ({ key: f.key, idiom: f.idiom, url: "x", track: "x", poster: "x" })), layout); // soát khuôn trước khi tải gì

  mkdirSync(backupDir, { recursive: true });
  const backup = join(backupDir, `bai${spec.lesson}-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(lesson, null, 1));
  console.log(`${lesson.title}${dryRun ? " (dry-run)" : ""} — bản cũ: ${backup}`);

  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  const kinds = { mp4: ["video/mp4", "videos", lessonVideoKey], vtt: ["text/vtt", "transcripts", lessonTranscriptKey], jpg: ["image/jpeg", "images", lessonImageKey] } as const;
  async function upload(file: string): Promise<string> {
    if (map[file]) return map[file]!;
    const bytes = readFileSync(join(dir, file));
    if (dryRun) return `/dry-run/${file}`;
    const [mime, route, keyOf] = kinds[extname(file).slice(1) as keyof typeof kinds];
    const now = new Date();
    const filename = `${owner.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file)}`;
    const key = keyOf(now, filename);
    await storageFor(key).put(key.key, bytes, mime);
    map[file] = `/api/lesson-media/${route}/${filename}`;
    writeFileSync(mapFile, JSON.stringify(map, null, 2));
    console.log(`  đã tải ${file} → ${map[file]}`);
    return map[file]!;
  }

  // tải hết tệp trước, ghi nội dung sau: thiếu tệp thì bài vẫn nguyên
  const films = [];
  for (const f of spec.films) films.push({ key: f.key, idiom: f.idiom, url: await upload(f.mp4), track: await upload(f.vtt), poster: await upload(f.jpg) });
  const intro = introVideo({ url: await upload(spec.intro.mp4), track: await upload(spec.intro.vtt), poster: await upload(spec.intro.jpg), seconds: spec.intro.seconds }, films.length);
  const next = placeVideos(html, films, layout);
  if (!dryRun) {
    await updateContentItem(owner.userId, body.id, { payload: { ...(body.payload as object), html: next } }, prisma);
    if (missing) {
      const { contentItemId } = await createContentItem(owner.userId, lesson.id, { type: "video", payload: intro, orderIndex: 999 }, prisma);
      const added = await prisma.lessonActivity.findFirstOrThrow({ where: { contentItemId }, select: { id: true } });
      await reorderLessonActivities(owner.userId, lesson.id, [added.id, ...lesson.activities.map((a) => a.id)], prisma); // video mở bài đứng đầu
    } else await updateContentItem(owner.userId, videos[0]!.id, { payload: intro }, prisma);
  }
  // sách lật của bài: chép phim vào đúng tên trang sách đang gọi, người đọc tải lại trang là xem được
  const inBook = bookFiles(spec);
  if (!dryRun) {
    for (const [rel, file] of inBook) {
      const key = { layer: "private" as const, key: `books/english-idioms/${rel}` };
      await storageFor(key).put(key.key, readFileSync(join(dir, file)), rel.endsWith(".mp4") ? "video/mp4" : "image/jpeg");
    }
    if (inBook.length) console.log(`  đã chép ${inBook.length} tệp vào sách lật`);
  }
  console.log(dryRun ? "dry-run xong, chưa ghi gì" : `đã gắn: video mở bài${missing ? " (thêm mới)" : ` thay «${title}»`} và ${films.length} video trong mục`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
