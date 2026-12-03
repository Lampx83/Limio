/**
 * Đổi một cụm chữ trong khối richtext của MỘT ContentItem thành chữ đậm (<strong>).
 * Chỉ đọc/ghi đúng một hàng bằng SQL thô (tránh lỗi enum ContentType mới hơn client dev).
 *
 *   tsx bold-text-in-item.ts --item <id> --phrase "6 từ" --within "Làm quen với 6 từ đầu tiên" --backup out.json [--apply]
 *
 * Không có --apply thì chỉ in kết quả dự kiến. Dùng với prodrun.sh để chạy vào prod.
 */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const id = arg("item");
  const phrase = arg("phrase");
  const within = arg("within");
  const backup = arg("backup");
  const apply = process.argv.includes("--apply");
  if (!id || !phrase || !within) throw new Error("Thiếu --item/--phrase/--within");

  const rows = await prisma.$queryRaw<{ type: string; payload: Record<string, unknown> }[]>`
    SELECT "type"::text AS type, "payload" FROM "ContentItem" WHERE "id" = ${id}`;
  if (rows.length !== 1) throw new Error(`Không thấy đúng 1 hàng (có ${rows.length})`);
  const { type, payload } = rows[0];
  console.log("type:", type, "| khoá payload:", Object.keys(payload).join(","));

  // Tìm khoá chuỗi chứa cụm ngữ cảnh.
  const keys = Object.keys(payload).filter((k) => typeof payload[k] === "string" && (payload[k] as string).includes(within));
  if (keys.length !== 1) throw new Error(`Cần đúng 1 khoá chứa ngữ cảnh, thấy: ${keys.join(",") || "(không)"}`);
  const key = keys[0];
  const html = payload[key] as string;

  const count = html.split(within).length - 1;
  if (count !== 1) throw new Error(`Ngữ cảnh xuất hiện ${count} lần, cần đúng 1`);
  const at = html.indexOf(within);
  const ctx = html.slice(Math.max(0, at - 60), at + within.length + 60);
  console.log("trước:", JSON.stringify(ctx));
  if (html.slice(0, at + within.length).match(/<strong>[^<]*$/)) throw new Error("Đã nằm trong <strong>");

  const newWithin = within.replace(phrase, `<strong>${phrase}</strong>`);
  if (newWithin === within) throw new Error("Cụm chữ không nằm trong ngữ cảnh");
  const next = html.replace(within, newWithin);
  console.log("sau:   ", JSON.stringify(next.slice(Math.max(0, at - 60), at + newWithin.length + 60)));

  if (!apply) {
    console.log("(chưa ghi — thêm --apply)");
    return;
  }
  if (backup) writeFileSync(backup, JSON.stringify({ id, type, payload }, null, 2));
  const newPayload = { ...payload, [key]: next };
  const n = await prisma.$executeRaw`
    UPDATE "ContentItem" SET "payload" = ${JSON.stringify(newPayload)}::jsonb WHERE "id" = ${id}`;
  console.log("đã cập nhật", n, "hàng; sao lưu:", backup);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
