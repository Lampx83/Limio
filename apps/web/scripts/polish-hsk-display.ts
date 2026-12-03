/**
 * Dọn hiển thị các khoá HSK (idempotent, chạy lại được sau mỗi đợt nhập khoá mới):
 *   1) hộp chú giải (Ghi nhớ / Ví dụ / Bẫy thường gặp / Mẹo thực hành) có biểu tượng đứng trước nhãn;
 *   2) dấu "[!luu-y]" (không được render) → "⚠️ Lưu ý:";
 *   3) bỏ "· BẢN NHÁP" ở tiêu đề và câu "Bản nháp tự động" ở cuối mô tả khoá hsk-2..9-goc.
 *   tsx scripts/polish-hsk-display.ts <thư mục sao lưu> [--dry-run]
 * Sao lưu các hàng bị sửa trước khi ghi. Không đọc cột `type`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const ICON: Record<string, string> = { "Ghi nhớ": "📌", "Ví dụ": "💬", "Bẫy thường gặp": "🚧", "Mẹo thực hành": "💡" };
const RE = /(margin:0 0 \.3rem">)(Ghi nhớ|Ví dụ|Bẫy thường gặp|Mẹo thực hành)(<\/div>)/g;
const walk = (v: any): any =>
  typeof v === "string" ? v.replace(RE, (_m, a, b, c) => `${a}${ICON[b]} ${b}${c}`).split("[!luu-y]").join("⚠️ Lưu ý:")
  : Array.isArray(v) ? v.map(walk)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
  : v;

async function main() {
  const dir = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const dry = process.argv.includes("--dry-run");
  if (!dir) throw new Error("usage: polish-hsk-display.ts <backupDir> [--dry-run]");
  mkdirSync(dir, { recursive: true });
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `select id, payload from "ContentItem" where payload::text ~ '(Ghi nhớ|Ví dụ|Bẫy thường gặp|Mẹo thực hành)</div>' or payload::text like '%[!luu-y]%'`,
  );
  const todo = rows.filter((r) => JSON.stringify(walk(r.payload)) !== JSON.stringify(r.payload));
  const cs = await prisma.$queryRawUnsafe<any[]>(`select id, slug, title, description from "Course" where slug ~ '^hsk-[2-9]-goc$'`);
  const metaTodo = cs.map((r) => ({
    r,
    t: String(r.title).replace(/\s*·\s*BẢN NHÁP\s*$/, ""),
    d: String(r.description ?? "").replace(/\s*Bản nháp tự động(?: \(phiên bản ghép \d+\))?\.?\s*$/, "").trim(),
  })).filter((x) => x.t !== x.r.title || x.d !== String(x.r.description ?? ""));
  console.log(`khối nội dung cần sửa: ${todo.length}; khoá cần sửa tiêu đề/mô tả: ${metaTodo.map((x) => x.r.slug).join(", ") || "không"}`);
  if (dry) { await prisma.$disconnect(); return; }
  writeFileSync(`${dir}/polish_items_backup.json`, JSON.stringify(todo, null, 1));
  writeFileSync(`${dir}/polish_meta_backup.json`, JSON.stringify(metaTodo.map((x) => x.r), null, 1));
  for (const r of todo) await prisma.$executeRawUnsafe(`update "ContentItem" set payload=$1::jsonb where id=$2`, JSON.stringify(walk(r.payload)), r.id);
  for (const x of metaTodo) await prisma.$executeRawUnsafe(`update "Course" set title=$1, description=$2 where id=$3`, x.t, x.d, x.r.id);
  console.log("đã sửa", todo.length, "khối và", metaTodo.length, "khoá");
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
