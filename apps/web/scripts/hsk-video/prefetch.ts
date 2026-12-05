/** Chép (chỉ đọc kho) ảnh và audio của các bài trong manifest vào /w/cache — dùng cho khoá có học liệu bị cổng bảo vệ (HTTP 403). */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { lessonAudioKeyFromFilename, lessonImageKeyFromFilename } from "../src/lib/storage-keys";
import { resolveKey } from "../src/lib/storage-serve";

const ROOT = process.argv[2]!;
const levels = (process.argv[3] ?? "1").split(",").map(Number);
type Les = { level: number; image: string; dialogues: { audio: string }[] };

async function main() {
  mkdirSync(`${ROOT}/cache`, { recursive: true });
  const ls = (JSON.parse(readFileSync(`${ROOT}/manifest.json`, "utf8")) as Les[]).filter((l) => levels.includes(l.level));
  let got = 0, bad = 0;
  for (const url of new Set(ls.flatMap((l) => [l.image, ...l.dialogues.map((d) => d.audio)]))) {
    const name = url.split("/").pop()!;
    if (existsSync(`${ROOT}/cache/${name}`)) continue;
    const key = url.includes("/audio/") ? lessonAudioKeyFromFilename(name) : lessonImageKeyFromFilename(name);
    const r = key ? await resolveKey(key) : null;
    if (!r) { bad++; console.log("không thấy trong kho:", url); continue; }
    writeFileSync(`${ROOT}/cache/${name}.tmp`, await r.get()); renameSync(`${ROOT}/cache/${name}.tmp`, `${ROOT}/cache/${name}`); got++;
  }
  console.log(`đã chép ${got}, thiếu ${bad}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
