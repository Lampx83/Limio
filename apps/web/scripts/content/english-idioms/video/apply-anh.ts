/**
 * Đưa video của từng thành ngữ (Book 2 trở đi, dựng từ clip đạt hoặc 4 ảnh phim, xem build_anh.py) vào MỘT bài English Idioms
 * (chạy trong container idiom-video-en trên 224, do fetch_anh.py gọi):
 *
 *   npx tsx scripts/content/english-idioms/video/apply-anh.ts --dir <thư mục có films.json> --backup <thư mục> [--dry-run]
 *
 * films.json: {lesson, films: [{key, idiom, mp4, vtt, jpg}]}. Thành ngữ nào có video thì thay tranh ở mục của nó bằng video (tranh vẽ giữ ở data-picture
 * cho bài tập), thành ngữ khác giữ nguyên; thành ngữ không thấy trong bài thì ghi vào result.json (missing), không làm hỏng cả bài.
 * Bản cũ của bài ghi ra --backup trước; tệp cũ vẫn nằm trong kho. Tên tệp đã tải lưu ở <dir>/media-map.json nên chạy lại không tải trùng.
 * Khác apply-video.ts: không có video mở bài (không đụng khối video của bài), thành ngữ có thể thiếu.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey, lessonTranscriptKey, lessonVideoKey } from "../../../../src/lib/storage-keys";
import { lessonNumber, placeSome } from "./place";

type Spec = { lesson: number; films: { key: string; idiom: string; mp4: string; vtt: string; jpg: string }[] };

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
  const n = lessonNumber(spec.lesson);
  const found = await prisma.lesson.findMany({
    // bài đang hiện: cùng số «Lesson n ·» còn có bài ở các phần đã ẩn của cách xếp cũ
    where: { title: { startsWith: `Lesson ${n} ·` }, isHidden: false, module: { isHidden: false, course: { slug: "english-idioms" } } },
    // chỉ đọc loại richtext: prod có loại nội dung mới hơn client
    select: { id: true, title: true, module: { select: { courseId: true } }, contentItems: { where: { type: "richtext" }, select: { id: true, type: true, orderIndex: true, payload: true } } },
  });
  if (found.length !== 1) throw new Error(`cần đúng một bài đang hiện «Lesson ${n} ·», thấy ${found.length}`);
  const lesson = found[0]!;
  const body = lesson.contentItems.find((i) => String((i.payload as { html?: string }).html).includes('id="muc-1-'));
  if (!body) throw new Error(`${lesson.title}: không thấy khối thành ngữ`);
  const html = String((body.payload as { html: string }).html);

  mkdirSync(backupDir, { recursive: true });
  const backup = join(backupDir, `anh${spec.lesson}-${Date.now()}.json`);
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
    return map[file]!;
  }

  // soát khuôn trước khi tải gì: thành ngữ nào không có trong bài thì khỏi tải tệp của nó
  const probe = placeSome(html, spec.films.map((f) => ({ key: f.key, idiom: f.idiom, url: "x", track: "x", poster: "x" })));
  const wanted = spec.films.filter((f) => probe.placed.includes(f.key));
  const films = [];
  for (const f of wanted) films.push({ key: f.key, idiom: f.idiom, url: await upload(f.mp4), track: await upload(f.vtt), poster: await upload(f.jpg) });
  // đọc lại ngay trước khi ghi: tải tệp mất cả phút, trong lúc đó việc khác (IPA, nguồn gốc…) có thể đã sửa cùng khối chữ
  const fresh = await prisma.contentItem.findUniqueOrThrow({ where: { id: body.id }, select: { payload: true } });
  const next = placeSome(String((fresh.payload as { html: string }).html), films);
  if (!dryRun && next.placed.length) await updateContentItem(owner.userId, body.id, { payload: { ...(fresh.payload as object), html: next.html } }, prisma);
  writeFileSync(join(dir, "result.json"), JSON.stringify({ lesson: spec.lesson, placed: next.placed, missing: probe.missing, dryRun }, null, 1));
  console.log(`${dryRun ? "dry-run xong, chưa ghi gì" : "đã gắn"}: ${next.placed.length} video trong mục${probe.missing.length ? `; thiếu: ${probe.missing.join("; ")}` : ""}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
