"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { Check, ChevronRight, Headphones, Video, ListChecks, ScrollText } from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import { jumpToTodo, type TodoKey } from "@/lib/lessonTodo";
import { heardPercent } from "@/lib/narration/deckCover";
import { getNarrationState, subscribeNarration } from "@/lib/narration/store";
import { useT } from "@/lib/i18n/client";

/**
 * "What's left to complete" panel. In the lesson frame it is drawn into the
 * bottom bar (`#lesson-progress-slot`), each unmet condition being a button that
 * jumps to it. Owns the auto-complete
 * tracking logic (video watch %, activity completion, scroll-to-end) and POSTs
 * to /complete when every required condition is met.
 *
 * Outside the lesson frame it stays where it is mounted, above the content.
 * Once the lesson is already completed (server tells us via
 * `initiallyCompleted`) only the full progress bar remains.
 *
 * Trackers live here (not in LessonViewBeacon) so nothing else double-fires
 * /complete.
 */

interface AutoCompleteConfig {
  requireVideoWatch: boolean;
  videoThresholdPct: number;
  /** Tỉ lệ video cao nhất máy chủ đã ghi ở các lượt trước (LessonEngagement.maxVideoPct, 0–100): rời bài rồi quay lại không phải xem lại. */
  initialVideoPct?: number;
  /** Video trong bài văn bản phải xem ĐỦ TỪNG cái (data-watch-key, lib/watchKeys.ts), kèm mốc đã ghi ở lượt trước. Có danh sách này thì video khác không tính. */
  requiredVideoKeys?: Array<{ key: string; initialPct: number }>;
  requireAllActivities: boolean;
  pendingActivityCount: number;
  totalActivityCount: number;
  requireScrollToEnd: boolean;
  /** Bài có Bài luyện: phải bấm Kiểm tra mọi câu của các khối luyện (docs/tieu-chi/hoan-thanh-bai-theo-bai-luyen.md). Tuỳ chọn để trang cũ vẫn chạy. */
  requirePractice?: boolean;
  practiceTotal?: number;
  practiceChecked?: number;
  /** Bài có màn hình bìa: phải nghe đủ lời giảng (docs/tieu-chi/bai-slide-man-hinh-bia.md, AC4). */
  requireListen: boolean;
  listenThresholdPct: number;
}

const heardPctSnapshot = (): number => heardPercent(getNarrationState().heard);

