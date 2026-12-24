import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import SettingsForm from "./SettingsForm";

export const metadata: Metadata = { title: "Cài đặt tài khoản" };

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/signin?callbackUrl=/me/settings");

  const me = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: {
      email: true,
      displayName: true,
      avatarUrl: true,
      studentCode: true,
      locale: true,
      timezone: true,
      leaderboardOptOut: true,
      authProviders: { select: { provider: true } },
    },
  });
  const hasPassword = me.authProviders.some((p) => p.provider === "password");
  const isInstructor = (session.user.roles ?? []).includes("instructor");

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <div>
        <span className="chip-brand">Tài khoản</span>
        <h1 className="mt-3 h-display text-3xl font-bold sm:text-4xl">Cài đặt</h1>
        <p className="mt-2 text-muted">
          Quản lý hồ sơ, quyền riêng tư và tùy chọn hiển thị.
        </p>
      </div>
      <div className="card mt-8 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Hướng dẫn sử dụng</p>
            <p className="mt-1 text-sm text-muted">
              Xem lại tour giới thiệu trang tổng quan học tập.
            </p>
          </div>
          <Link href="/me/dashboard?tour=1" className="btn-secondary btn-sm shrink-0">
            Xem lại hướng dẫn
          </Link>
        </div>
        {isInstructor && (
          <div className="flex items-center justify-between gap-3 border-t border-token pt-4">
            <div>
              <p className="font-semibold">Hướng dẫn dành cho giảng viên</p>
              <p className="mt-1 text-sm text-muted">
                Xem lại tour giới thiệu trang tổng quan giảng dạy.
              </p>
            </div>
            <Link href="/instructor/dashboard?tour=1" className="btn-secondary btn-sm shrink-0">
              Xem lại hướng dẫn
            </Link>
          </div>
        )}
      </div>
      <div className="mt-8">
        <SettingsForm
          initial={{
            email: me.email,
            displayName: me.displayName,
            avatarUrl: me.avatarUrl,
            studentCode: me.studentCode,
            locale: me.locale,
            timezone: me.timezone,
            leaderboardOptOut: me.leaderboardOptOut,
            hasPassword,
          }}
        />
      </div>
    </main>
  );
}
