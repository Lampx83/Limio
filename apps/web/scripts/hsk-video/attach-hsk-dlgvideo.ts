/**
 * Gắn video hội thoại HSK (render.py dựng) vào đầu bài, rồi ghi bản tiến độ công khai. Chạy trong ảnh worker của Limio trên server 224.
 *
 *   tsx scripts/attach-hsk-dlgvideo.ts /w [--dry-run] [--limit N]
 *
 * CHỈ gắn khi có tệp /w/APPROVED (nội dung "a" hoặc "b": bố cục thầy đã duyệt). Chưa có thì chỉ ghi tiến độ.
 * Idempotent: bài đã có bất kỳ khối video nào thì bỏ qua. Không đụng hsk-4-goc. Mỗi bài gắn xong ghi /w/attached/<lesson>.json
 * (contentItemId để hoàn tác bằng cách ẩn khối; tệp trong kho không xoá).
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { createContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../src/lib/storage";
import { lessonFileKeyFromFilename, lessonImageKey, lessonTranscriptKey, lessonVideoKey } from "../src/lib/storage-keys";

const ROOT = process.argv[2]!;
const DRY = process.argv.includes("--dry-run");
const LIMIT = process.argv.includes("--limit") ? Number(process.argv[process.argv.indexOf("--limit") + 1]) : Infinity;
const STATUS_FILE = "hskstatus-1796400000000-7c1e9a4b52d8f036.txt"; // tên cố định, ghi đè mỗi lượt

type Meta = { lesson: string; slug: string; lessonTitle: string; zh: string; durationSec: number };
type Les = { lesson: string; level: number; slug: string };

async function put(kind: "videos" | "transcripts" | "images", path: string, ext: string, mime: string, owner: string) {
  const buf = readFileSync(path);
  if (!buf.byteLength) throw new Error(`tệp rỗng: ${path}`);
  const now = new Date();
  const filename = `${owner}-${now.getTime()}-${randomBytes(8).toString("hex")}.${ext}`;
  const key = (kind === "videos" ? lessonVideoKey : kind === "transcripts" ? lessonTranscriptKey : lessonImageKey)(now, filename);
  await storageFor(key).put(key.key, buf, mime);
  return `/api/lesson-media/${kind}/${filename}`;
}

async function attachOne(m: Meta, dir: string): Promise<"added" | "skipped"> {
  const mark = `${ROOT}/attached/${m.lesson}.json`;
  if (m.slug === "hsk-4-goc") throw new Error("không đụng HSK 4");
  const lesson = await prisma.lesson.findUnique({
    where: { id: m.lesson },
    select: { id: true, title: true, module: { select: { course: { select: { id: true, slug: true } } } }, contentItems: { where: { type: "video" }, select: { id: true } } },
  });
  if (!lesson || lesson.module.course.slug !== m.slug) throw new Error(`bài không khớp khoá: ${m.lesson}`);
  if (lesson.contentItems.length) {
    if (!DRY) writeFileSync(mark, JSON.stringify({ skipped: "bài đã có video", items: lesson.contentItems.map((c) => c.id) }));
    return "skipped";
  }
  const owner = await prisma.courseInstructor.findFirst({ where: { courseId: lesson.module.course.id, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("khoá không có chủ");
  const stem = `${dir}/${m.lesson}`;
  if (DRY) {
    for (const e of ["mp4", "vtt", "jpg"]) if (!existsSync(`${stem}.${e}`)) throw new Error(`thiếu ${stem}.${e}`);
    return "added";
  }
  const url = await put("videos", `${stem}.mp4`, "mp4", "video/mp4", owner.userId);
  const transcriptUrl = await put("transcripts", `${stem}.vtt`, "vtt", "text/plain; charset=utf-8", owner.userId);
  const posterUrl = await put("images", `${stem}.jpg`, "jpg", "image/jpeg", owner.userId);
  const payload = {
    url, transcriptUrl, posterUrl, durationSec: m.durationSec, captionLang: "zh", captionLabel: "中文 · Tiếng Việt",
    title: `Video hội thoại: ${m.zh}`, caption: "Xem tranh, nghe hội thoại của bài và đọc chữ Hán, phiên âm, nghĩa tiếng Việt.",
  };
  const created = await createContentItem(owner.userId, lesson.id, { type: "video", payload, orderIndex: 999 }, prisma);
  // SQL thuần: tránh đọc lại cả dòng ContentItem (xem attach-lesson-videos.ts).
  await prisma.$transaction([
    prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = "orderIndex" + 1 WHERE "lessonId" = ${lesson.id} AND id <> ${created.contentItemId}`,
    prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = 0 WHERE id = ${created.contentItemId}`,
  ]);
  writeFileSync(mark, JSON.stringify({ contentItemId: created.contentItemId, ...payload, slug: m.slug, at: new Date().toISOString() }));
  return "added";
}

function readJson<T>(p: string, d: T): T { try { return JSON.parse(readFileSync(p, "utf8")) as T; } catch { return d; } }

async function main() {
  mkdirSync(`${ROOT}/attached`, { recursive: true });
  const manifest = readJson<Les[]>(`${ROOT}/manifest.json`, []);
  const approved = existsSync(`${ROOT}/APPROVED`) ? readFileSync(`${ROOT}/APPROVED`, "utf8").trim() : "";
  const layout = approved || (existsSync(`${ROOT}/LAYOUT`) ? readFileSync(`${ROOT}/LAYOUT`, "utf8").trim() : "b");
  const dir = `${ROOT}/out/${layout}`;
  const metas = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => readJson<Meta | null>(`${dir}/${f}`, null)).filter((m): m is Meta => !!m) : [];
  let added = 0, errors: string[] = [];
  if (approved || DRY) {
    for (const m of metas) {
      if (added >= LIMIT) break;
      if (existsSync(`${ROOT}/attached/${m.lesson}.json`)) continue;
      try { if ((await attachOne(m, dir)) === "added") { added++; console.log(`${DRY ? "(chạy thử)" : "✔"} ${m.slug} ${m.lessonTitle}`); } }
      catch (e) { errors.push(`${m.slug} ${m.lessonTitle}: ${(e as Error).message}`); console.log("LỖI", errors.at(-1)); }
    }
  }
  const done = new Set(readdirSync(`${ROOT}/attached`).map((f) => f.replace(/\.json$/, "")));
  const rendered = new Set(metas.map((m) => m.lesson));
  const levels = [...new Set(manifest.map((l) => l.level))].sort();
  const rows = levels.map((v) => {
    const ls = manifest.filter((l) => l.level === v);
    return `HSK ${v}: dựng ${ls.filter((l) => rendered.has(l.lesson)).length}/${ls.length}, đã đăng ${ls.filter((l) => done.has(l.lesson)).length}/${ls.length}`;
  });
  const vn = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const extra = existsSync(`${ROOT}/viec-khac.txt`) ? readFileSync(`${ROOT}/viec-khac.txt`, "utf8") : "";
  const text = [
    `TIẾN ĐỘ HOÀN THIỆN KHOÁ HSK — cập nhật ${vn} (giờ Việt Nam)`,
    "",
    `Video bài hội thoại: dựng ${manifest.filter((l) => rendered.has(l.lesson)).length}/${manifest.length}, đã đăng lên bài ${manifest.filter((l) => done.has(l.lesson)).length}/${manifest.length}.`,
    approved ? `Bố cục đã duyệt: ${approved}. Lỗi đăng ở lượt này: ${errors.length}.` : "CHƯA ĐĂNG: đang chờ thầy duyệt video mẫu.",
    ...rows,
    ...errors.slice(0, 5).map((e) => `Lỗi: ${e}`),
    "",
    extra,
  ].join("\n");
  writeFileSync(`${ROOT}/status.txt`, text);
  if (!DRY) {
    const key = lessonFileKeyFromFilename(STATUS_FILE);
    if (!key) throw new Error("tên tệp tiến độ không hợp lệ");
    await storageFor(key).put(key.key, Buffer.from(text, "utf8"), "text/plain; charset=utf-8");
  }
  console.log(`${new Date().toISOString()} đăng thêm ${added}, lỗi ${errors.length}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
