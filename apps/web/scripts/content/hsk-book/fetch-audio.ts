/**
 * Chép (chỉ đọc kho) tiếng đọc của một chủ đề cho nút Nghe của sách: mỗi từ, câu ví dụ và lượt thoại có audioUrl trong tệp xuất
 * của export.sql. Mỗi tệp .mp3 đổi thành AAC trong khung mp4 (hear-<khoá>.mp4: cùng khuôn sách Idioms, reader.js phát audio/<khoá>.mp4).
 * Chạy ở nơi có S3_* của web và ffmpeg (container hsk-video trên server 224, xem README):
 *
 *   npx tsx scripts/content/hsk-book/fetch-audio.ts <chu-de.json> <thư mục đích>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { lessonAudioKeyFromFilename } from "../../../src/lib/storage-keys";
import { resolveKey } from "../../../src/lib/storage-serve";
import { audioKey, type Chapter } from "./layout";

/** Mọi audioUrl của chủ đề (từ, câu ví dụ, lượt thoại), bỏ trùng. */
export function audioUrls(chapter: Chapter): string[] {
  const urls = new Set<string>();
  for (const lesson of chapter.lessons) {
    for (const item of lesson.items) {
      const p = item.payload as { items?: { audioUrl?: string; exampleAudioUrl?: string }[]; turns?: { audioUrl?: string }[] };
      for (const v of p.items ?? []) for (const u of [v.audioUrl, v.exampleAudioUrl]) if (u) urls.add(u);
      for (const t of p.turns ?? []) if (t.audioUrl) urls.add(t.audioUrl);
    }
  }
  return [...urls];
}

async function main(sourceFile: string, outDir: string) {
  mkdirSync(outDir, { recursive: true });
  const chapter = JSON.parse(readFileSync(sourceFile, "utf8")) as Chapter;
  let got = 0;
  let bad = 0;
  for (const url of audioUrls(chapter)) {
    const key = audioKey(url);
    const name = /\/audio\/([^"'?#/]+)$/.exec(url)?.[1];
    const dest = `${outDir}/hear-${key}.mp4`;
    if (!key || !name) { bad++; console.log("đường dẫn lạ:", url); continue; }
    if (existsSync(dest)) continue;
    const storageKey = lessonAudioKeyFromFilename(name);
    const file = storageKey ? await resolveKey(storageKey) : null;
    if (!file) { bad++; console.log("không thấy:", name); continue; }
    const raw = `${outDir}/${name}`;
    writeFileSync(raw, await file.get());
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-vn", "-ac", "1", "-c:a", "aac", "-b:a", "56k", "-movflags", "+faststart", dest]);
    if (r.status !== 0) { bad++; console.log("ffmpeg lỗi:", name, String(r.stderr)); continue; }
    got++;
  }
  console.log(`đã chép ${got}, thiếu ${bad}`);
  if (bad) process.exitCode = 1;
}

if (require.main === module) {
  main(process.argv[2]!, process.argv[3]!).then(
    () => process.exit(process.exitCode ?? 0),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
