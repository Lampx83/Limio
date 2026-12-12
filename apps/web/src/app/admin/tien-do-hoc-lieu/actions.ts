"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { setCourseRunning, setTicked } from "@/lib/activeCourse";
import { ITEMS } from "@/lib/courseItems";
import { loadProfiles } from "./loadMaterials";

async function adminProfiles() {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) throw new Error("forbidden");
  return { userId: session.user.id, profiles: await loadProfiles() };
}

/** Mã bật/tích được: giáo trình đã khai, hoặc tên một khoá (khoá chưa khai tự nó là một giáo trình). */
async function knownKeys(profiles: { key: string }[], key: string): Promise<string[]> {
  const keys = profiles.map((p) => p.key);
  if (keys.includes(key)) return keys;
  return (await prisma.course.findUnique({ where: { slug: key }, select: { id: true } })) ? [...keys, key] : keys;
}

/** Bấm Chạy (on=1) hoặc Tạm nghỉ (on=0) cho một giáo trình; các giáo trình khác giữ nguyên, nên chạy được nhiều giáo trình cùng lúc. */
export async function setCourseRunningAction(form: FormData): Promise<void> {
  const { userId, profiles } = await adminProfiles();
  const khoa = String(form.get("khoa") ?? "");
  await setCourseRunning(userId, khoa, form.get("on") === "1", await knownKeys(profiles, khoa));
  revalidatePath("/admin/tien-do-hoc-lieu");
  revalidatePath("/admin/courses");
  revalidatePath("/admin/courses/[courseId]", "page");
}

export async function tickItem(course: string, item: string, on: boolean): Promise<void> {
  const { profiles } = await adminProfiles();
  if (!(await knownKeys(profiles, course)).includes(course) || !ITEMS.some((i) => i.key === item)) throw new Error("không có ô này");
  await setTicked(course, item, on === true);
  revalidatePath("/admin/tien-do-hoc-lieu");
  revalidatePath("/admin/courses/[courseId]", "page");
}
