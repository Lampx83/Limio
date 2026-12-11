"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { enqueue, retryNow } from "@/lib/courseFactory/jobs";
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

export async function enqueueSampleAction(courseId: string): Promise<void> {
  await adminId();
  await enqueue(courseId, "sample");
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}

export async function retryJobAction(courseId: string, jobId: string): Promise<void> {
  await adminId();
  await retryNow(courseId, jobId);
  revalidatePath(`/admin/tao-khoa/${courseId}`);
}
