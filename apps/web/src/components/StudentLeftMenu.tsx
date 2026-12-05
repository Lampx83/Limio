"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSidebarNav } from "./useSidebarNav";
import {
  LayoutDashboard,
  BookOpen,
  CalendarDays,
  Brain,
  Award,
  Star,
  Settings,
  Pencil,
  Target,
  Compass,
  Trophy,
  BarChart3,
  ChevronRight,
  PlayCircle,
  Coins,
  FolderOpen,
  RotateCcw,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAiTokensPageUnlocked, AI_TOKENS_HREF } from "./AiTokensPageContext";
import { CENTER_LEARNER_HREF, LEARNER_GOALS_HREF } from "@/lib/centerAccess.constants";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/dict";

export const STUDENT_MENU_TOGGLE_EVENT = "fbm:student-menu:toggle";

type Item = {
  label: string;
  /** Khoá dịch của nhãn; `label` (tiếng Việt) giữ cho test và làm khoá React. */
  labelKey: MessageKey;
  href: string;
  icon: LucideIcon;
  // Hook cho HelpTour (components/HelpTour.tsx) highlight đúng mục nav.
  tourId?: string;
};

type Group = {
  id: string;
  label: string;
  labelKey: MessageKey;
  items: Item[];
};

/** Cờ quyết định mục có điều kiện nào được hiện (xem `visibleStudentMenuGroups`). */
export type StudentMenuFlags = {
  /** Học viên đang học ở lớp có lịch → "Lịch học". */
  showSchedule?: boolean;
  /** Lớp có lịch hoặc đang có mục tiêu → "Mục tiêu". */
  showGoals?: boolean;
  /** Trang Token AI đã mở khoá. */
  tokensUnlocked?: boolean;
};

const GROUPS: Group[] = [
  {
    id: "learning",
    label: "Học tập", labelKey: "nav.group.learning",
    items: [
      { label: "Khoá học của tôi", labelKey: "nav.myCourses", href: "/me/enrollments", icon: BookOpen, tourId: "help-tour-nav-courses" },
      { label: "Lịch học", labelKey: "nav.schedule", href: CENTER_LEARNER_HREF, icon: CalendarDays },
      { label: "Mục tiêu", labelKey: "nav.goals", href: LEARNER_GOALS_HREF, icon: Target },
      { label: "Ôn tập", labelKey: "nav.review", href: "/me/on-tap", icon: RotateCcw },
      { label: "Ghi chú", labelKey: "nav.notes", href: "/me/notes", icon: Pencil, tourId: "help-tour-nav-notes" },
      { label: "Kỹ năng", labelKey: "nav.skills", href: "/me/skills", icon: Brain, tourId: "help-tour-nav-skills" },
      { label: "Huy hiệu", labelKey: "nav.badges", href: "/me/badges", icon: Award, tourId: "help-tour-nav-badges" },
      { label: "e-Portfolio của tôi", labelKey: "nav.portfolio", href: "/me/portfolio", icon: FolderOpen, tourId: "help-tour-nav-portfolio" },
    ],
  },
  {
    id: "feedback",
    label: "Phản hồi", labelKey: "nav.group.feedback",
    items: [
      { label: "Chấm bài bạn học", labelKey: "nav.peerReview", href: "/me/reviews", icon: Star, tourId: "help-tour-nav-reviews" },
    ],
  },
  {
    id: "explore",
    label: "Khám phá", labelKey: "nav.group.explore",
    items: [
      { label: "Danh mục khoá học", labelKey: "nav.catalog", href: "/catalog", icon: Compass, tourId: "help-tour-nav-catalog" },
      { label: "Đấu trường", labelKey: "nav.tournaments", href: "/tournaments", icon: Trophy, tourId: "help-tour-nav-tournaments" },
      { label: "Bảng xếp hạng", labelKey: "nav.leaderboard", href: "/leaderboard", icon: BarChart3, tourId: "help-tour-nav-leaderboard" },
    ],
  },
  {
    id: "account",
    label: "Tài khoản", labelKey: "nav.group.account",
    items: [
      { label: "Token AI", labelKey: "nav.aiTokens", href: "/me/ai-tokens", icon: Coins, tourId: "help-tour-nav-ai-tokens" },
      { label: "Cài đặt", labelKey: "nav.settings", href: "/me/settings", icon: Settings, tourId: "help-tour-nav-settings" },
    ],
  },
];

const LS_KEY = "fbm-student-menu-collapsed";

/**
 * Các nhóm menu học viên sau khi áp điều kiện hiện — hàm thuần để kiểm thử được mà không cần vẽ giao diện
 * (docs/tieu-chi/limio-language-gop-menu.md, AC2/AC2b).
 */
export function visibleStudentMenuGroups(flags: StudentMenuFlags = {}): Group[] {
  const { showSchedule = false, showGoals = false, tokensUnlocked = true } = flags;
  return GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((it) => {
      if (it.href === AI_TOKENS_HREF) return tokensUnlocked;
      if (it.href === CENTER_LEARNER_HREF) return showSchedule;
      if (it.href === LEARNER_GOALS_HREF) return showGoals;
      return true;
    }),
  }));
}

