"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import type { OrgKind } from "@feedbackme/core-lms";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
import { useEffect, useRef, useState } from "react";
import FeedbackMenuItem from "./FeedbackMenuItem";
import RoleSwitcher from "./RoleSwitcher";
import { useEffectiveRole } from "./useEffectiveRole";
import { useT } from "@/lib/i18n/client";
import AvatarImage from "@/components/ui/AvatarImage";

const ROLE_BADGES: Record<string, { label: "role.learner" | "role.instructor" | "role.admin" | "role.mentor"; className: string }> = {
  learner:    { label: "role.learner",   className: "bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300" },
  instructor: { label: "role.instructor", className: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  admin:      { label: "role.admin",   className: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" },
  mentor:     { label: "role.mentor",     className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
};

const ADMIN_BADGE_CLASS =
  "inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-950/40 dark:text-brand-300";

export default function UserMenu({
  name,
  email,
  avatarUrl,
  roles,
  activeRole: cookieRole,
  isResearcher = false,
  isOrgAdmin = false,
  isPlatformAdmin = false,
  adminKinds = [],
  hasReports = false,
}: {
  name: string;
  email: string;
  avatarUrl?: string | null;
  roles?: string[];
  activeRole?: string;
  /** Năng lực cộng thêm, không phải vai chuyển được — chỉ hiện làm nhãn. */
  isResearcher?: boolean;
  /** True nếu user là OrgAdmin của ≥1 trường (hoặc Platform Admin) — xem isAnyOrgAdmin. */
  isOrgAdmin?: boolean;
  /** Admin nền tảng: nhãn "Admin nền tảng" thay cho nhãn các loại tổ chức. */
  isPlatformAdmin?: boolean;
  /** Loại các tổ chức người này được gán quản trị: mỗi loại một nhãn ("Admin trung tâm", "Admin trường", "Admin NXB"). */
  adminKinds?: OrgKind[];
  /** True nếu user mở được trang Báo cáo nhà xuất bản — xem hasAnyReportAccess. */
  hasReports?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const activeRole = useEffectiveRole(cookieRole, roles);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const initials = name
    .split(/\s+/)
    .map((p) => p.replace(/[^\p{L}]/gu, ""))
    .filter((p) => p.length > 0)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  const close = () => setOpen(false);
  const activeBadge = activeRole ? ROLE_BADGES[activeRole] : undefined;

  const smallAvatar = (
    <AvatarImage
      src={avatarUrl}
      className="h-8 w-8 shrink-0 rounded-full object-cover shadow-sm lg:h-7 lg:w-7"
      fallback={
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs lg:h-7 lg:w-7 font-semibold text-white shadow-sm">
          {initials || "?"}
        </span>
      }
    />
  );

  const largeAvatar = (
    <AvatarImage
      src={avatarUrl}
      className="h-9 w-9 shrink-0 rounded-full object-cover shadow-sm"
      fallback={
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-sm font-semibold text-white shadow-sm">
          {initials || "?"}
        </span>
      }
    />
  );

  return (
    <div ref={ref} className="relative" data-user-menu>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex shrink-0 items-center gap-2 rounded-full border border-token bg-[rgb(var(--surface))] p-1 text-sm transition-shadow hover:shadow-card lg:pr-3"
        aria-label={`${t("header.account")}: ${name}`}
        aria-expanded={open}
      >
        {smallAvatar}
        {/* Dưới lg chỉ còn ảnh đại diện: thanh đầu trang chật, tên dài xuống dòng làm vỡ thanh. Tên vẫn có trong menu mở ra. */}
        <span className="hidden max-w-[10rem] truncate font-medium lg:inline short:hidden">{name}</span>
        <span className="hidden text-faint lg:inline" aria-hidden>▾</span>
      </button>

      {open && (
        <div className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl border border-token bg-[rgb(var(--surface))] shadow-card-hover animate-fade-in-up">
          {/* Profile header */}
          <div className="flex items-center gap-3 border-b border-token bg-[rgb(var(--surface-muted))] px-4 py-3">
            {largeAvatar}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-tight">{name}</p>
              <p className="truncate text-xs text-muted">{email}</p>
              {(activeBadge || isResearcher || isPlatformAdmin || adminKinds.length > 0) && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {activeBadge && !(isPlatformAdmin && activeRole === "admin") && (
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${activeBadge.className}`}>
                      {t(activeBadge.label)}
                    </span>
                  )}
                  {isPlatformAdmin ? (
                    <span className={ADMIN_BADGE_CLASS}>{t("userMenu.adminBadge.platform")}</span>
                  ) : (
                    adminKinds.map((k) => (
                      <span key={k} className={ADMIN_BADGE_CLASS}>
                        {t(`userMenu.adminBadge.${k}`)}
                      </span>
                    ))
                  )}
                  {isResearcher && (
                    <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">
                      Researcher
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Account links */}
          <div className="py-1">
            <Item href="/me/dashboard" onClick={close}>{t("userMenu.dashboard")}</Item>
            <Item href="/me/settings" onClick={close}>{t("userMenu.settings")}</Item>
            <FeedbackMenuItem onClick={close} />
            {isOrgAdmin && (
              <Item href="/org-admin" onClick={close}>
                {t("userMenu.orgAdmin")}
              </Item>
            )}
            {hasReports && (
              <Item href="/bao-cao" onClick={close}>
                {t("userMenu.publisherReport")}
              </Item>
            )}
          </div>

          {/* Role switcher */}
          {roles && roles.length > 1 && activeRole && (
            <div className="border-t border-token px-4">
              <RoleSwitcher roles={roles} activeRole={activeRole} variant="switch" />
            </div>
          )}

          {/* Sign out */}
          <button
            onClick={() => signOut({ callbackUrl: `${BASE}/` })}
            className="block w-full border-t border-token px-4 py-2.5 text-left text-sm font-medium text-danger-600 transition-colors hover:bg-danger-50 dark:hover:bg-danger-950/30"
          >
            {t("userMenu.signOut")}
          </button>
        </div>
      )}
    </div>
  );
}

function Item({
  href,
  children,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="block px-4 py-2 text-sm text-[rgb(var(--text))] transition-colors hover:bg-[rgb(var(--surface-muted))] hover:text-brand-600"
    >
      {children}
    </Link>
  );
}
