"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@feedbackme/db";
import { isAdmin, publishCourse } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { setCourseRunning } from "@/lib/activeCourse";
import { enqueue, redoJob, retryNow } from "@/lib/courseFactory/jobs";
import { confirmOutline, saveOutline } from "@/lib/courseFactory/production";
import type { CourseOutline } from "@/lib/courseFactory/outline";

async function adminId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) throw new Error("forbidden");
  return session.user.id;
}

export async function saveOutlineAction(courseId: string, outline: CourseOutline): Promise<void> {
  await adminId();
  await saveOutline(courseId, outline);
}

export async function confirmOutlineAction(courseId: string, outline: CourseOutline): Promise<void> {
  await confirmOutline(await adminId(), courseId, outline);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

/** Bấm làm là máy chạy luôn, khỏi phải bấm thêm nút Chạy. */
export async function enqueueSampleAction(courseId: string): Promise<void> {
  const actor = await adminId();
  await enqueue(courseId, "sample");
  await run(actor, courseId, true);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

export async function retryJobAction(courseId: string, jobId: string): Promise<void> {
  await adminId();
  await retryNow(courseId, jobId);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

async function run(actor: string, courseId: string, on: boolean): Promise<void> {
  const { slug } = await prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { slug: true } });
  await setCourseRunning(actor, slug, on, [slug]);
  revalidatePath("/admin/courses");
  revalidatePath("/admin/tien-do-hoc-lieu");
}

/** Bật (on) hoặc cho tạm nghỉ (!on) một khoá tạo trên web; các giáo trình khác giữ nguyên. */
export async function toggleMachinesAction(courseId: string, on: boolean): Promise<void> {
  await run(await adminId(), courseId, on);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

export async function enqueueAllAction(courseId: string): Promise<void> {
  const actor = await adminId();
  await enqueue(courseId, "all");
  await run(actor, courseId, true);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

export async function redoJobAction(courseId: string, jobId: string, form: FormData): Promise<void> {
  await adminId();
  await redoJob(courseId, jobId, String(form.get("note") ?? ""));
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

export async function publishAction(courseId: string): Promise<void> {
  await publishCourse(await adminId(), courseId);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}
