"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { setActiveCourse } from "@/lib/activeCourse";
import { loadProfiles } from "./loadMaterials";

export async function chooseActiveCourse(form: FormData): Promise<void> {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) throw new Error("forbidden");
  const profiles = await loadProfiles();
  await setActiveCourse(String(form.get("khoa") ?? ""), profiles.map((p) => p.key));
  revalidatePath("/admin/tien-do-hoc-lieu");
}
