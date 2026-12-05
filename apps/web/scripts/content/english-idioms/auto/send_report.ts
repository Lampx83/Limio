/**
 * Gửi một thư báo tiến độ do report.py soạn, CHỈ tới địa chỉ trong REPORT_TO và chỉ khi đó đúng là một chủ khoá English Idioms.
 *   npx tsx scripts/content/english-idioms/auto/send_report.ts <report.json>
 */
import { readFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { sendEmail } from "@feedbackme/core-lms";

async function main() {
  const { subject, text } = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { subject: string; text: string };
  const to = process.env.REPORT_TO;
  if (!to) throw new Error("thiếu REPORT_TO");
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug: "english-idioms" }, role: "owner", user: { email: to } }, select: { userId: true } });
  if (!owner) throw new Error("REPORT_TO không phải chủ khoá, không gửi");
  const html = `<div style="font:15px/1.6 system-ui,sans-serif;white-space:pre-wrap">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>`;
  const r = await sendEmail({ to, subject, html, text, templateKey: "idioms-progress" });
  await new Promise((done) => setTimeout(done, 2000)); // nhật ký gửi ghi không chờ
  await prisma.$disconnect();
  if (!r.delivered) throw new Error(r.error ?? "chưa gửi (thiếu cấu hình Resend)");
  console.log("đã gửi", r.providerId);
}

main().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
