/**
 * Tranh đã thay bằng thay-tranh.ts mang tên tệp mới ngẫu nhiên: tìm địa chỉ bài ĐANG dùng cho từng mã, đối chiếu bằng md5 của tệp trong kho.
 *   tsx tim-tranh.ts <thư mục ve-lai-het> <mã.json [..]> <ra.json>
 * Ứng viên là các tranh trong những khối bài/câu hỏi mà bản lưu truoc-*.json cho thấy đã bị sửa ở lượt gắn tranh đó. Chỉ đọc.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { storageFor } from "../../../src/lib/storage";
import { lessonImageKeyFromFilename } from "../../../src/lib/storage-keys";

const URL_RE = /\/api\/lesson-media\/images\/[A-Za-z0-9._-]+\.webp/g;
const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");
const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));

async function main() {
  const [dir, idsFile, outFile] = process.argv.slice(2) as [string, string, string];
  const ids: string[] = read(idsFile);
  const content = new Map((await prisma.contentItem.findMany({
    where: { lesson: { module: { course: { slug: "english-idioms" } } } }, select: { id: true, payload: true },
  })).map((c) => [c.id, c.payload]));
  const questions = new Map((await prisma.quizQuestion.findMany({
    where: { quiz: { lesson: { module: { course: { slug: "english-idioms" } } } } },
    select: { id: true, prompt: true, explanation: true, options: { select: { id: true, label: true } } },
  })).map((q) => [q.id, q]));

  const hashes = new Map<string, string>();
  const hashOf = async (url: string) => {
    if (!hashes.has(url)) {
      const key = lessonImageKeyFromFilename(url.split("/").pop()!);
      hashes.set(url, key ? md5(await storageFor(key).get(key.key).catch(() => Buffer.alloc(0))) : "");
    }
    return hashes.get(url)!;
  };

  const batches = readdirSync(dir).filter((f) => /^gan-.*\.json$/.test(f)).sort();
  const out: Record<string, string> = {};
  for (const id of ids) {
    const want = md5(readFileSync(join(dir, `${id}.webp`)));
    for (const g of batches) {
      if (!(read(join(dir, g)) as { id: string }[]).some((e) => e.id === id)) continue;
      const backup = read(join(dir, g.replace(/^gan-/, "truoc-"))) as { content: { id: string }[]; questions: { id: string }[] };
      const now = [...backup.content.map((c) => content.get(c.id)), ...backup.questions.map((q) => questions.get(q.id))];
      for (const url of new Set(JSON.stringify(now).match(URL_RE) ?? [])) {
        if ((await hashOf(url)) === want) { out[id] = url; break; }
      }
      if (out[id]) break;
    }
  }
  writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log(`tìm được ${Object.keys(out).length}/${ids.length} tranh đang dùng; đã đọc ${hashes.size} tệp`);
  await prisma.$disconnect();
}

main();