export default function StudentLeftMenu({
  desktopSidebar = true,
  badges = {},
  continueTo,
  showSchedule = false,
  showGoals = false,
}: {
  desktopSidebar?: boolean;
  badges?: Record<string, { count: number; tone?: "warn" | "danger" }>;
  continueTo?: { href: string; title: string } | null;
  /** Học viên đang học ở lớp có lịch → hiện mục "Lịch học". */
  showSchedule?: boolean;
  /** Lớp có lịch hoặc đang có mục tiêu → hiện mục "Mục tiêu". */
  showGoals?: boolean;
}) {
  const t = useT();
  const tokensUnlocked = useAiTokensPageUnlocked();
  const { pathname, collapsed, toggle, pendingHref, linkProps } = useSidebarNav(LS_KEY);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Mục vừa bấm coi như đang active ngay, không đợi URL đổi.
  const current = pendingHref ?? pathname;
  const closeDrawer = () => setDrawerOpen(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handler = () => setDrawerOpen((v) => !v);
    window.addEventListener(STUDENT_MENU_TOGGLE_EVENT, handler);
    return () => window.removeEventListener(STUDENT_MENU_TOGGLE_EVENT, handler);
  }, []);

  const isActive = (href: string) => {
    if (href === "/me/dashboard") return current === href;
    return current === href || current.startsWith(href + "/");
  };

  const nav = (
    <nav className="flex flex-col gap-1 py-5">
      <div className="mb-3 px-4">
        <Link
          href="/me/dashboard"
          {...linkProps("/me/dashboard", closeDrawer)}
          aria-current={isActive("/me/dashboard") ? "page" : undefined}
          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
            isActive("/me/dashboard")
              ? "border-emerald-300 bg-gradient-to-br from-emerald-100 to-emerald-50 shadow-sm dark:border-emerald-700/60 dark:from-emerald-950/50 dark:to-emerald-950/20"
              : "border-emerald-200/60 bg-gradient-to-br from-emerald-50 to-emerald-100/50 hover:from-emerald-100 hover:to-emerald-50 dark:border-emerald-900/40 dark:from-emerald-950/30 dark:to-emerald-950/10 dark:hover:from-emerald-950/50"
          }`}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-white shadow-sm">
            <LayoutDashboard size={16} strokeWidth={2.5} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              {t("nav.area")}
            </div>
            <div className="truncate text-sm font-semibold text-emerald-900 dark:text-emerald-100">
              {t("nav.learnerArea")}
            </div>
          </div>
        </Link>
      </div>

      {continueTo && (
        <div className="mb-1 px-4">
          <Link
            href={continueTo.href}
            {...linkProps(continueTo.href, closeDrawer)}
            className="group/continue flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-emerald-500 px-3 py-2.5 text-white shadow-sm transition-transform hover:scale-[1.02]"
          >
            <PlayCircle size={18} strokeWidth={2.5} className="shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight">{t("nav.continue")}</div>
              <div className="truncate text-[11px] text-white/80">{continueTo.title}</div>
            </div>
          </Link>
        </div>
      )}

      {visibleStudentMenuGroups({ showSchedule, showGoals, tokensUnlocked }).map((g, idx) => {
        const isCollapsed = !!collapsed[g.id];
        return (
          <div key={g.id} className="px-3">
            {idx > 0 && <div className="mx-1 my-2 h-px bg-token" />}
            <button
              type="button"
              onClick={() => toggle(g.id)}
              className="group flex w-full items-center gap-2 px-1 pt-3 pb-1.5 text-left"
            >
              <span className="flex-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-400">
                {t(g.labelKey)}
              </span>
              <ChevronRight
                size={12}
                className={`text-brand-500 transition-transform ${isCollapsed ? "" : "rotate-90"}`}
              />
            </button>
            {!isCollapsed && (
              <ul className="mt-1 space-y-0.5">
                {g.items.map((it) => {
                  const active = isActive(it.href);
                  const Icon = it.icon;
                  return (
                    <li key={it.label}>
                      <Link
                        href={it.href}
                        {...linkProps(it.href, closeDrawer)}
                        aria-current={active ? "page" : undefined}
                        data-tour={it.tourId}
                        className={`group/item relative flex items-center gap-2.5 rounded-lg pl-3 pr-2 py-2 text-sm transition-colors ${
                          active
                            ? "bg-emerald-50 font-semibold text-emerald-700 shadow-sm dark:bg-emerald-950/40 dark:text-emerald-200"
                            : "text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-muted))] hover:text-[rgb(var(--text))]"
                        }`}
                      >
                        {active && (
                          <span className="absolute inset-y-1 left-0 w-1 rounded-r-full bg-emerald-500" />
                        )}
                        <Icon
                          size={16}
                          className={`shrink-0 ${active ? "text-emerald-600 dark:text-emerald-300" : ""}`}
                          strokeWidth={active ? 2.5 : 2}
                        />
                        <span className="flex-1 truncate">{t(it.labelKey)}</span>
                        {badges[it.href] && badges[it.href]!.count > 0 && (
                          <span
                            className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white ${
                              badges[it.href]!.tone === "danger"
                                ? "bg-danger-600"
                                : badges[it.href]!.tone === "warn"
                                  ? "bg-amber-500"
                                  : "bg-brand-600"
                            }`}
                            aria-label={t("nav.pendingAria", { n: badges[it.href]!.count })}
                          >
                            {badges[it.href]!.count}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {drawerOpen && (
        <div
          className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-sm ${desktopSidebar ? "lg:hidden" : ""}`}
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="absolute left-0 top-0 h-full w-72 overflow-y-auto border-r border-token bg-[rgb(var(--surface))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label={t("nav.close")}
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-muted))]"
            >
              <X size={16} />
            </button>
            {nav}
          </aside>
        </div>
      )}

      {desktopSidebar && (
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-token bg-[rgb(var(--surface))] lg:block">
          {nav}
        </aside>
      )}
    </>
  );
}
