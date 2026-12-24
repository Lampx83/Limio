import type { Metadata } from "next";
import NotificationsPage from "@/app/me/notifications/page";

export const metadata: Metadata = { title: "Thông báo giảng viên" };

export const dynamic = "force-dynamic";

// Instructor-side entry point — shares the same UI but locks the role to
// "instructor" regardless of cookie. Convenient deep-link from the bell's
// "Xem tất cả" when the user is currently in instructor mode.
export default async function InstructorNotificationsPage(
  props: {
    searchParams: Promise<{ type?: string }>;
  }
) {
  return NotificationsPage({ searchParams: props.searchParams, forceRole: "instructor" });
}
