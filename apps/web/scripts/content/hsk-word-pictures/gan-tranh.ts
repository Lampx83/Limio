/**
 * Gắn tranh đã qua soát (ve_tu.py) vào `imageUrl` của từng mục từ trong khối vocab_list.
 *
 *   tsx scripts/gan-tranh.ts <cấp> <thư mục làm việc> [--apply]
 *
 * Mặc định chạy thử. Chạy lại được: bảng từ → URL ở <thư mục>/attached.json (không tải lên hai lần), mục đã có tranh thì giữ nguyên.
 * Payload gốc của mỗi khối lưu một lần ở <thư mục>/backup/<id khối>.json. Chỉ ghi nếu khối chưa bị ai sửa trong lúc đó.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { storageFor } from "../src/lib/storage";
import { lessonImageKey } from "../src/lib/storage-keys";

type Item = Record<string, unknown> & { id?: string; term?: string };
type Word = { id: string; term: string; targets: { contentItemId: string; itemId: string }[] };

const read = <T>(file: string, empty: T): T => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : empty);

async function main() {
  const [levelArg, dir] = process.argv.slice(2);
  const level = Number(levelArg);
  const apply = process.argv.includes("--apply");
  if (!level || !dir) throw new Error("usage: gan-tranh.ts <cấp> <thư mục> [--apply]");
  if (level === 4) throw new Error("Không đụng HSK 4");
  const words = read<Word[]>(join(dir, "words.json"), []);
  const state = read<Record<string, { ok?: boolean }>>(join(dir, "state.json"), {});
  const mapFile = join(dir, "attached.json");
  const urls = read<Record<string, string>>(mapFile, {});
  mkdirSync(join(dir, "backup"), { recursive: true });

  // khối → các mục cần gắn
  const blocks = new Map<string, { itemId: string; word: Word }[]>();
  for (const word of words) {
    if (!state[word.id]?.ok) continue;
    for (const t of word.targets) blocks.set(t.contentItemId, [...(blocks.get(t.contentItemId) ?? []), { itemId: t.itemId, word }]);
  }

  async function upload(word: Word): Promise<string> {
    if (urls[word.id]) return urls[word.id]!;
    if (!apply) return `/dry-run/${word.id}.webp`;
    const now = new Date();
    const filename = `hskword-${now.getTime()}-${randomBytes(8).toString("hex")}.webp`;
    const key = lessonImageKey(now, filename);
    await storageFor(key).put(key.key, readFileSync(join(dir!, "anh", `${word.id}.webp`)), "image/webp");
    urls[word.id] = `/api/lesson-media/images/${filename}`;
    writeFileSync(mapFile, JSON.stringify(urls, null, 1));
    return urls[word.id]!;
  }

  let changedBlocks = 0;
  let attached = 0;
  for (const [cid, wanted] of blocks) {
    const [row] = await prisma.$queryRaw<{ payload: { items?: Item[] }; raw: string; slug: string; type: string }[]>`
      select ci.payload, ci.payload::text as raw, c.slug, ci.type::text as type
      from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" m on m.id = l."moduleId" join "Course" c on c.id = m."courseId"
      where ci.id = ${cid}`;
    if (!row || row.type !== "vocab_list" || row.slug !== `hsk-${level}-goc`) {
      console.warn(`bỏ qua khối ${cid}: không còn là từ vựng của hsk-${level}-goc`);
      continue;
    }
    let changed = 0;
    for (const { itemId, word } of wanted) {
      const item = row.payload.items?.find((i) => i.id === itemId);
      if (!item || item.term !== word.term || item.imageUrl) continue;
      item.imageUrl = await upload(word);
      changed++;
    }
    if (!changed) continue;
    const backup = join(dir, "backup", `${cid}.json`);
    if (apply) {
      if (!existsSync(backup)) writeFileSync(backup, row.raw);
      const n = await prisma.$executeRaw`update "ContentItem" set payload = ${JSON.stringify(row.payload)}::jsonb where id = ${cid} and payload = ${row.raw}::jsonb`;
      if (!n) {
        console.warn(`khối ${cid} vừa bị sửa, để lượt sau`);
        continue;
      }
    }
    changedBlocks++;
    attached += changed;
  }
  console.log(`${apply ? "đã gắn" : "sẽ gắn"}: ${attached} tranh vào ${changedBlocks} khối`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
