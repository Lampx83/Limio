import { auth } from "@/lib/auth";
import StudentLeftMenu from "@/components/StudentLeftMenu";
import InstructorLeftMenu from "@/components/InstructorLeftMenu";
import AdminSidebar from "@/app/admin/_components/AdminSidebar";
import { getStudentMenuContext } from "@/lib/studentMenuContext";
import { getActiveRole, isTeachingOnly } from "@/lib/active-role";
import { isResearcher } from "@feedbackme/core-lms";
import { unstable_cache } from "next/cache";
import { prisma } from "@feedbackme/db";
import { AssistantProvider } from "@/components/assistant/AssistantProvider";
import AssistantLauncher from "@/components/assistant/AssistantLauncher";
import PlanExpiryBanner from "@/components/PlanExpiryBanner";
import { getInstructorCenterAccess } from "@/lib/centerAccess";
import { getPlansMenu } from "@/lib/plansMenu";

// Khoá giảng viên chỉnh gần nhất, cho câu gợi ý của Lily (giống instructor/layout.tsx).
const getRecentCourseTitle = unstable_cache(
  async (userId: string) => {
    const c = await prisma.course.findFirst({
      where: { instructors: { some: { userId } } },
      orderBy: { updatedAt: "desc" },
      select: { title: true },
    });
    return c?.title ?? null;
  },
  ["instructor-layout-recent-course"],
  { revalidate: 60 },
);

// /me/* là các trang dùng chung mọi role (ví dụ Token AI, Cài đặt tài khoản)
// — cả StudentLeftMenu lẫn InstructorLeftMenu đều trỏ "Token AI" về đây.
// Layout này trước đó luôn gắn cứng StudentLeftMenu, nên một Giảng viên/Admin
// bấm vào từ menu của họ vẫn hạ cánh dưới sidebar "Học viên": badge trên
// header đúng vai trò đang active, nhưng cột trái nói ngược lại — trông y hệt
// việc chuyển role bị lỗi dù cookie/API đã đổi đúng.
export default async function MeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  const roles = session?.user?.roles ?? [];
  const activeRole = await getActiveRole(roles);

  const isStudentWorkspace = activeRole !== "instructor" && activeRole !== "admin";
  const menu = isStudentWorkspace ? await getStudentMenuContext(session?.user?.id) : null;

  const hasResearcherRole =
    activeRole === "instructor" && session?.user?.id
      ? await isResearcher(session.user.id)
      : false;

  const userId = session?.user?.id;
  const centerEnabled = activeRole === "instructor" && userId ? await getInstructorCenterAccess(userId) : false;
  const plansMenu = activeRole === "instructor" && userId ? await getPlansMenu(userId) : false;

  const leftMenu =
    activeRole === "admin" ? (
      <AdminSidebar />
    ) : activeRole === "instructor" ? (
      <InstructorLeftMenu isResearcher={hasResearcherRole} centerEnabled={centerEnabled} teachingOnly={isTeachingOnly(roles)} plansMenu={plansMenu} />
    ) : (
      <StudentLeftMenu
        badges={menu?.badges}
        continueTo={menu?.continueTo}
        showSchedule={menu?.showSchedule}
        showGoals={menu?.showGoals}
      />
    );

  const body = (
    <div className="flex w-full">
      {leftMenu}
      <div className="min-w-0 flex-1">
        {plansMenu && userId ? <PlanExpiryBanner userId={userId} /> : null}
        {children}
      </div>
    </div>
  );

  // Lily có mặt ở mọi trang giảng viên, kể cả /me/* (Gói tài khoản, Token AI).
  if (activeRole === "instructor" && userId) {
    const recentCourseTitle = await getRecentCourseTitle(userId);
    return (
      <AssistantProvider userId={userId} recentCourseTitle={recentCourseTitle}>
        {body}
        <AssistantLauncher />
      </AssistantProvider>
    );
  }
  return body;
}