export default function LessonCompletionPrompt({
  lessonId,
  courseSlug,
  initiallyCompleted,
  autoComplete,
  inline = false,
}: {
  lessonId: string;
  courseSlug: string;
  initiallyCompleted: boolean;
  autoComplete: AutoCompleteConfig;
  /** Khung bài học: tiến độ và các việc chưa xong hiện ở thanh đáy (ô #lesson-progress-slot); trang không có ô đó thì hiện tại chỗ, một hàng. */
  inline?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [completed, setCompleted] = useState(initiallyCompleted);
  // undefined = chưa tìm (máy chủ và lần dựng đầu): khung bài chưa vẽ gì để không nhảy từ đầu bài xuống đáy.
  const [slot, setSlot] = useState<HTMLElement | null | undefined>(inline ? undefined : null);
  useEffect(() => {
    if (inline) setSlot(document.getElementById("lesson-progress-slot"));
  }, [inline]);
  // Video tracker: highest watched ratio across any video on the page, lượt này hoặc các lượt trước.
  const [liveVideoRatio, setLiveVideoRatio] = useState(0);
  const videoRatio = Math.max(liveVideoRatio, Math.min(1, (autoComplete.initialVideoPct ?? 0) / 100));
  const [liveKeyRatios, setLiveKeyRatios] = useState<Record<string, number>>({});
  const requiredRatios = (autoComplete.requiredVideoKeys ?? []).map(({ key, initialPct }) => Math.max(liveKeyRatios[key] ?? 0, Math.min(1, initialPct / 100)));
  const requiredSeen = requiredRatios.filter((r) => r >= autoComplete.videoThresholdPct / 100).length;
  const videoMet = requiredRatios.length > 0 ? requiredSeen === requiredRatios.length : videoRatio >= autoComplete.videoThresholdPct / 100;
  const activitiesMet =
    !autoComplete.requireAllActivities || autoComplete.pendingActivityCount === 0;
  const practiceMet = !autoComplete.requirePractice || (autoComplete.practiceChecked ?? 0) >= (autoComplete.practiceTotal ?? 0);
  const [scrollMet, setScrollMet] = useState(false);
  const heardPct = useSyncExternalStore(subscribeNarration, heardPctSnapshot, () => 0);
  const listenMet = !autoComplete.requireListen || heardPct >= autoComplete.listenThresholdPct;
  // Prevent double-fire within one page load. /complete is idempotent server-
  // side via eventKey dedup, but no need for noisy network either.
  const firedRef = useRef(false);
  // Once the API call resolves we briefly show the success state before
  // refreshing — gives the learner visual confirmation.
  const [justCompleted, setJustCompleted] = useState(false);

  const fireComplete = useCallback(
    async (
      reason: "watched_threshold" | "listened_threshold" | "all_activities_completed" | "scrolled_to_end",
    ) => {
      if (completed || firedRef.current) return;
      firedRef.current = true;
      try {
        const res = await fetch(apiUrl(`/api/lessons/${lessonId}/complete`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          setCompleted(true);
          setJustCompleted(true);
          // Give the success state ~1s of stage time before reloading so the
          // learner registers what happened.
          setTimeout(() => {
            const leave = () => {
              if (data?.courseCompleted) {
                window.location.href = `/learn/${courseSlug}`;
              } else {
                router.refresh();
              }
            };
            // Đủ ngưỡng nghe khi học viên vẫn đang học toàn màn hình: đợi họ thoát, đừng cắt ngang bài giảng.
            if (!getNarrationState().stage) return leave();
            const off = subscribeNarration(() => {
              if (getNarrationState().stage) return;
              off();
              leave();
            });
          }, 1000);
        } else {
          firedRef.current = false;
        }
      } catch {
        firedRef.current = false;
      }
    },
    [completed, courseSlug, lessonId, router],
  );

  // Video watch tracker. Listens on every <video> in the document; first one
  // to cross threshold wins (typical lesson has one main video, multi-video
  // lessons treat any single one as "engaged enough"). Best-effort: simple
  // currentTime/duration ratio — proper segment tracking is a follow-up.
  const needsEach = (autoComplete.requiredVideoKeys?.length ?? 0) > 0;

  // Phải xem đủ từng video: nghe ở document (capture) vì video trong bài văn bản dựng sau khi khung này đã gắn.
  useEffect(() => {
    if (!needsEach || completed) return;
    const onTime = (e: Event) => {
      const v = e.target as HTMLVideoElement;
      const key = v.getAttribute?.("data-watch-key");
      if (!key || !v.duration || !Number.isFinite(v.duration)) return;
      const ratio = Math.min(1, v.currentTime / v.duration);
      setLiveKeyRatios((prev) => (ratio > (prev[key] ?? 0) ? { ...prev, [key]: ratio } : prev));
    };
    document.addEventListener("timeupdate", onTime, { capture: true });
    return () => document.removeEventListener("timeupdate", onTime, { capture: true });
  }, [needsEach, completed]);

  useEffect(() => {
    if (!autoComplete.requireVideoWatch || needsEach || completed) return;
    const videos = Array.from(document.querySelectorAll("video"));
    if (videos.length === 0) return;
    const ratios = new Map<HTMLVideoElement, number>();
    const onTime = (e: Event) => {
      const v = e.target as HTMLVideoElement;
      if (!v.duration || !Number.isFinite(v.duration) || v.duration === 0) return;
      const prev = ratios.get(v) ?? 0;
      const ratio = Math.min(1, v.currentTime / v.duration);
      if (ratio > prev) ratios.set(v, ratio);
      setLiveVideoRatio(Math.max(...ratios.values(), 0));
    };
    for (const v of videos) v.addEventListener("timeupdate", onTime);
    return () => {
      for (const v of videos) v.removeEventListener("timeupdate", onTime);
    };
  }, [autoComplete.requireVideoWatch, needsEach, completed]);

  // Scroll-to-end via the sentinel rendered by the lesson page.
  useEffect(() => {
    if (!autoComplete.requireScrollToEnd || completed) return;
    const sentinel = document.getElementById("lesson-end-sentinel");
    if (!sentinel) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setScrollMet(true);
          io.disconnect();
        }
      },
      // Không thu hẹp vùng quan sát: sentinel là phần tử cuối <main>, chỉ cách
      // đáy trang một dải padding + Footer. Margin âm ở đáy (-20%) từng khiến
      // nó không bao giờ lọt vào vùng nhìn khi cuộn hết cỡ → bài đọc không
      // được ghi nhận hoàn thành dù đã đọc xong.
      { rootMargin: "0px" },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [autoComplete.requireScrollToEnd, completed]);

  // AND-combine + fire.
  useEffect(() => {
    if (completed || firedRef.current) return;
    const videoOK = !autoComplete.requireVideoWatch || videoMet;
    const activitiesOK = !autoComplete.requireAllActivities || activitiesMet;
    const scrollOK = !autoComplete.requireScrollToEnd || scrollMet;
    if (!(videoOK && activitiesOK && scrollOK && practiceMet && listenMet)) return;
    const reason: "watched_threshold" | "listened_threshold" | "all_activities_completed" | "scrolled_to_end" =
      autoComplete.requireListen
        ? "listened_threshold"
        : autoComplete.requireScrollToEnd &&
            !autoComplete.requireVideoWatch &&
            !autoComplete.requireAllActivities
          ? "scrolled_to_end"
          : autoComplete.requireVideoWatch
            ? "watched_threshold"
            : "all_activities_completed";
    void fireComplete(reason);
  }, [
    activitiesMet,
    autoComplete.requireAllActivities,
    autoComplete.requireScrollToEnd,
    autoComplete.requireVideoWatch,
    completed,
    fireComplete,
    listenMet,
    practiceMet,
    autoComplete.requireListen,
    scrollMet,
    videoMet,
  ]);

  // Gộp video%/hoạt động done-total/đã-cuộn-hết thành MỘT con số cho thanh
  // tiến độ đầu trang — trung bình cộng tỉ lệ hoàn thành của từng điều kiện
  // đang áp dụng cho bài này (chỉ điều kiện nào áp dụng mới tính, ví dụ bài
  // không có video thì không kéo tụt vì "video 0%"). Mỗi điều kiện quy về
  // 0-1 trước khi gộp:
  //   - video: tỉ lệ đã xem so với NGƯỠNG yêu cầu (xem 40% mà ngưỡng 80% thì
  //     tính 0.5, không phải 0.4) — đúng tinh thần "còn cách đích bao xa".
  //   - hoạt động: done/total, đã có sẵn dạng phân số.
  //   - cuộn hết bài: 0 hoặc 1, vì tự thân nó không có "cuộn dở".
  const progressFractions: number[] = [];
  if (autoComplete.requireVideoWatch) {
    const targetRatio = autoComplete.videoThresholdPct / 100;
    const part = (r: number) => (targetRatio > 0 ? Math.min(1, r / targetRatio) : 1);
    progressFractions.push(needsEach ? requiredRatios.reduce((sum, r) => sum + part(r), 0) / requiredRatios.length : part(videoRatio));
  }
  if (autoComplete.requireAllActivities) {
    const total = autoComplete.totalActivityCount;
    const done = total - autoComplete.pendingActivityCount;
    progressFractions.push(total > 0 ? done / total : 1);
  }
  if (autoComplete.requireScrollToEnd) {
    progressFractions.push(scrollMet ? 1 : 0);
  }
  if (autoComplete.requirePractice) {
    const total = autoComplete.practiceTotal ?? 0;
    progressFractions.push(total > 0 ? Math.min(1, (autoComplete.practiceChecked ?? 0) / total) : 1);
  }
  if (autoComplete.requireListen) {
    // Cùng cách tính với video: so với ngưỡng yêu cầu.
    progressFractions.push(autoComplete.listenThresholdPct > 0 ? Math.min(1, heardPct / autoComplete.listenThresholdPct) : 1);
  }
  const lessonProgressPct = completed
    ? 100
    : progressFractions.length > 0
      ? Math.round(
          (progressFractions.reduce((sum, f) => sum + f, 0) / progressFractions.length) * 100,
        )
      : 0;

  const unmetVideoKeys = (autoComplete.requiredVideoKeys ?? []).filter((_, i) => requiredRatios[i]! < autoComplete.videoThresholdPct / 100).map((v) => v.key);
  /** Nội dung ở thanh đáy: một con số, một thanh, rồi mỗi việc chưa xong là một nút nhảy tới chỗ làm. Màn hẹp chỉ hiện việc đầu tiên. */
  const docked = (pending: Array<{ key: string; icon: React.ReactNode; label: string; detail?: string; title?: string }>, note?: string) => (
    <div className="flex min-w-0 flex-col gap-1" data-testid="lesson-progress-dock">
      <div className="flex items-center gap-2">
        <p className="shrink-0 text-xs text-muted">
          <span className="font-semibold tabular-nums">{lessonProgressPct}%</span> <span className="hidden xl:inline">{t("learn.completion.percentDone")}</span>
        </p>
        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]" role="progressbar" aria-label={t("learn.completion.progressAria")} aria-valuenow={lessonProgressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-1.5 rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all" style={{ width: `${lessonProgressPct}%` }} />
        </div>
      </div>
      {note && <p className="truncate text-xs font-semibold text-success-700" role="status">{note}</p>}
      {pending.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {pending.map((r, i) => (
            <button
              key={r.key}
              type="button"
              data-todo={r.key}
              onClick={() => jumpToTodo(r.key as TodoKey, document, unmetVideoKeys)}
              title={r.title ?? `${t("learn.completion.toComplete")} ${r.label}`}
              className={`max-w-full items-center gap-1 rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800 hover:bg-brand-200 ${i === 0 ? "inline-flex" : "hidden sm:inline-flex"}`}
            >
              {r.icon}
              <span className="truncate">{r.label}</span>
              {r.detail && <span className="shrink-0 tabular-nums opacity-80">{r.detail}</span>}
              <ChevronRight size={12} strokeWidth={3} aria-hidden className="shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
  /** Đặt vào thanh đáy khi trang có ô; chưa tìm xong thì chưa vẽ. `undefined` = để nhánh gọi vẽ tại chỗ. */
  const intoSlot = (node: React.ReactNode) => (slot === undefined ? null : slot ? createPortal(node, slot) : undefined);

  const progressBar = (
    <div className={`flex items-center gap-3 ${inline ? "" : "mb-2"}`}>
      <p className="shrink-0 text-sm text-muted">
        <span className="tabular-nums">{lessonProgressPct}%</span> {t("learn.completion.percentDone")}
      </p>
      <div
        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]"
        role="progressbar"
        aria-label={t("learn.completion.progressAria")}
        aria-valuenow={lessonProgressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-1.5 rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all"
          style={{ width: `${lessonProgressPct}%` }}
        />
      </div>
    </div>
  );

  // Đã hoàn thành từ trước khi vào trang này — thanh đứng yên ở 100% (hoàn thành không bị rút lại), bỏ dải chip
  // "để hoàn thành". Riêng bài tập chưa nộp (quiz thêm hay thay sau ngày hoàn thành) thì phải báo, kẻo 100% mà
  // trong bài vẫn ghi "chưa làm".
  if (completed && !justCompleted) {
    const left = autoComplete.requireAllActivities ? autoComplete.pendingActivityCount : 0;
    const label = t("learn.completion.notTakenYet");
    const node = docked(left > 0 ? [{ key: "activities", icon: <ListChecks size={13} />, label, detail: String(left), title: label }] : []);
    const inSlot = intoSlot(node);
    return inSlot === undefined ? (left > 0 ? node : progressBar) : inSlot;
  }

  // Build the checklist rows. Each row has: icon, label (with live progress
  // sub-text where useful), done state.
  const rows: Array<{
    key: string;
    icon: React.ReactNode;
    label: string;
    detail?: string;
    done: boolean;
  }> = [];

  if (autoComplete.requireVideoWatch) {
    const pct = Math.round(videoRatio * 100);
    rows.push({
      key: "video",
      icon: <Video size={13} />,
      label: t("learn.completion.video"),
      detail: videoMet ? undefined : needsEach ? `${requiredSeen}/${requiredRatios.length}` : `${pct}%/${autoComplete.videoThresholdPct}%`,
      done: videoMet,
    });
  }
  if (autoComplete.requireListen) {
    rows.push({
      key: "listen",
      icon: <Headphones size={13} />,
      label: t("learn.completion.listen"),
      detail: listenMet ? undefined : `${heardPct}%/${autoComplete.listenThresholdPct}%`,
      done: listenMet,
    });
  }
  if (autoComplete.requireAllActivities) {
    const done = autoComplete.totalActivityCount - autoComplete.pendingActivityCount;
    rows.push({
      key: "activities",
      icon: <ListChecks size={13} />,
      label: t("learn.completion.activities"),
      detail: activitiesMet
        ? undefined
        : `${done}/${autoComplete.totalActivityCount}`,
      done: activitiesMet,
    });
  }
  if (autoComplete.requirePractice) {
    rows.push({
      key: "practice",
      icon: <ListChecks size={13} />,
      label: t("learn.completion.practice"),
      detail: practiceMet ? undefined : `${autoComplete.practiceChecked ?? 0}/${autoComplete.practiceTotal ?? 0}`,
      done: practiceMet,
    });
  }
  if (autoComplete.requireScrollToEnd) {
    rows.push({
      key: "scroll",
      icon: <ScrollText size={13} />,
      label: t("learn.completion.readAll"),
      done: scrollMet,
    });
  }

  // No tracker applied (shouldn't happen — server always picks at least one,
  // but defensive). Vẫn hiện thanh tiến độ, chỉ bỏ dải chip.
  const inSlot = intoSlot(docked(justCompleted || completed ? [] : rows.filter((r) => !r.done), justCompleted ? t("learn.completion.done") : rows.length > 0 && rows.every((r) => r.done) ? t("learn.completion.savingShort") : undefined));
  if (inSlot !== undefined) return inSlot;
  if (rows.length === 0) return progressBar;

  // Success state — briefly shown before the page refreshes.
  if (justCompleted) {
    return (
      <>
        {progressBar}
        <div className="mb-6 rounded-2xl border-2 border-success-200 bg-success-50 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-600 text-white">
              <Check size={20} strokeWidth={2.5} />
            </span>
            <div>
              <p className="text-sm font-semibold text-success-800">
                {t("learn.completion.done")}
              </p>
              <p className="text-xs text-success-700">
                {t("learn.completion.saving")}
              </p>
            </div>
          </div>
        </div>
      </>
    );
  }

  const allDone = rows.every((r) => r.done);

  // Nén thành dải chip ngang thay vì khung viền dày + danh sách cột dọc —
  // bản cũ tốn cả trăm pixel chiều cao dù chỉ có 1 điều kiện (trường hợp phổ
  // biến nhất), và lặp lại thông tin mỗi hoạt động đã tự hiển thị ngay tại
  // chỗ nó nằm trong bài. Luôn hiện đủ, không thu gọn/mở rộng — 1-3 chip một
  // dòng không cần che bớt.
  const chips = (
      <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="shrink-0 text-xs font-medium text-[rgb(var(--text-muted))]">
        {allDone ? t("learn.completion.savingShort") : t("learn.completion.toComplete")}
      </span>
      {rows.map((r) => (
        <span
          key={r.key}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            r.done
              ? "bg-success-50 text-success-700 dark:bg-success-950/30"
              : "bg-[rgb(var(--surface))] text-[rgb(var(--text-muted))] ring-1 ring-token"
          }`}
        >
          {r.done ? <Check size={12} strokeWidth={3} /> : r.icon}
          <span className={r.done ? "line-through opacity-70" : ""}>{r.label}</span>
          {r.detail && !r.done && <span className="opacity-80">({r.detail})</span>}
        </span>
      ))}
      </div>
  );

  if (inline)
    return (
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="min-w-[14rem] flex-1">{progressBar}</div>
        {chips}
      </div>
    );
  return (
    <>
      {progressBar}
      {chips}
    </>
  );
}
