/**
 * Phát hành một khoá theo slug qua đúng đường `publishCourse` của core-lms (kiểm gắn thẻ kỹ năng, ghi nhật ký).
 *   tsx scripts/publish-course.ts <slug>
 * Người thực hiện là chủ khoá (role owner).
 */
import { prisma } from "@feedbackme/db";
import { publishCourse } from "@feedbackme/core-lms";

async function main() {
  const slug = process.argv[2];
  if (!slug) throw new Error("usage: publish-course.ts <slug>");
  const course = await prisma.course.findUnique({ where: { slug }, select: { id: true, status: true } });
  if (!course) throw new Error(`không có khoá ${slug}`);
  if (course.status === "published") {
    console.log("đã published, không làm gì");
    return;
  }
  const owner = await prisma.courseInstructor.findFirst({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("khoá chưa có chủ");
  await publishCourse(owner.userId, course.id, prisma);
  console.log(`✔ đã phát hành ${slug}`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
