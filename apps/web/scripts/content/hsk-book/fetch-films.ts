/**
 * Chép (chỉ đọc kho) phim của các bài trong một chủ đề cho sách lật: bài nào có khối video thì tải tệp mp4 về
 * <thư mục đích>/hsk<cấp>q<quyển>l<số bài>.raw.mp4. Dựng thành mp4 720p + ảnh chờ jpg bằng ffmpeg ở bước sau (README):
 *
 *   npx tsx scripts/content/hsk-book/fetch-films.ts <chu-de.json> <thư mục đích> [cấp=1] [quyển=1]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lessonVideoKeyFromFilename } from "../../../src/lib/storage-keys";
import { resolveKey } from "../../../src/lib/storage-serve";

type Chapter = { lessons: { items: { type: string; payload: unknown }[] }[] };

/** [số bài, mã phim, tên tệp trong kho] của mọi bài có khối video. */
export function filmsOf(chapter: Chapter, level = "1", volume = "1"): [number, string, string][] {
  const out: [number, string, string][] = [];
  chapter.lessons.forEach((lesson, i) => {
    const video = lesson.items.find((it) => it.type === "video");
    const name = /\/videos\/([^"'?#/]+)$/.exec((video?.payload as { url?: string } | undefined)?.url ?? "")?.[1];
    if (name) out.push([i, `hsk${level}q${volume}l${i}`, name]);
  });
  return out;
}

async function main(sourceFile: string, outDir: string, level?: string, volume?: string) {
  mkdirSync(outDir, { recursive: true });
  let got = 0;
  let bad = 0;
  for (const [, id, name] of filmsOf(JSON.parse(readFileSync(sourceFile, "utf8")) as Chapter, level, volume)) {
    const dest = `${outDir}/${id}.raw.mp4`;
    if (existsSync(dest)) continue;
    const key = lessonVideoKeyFromFilename(name);
    const file = key ? await resolveKey(key) : null;
    if (!file) {
      bad++;
      console.log("không thấy:", name);
      continue;
    }
    writeFileSync(dest, await file.get());
    got++;
  }
  console.log(`đã chép ${got} phim, thiếu ${bad}`);
  if (bad) process.exitCode = 1;
}

if (require.main === module) {
  main(process.argv[2]!, process.argv[3]!, process.argv[4], process.argv[5]).then(
    () => process.exit(process.exitCode ?? 0),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
