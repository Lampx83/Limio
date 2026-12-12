"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { setTicked, switchActiveCourse } from "@/lib/activeCourse";
import { ITEMS } from "@/lib/courseItems";
import { loadProfiles } from "./loadMaterials";

async function adminProfiles() {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) throw new Error("forbidden");
  return { userId: session.user.id, profiles: await loadProfiles() };
}

export async function chooseActiveCourse(form: FormData): Promise<void> {
  const { userId, profiles } = await adminProfiles();
  await switchActiveCourse(userId, String(form.get("khoa") ?? ""), profiles.map((p) => p.key));
  revalidatePath("/admin/tien-do-hoc-lieu");
  revalidatePath("/admin/courses");
}

export async function tickItem(course: string, item: string, on: boolean): Promise<void> {
  const { profiles } = await adminProfiles();
  if (!profiles.some((p) => p.key === course) || !ITEMS.some((i) => i.key === item)) throw new Error("không có ô này");
  await setTicked(course, item, on === true);
  revalidatePath("/admin/tien-do-hoc-lieu");
}
