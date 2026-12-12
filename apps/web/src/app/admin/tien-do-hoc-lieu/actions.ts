"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { setCourseRunning, setTicked } from "@/lib/activeCourse";
import { ITEMS } from "@/lib/courseItems";
import { loadProfiles } from "./loadMaterials";

async function adminProfiles() {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) throw new Error("forbidden");
  return { userId: session.user.id, profiles: await loadProfiles() };
}

/** Bấm Chạy (on=1) hoặc Tạm nghỉ (on=0) cho một giáo trình; các giáo trình khác giữ nguyên, nên chạy được nhiều giáo trình cùng lúc. */
export async function setCourseRunningAction(form: FormData): Promise<void> {
  const { userId, profiles } = await adminProfiles();
  await setCourseRunning(userId, String(form.get("khoa") ?? ""), form.get("on") === "1", profiles.map((p) => p.key));
  revalidatePath("/admin/tien-do-hoc-lieu");
  revalidatePath("/admin/courses");
}

export async function tickItem(course: string, item: string, on: boolean): Promise<void> {
  const { profiles } = await adminProfiles();
  if (!profiles.some((p) => p.key === course) || !ITEMS.some((i) => i.key === item)) throw new Error("không có ô này");
  await setTicked(course, item, on === true);
  revalidatePath("/admin/tien-do-hoc-lieu");
}
