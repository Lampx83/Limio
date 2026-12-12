"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, TriangleAlert } from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import { EmptyState } from "@/components/ui";
import { CourseList, type CourseListItem } from "./CourseList";

interface OrgOption {
  id: string;
  name: string;
  code: string;
}

interface CoursesResponse {
  stats: {
    all: number;
    byStatus: Record<string, number>;
    noOrg: number;
    teacherSample: number;
    learnerSample: number;
  };
  courses: CourseListItem[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const STATUS_FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "published", label: "Đã publish" },
  { value: "draft", label: "Nháp" },
  { value: "archived", label: "Lưu trữ" },
] as const;

export default function CoursesBrowser() {
  const [data, setData] = useState<CoursesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [orgFilter, setOrgFilter] = useState("");
  const [sampleFilter, setSampleFilter] = useState("");
  const [page, setPage] = useState(0);

  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [percents, setPercents] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    fetch(apiUrl("/api/admin/courses/progress"))
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { percents: Record<string, number> } | null) => setPercents(d?.percents ?? {}))
      .catch(() => setPercents({}));
  }, []);

  useEffect(() => {
    fetch(apiUrl("/api/admin/orgs"))
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { organizations: OrgOption[] } | null) => setOrgs(d?.organizations ?? []))
      .catch(() => setOrgs([]));
  }, []);

  // Gõ xong mới tìm (250 ms): không bắn một request cho mỗi phím.
  useEffect(() => {
    const next = qInput.trim();
    if (next === q) return;
    const t = setTimeout(() => {
      setQ(next);
      setPage(0);
    }, 250);
    return () => clearTimeout(t);
  }, [qInput, q]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (orgFilter) params.set("org", orgFilter);
    if (sampleFilter) params.set("sample", sampleFilter);
    params.set("page", String(page));
    params.set("limit", "25");
    fetch(apiUrl(`/api/admin/courses?${params}`))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: CoursesResponse) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q, status, orgFilter, sampleFilter, page, reloadKey]);

  const hasFilter = q !== "" || status !== "" || orgFilter !== "" || sampleFilter !== "";

  function resetFilters() {
    setQInput("");
    setQ("");
    setStatus("");
    setOrgFilter("");
    setSampleFilter("");
    setPage(0);
  }

  const stats = data?.stats;
  const count = (v: string) => (stats ? (v === "" ? stats.all : (stats.byStatus[v] ?? 0)) : undefined);

  return (
    <>
      {/* Tìm + lọc */}
      <div className="card mb-4 space-y-3 p-4">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            id="courses-search"
            type="search"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            className="input pl-9"
            placeholder="Tìm theo tên hoặc slug, ví dụ: Tiếng Trung, thiet-ke-ui-ux"
            aria-label="Tìm khoá học theo tên hoặc slug"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((f) => {
              const active = status === f.value;
              return (
                <button
                  key={f.value || "all"}
                  type="button"
                  onClick={() => {
                    setStatus(f.value);
                    setPage(0);
                  }}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/30 dark:text-brand-300"
                      : "border-token text-muted hover:bg-[rgb(var(--surface-muted))]"
                  }`}
                >
                  {f.label}
                  <span className="tabular-nums text-faint">{count(f.value)}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <select
              value={orgFilter}
              onChange={(e) => {
                setOrgFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Lọc theo tổ chức"
              className="input !w-auto !py-1.5 text-xs"
            >
              <option value="">Mọi tổ chức</option>
              <option value="none">Chưa thuộc tổ chức{stats ? ` (${stats.noOrg})` : ""}</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select
              value={sampleFilter}
              onChange={(e) => {
                setSampleFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Lọc theo khoá mẫu"
              className="input !w-auto !py-1.5 text-xs"
            >
              <option value="">Mọi khoá</option>
              <option value="teacher">Khoá mẫu cho giảng viên{stats ? ` (${stats.teacherSample})` : ""}</option>
              <option value="learner">Khoá mẫu cho học viên{stats ? ` (${stats.learnerSample})` : ""}</option>
            </select>
            {hasFilter && (
              <button type="button" onClick={resetFilters} className="text-xs text-brand-600 hover:underline">
                Xoá bộ lọc
              </button>
            )}
            <Link href="/admin/tao-khoa" prefetch={false} className="btn-primary btn-sm whitespace-nowrap">
              Tạo khoá mới
            </Link>
          </div>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="banner-danger mb-4 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm">
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
            Chưa tải được danh sách khoá học.
          </span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="btn-secondary btn-sm">
            Thử lại
          </button>
        </div>
      )}

      {!data ? (
        <div className="card space-y-3" aria-busy="true" aria-label="Đang tải danh sách">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-[rgb(var(--surface-muted))]" />
          ))}
        </div>
      ) : data.courses.length === 0 ? (
        hasFilter ? (
          <EmptyState
            icon="🔎"
            title="Không có khoá học nào khớp"
            description="Thử bỏ bớt bộ lọc hoặc gõ từ khoá ngắn hơn."
            actions={[{ label: "Xoá bộ lọc", onClick: resetFilters, variant: "secondary" }]}
          />
        ) : (
          <EmptyState icon="📚" title="Chưa có khoá học nào" description="Khoá học do giảng viên tạo sẽ hiện ở đây." />
        )
      ) : (
        <>
          <p className="mb-2 text-xs text-muted" aria-live="polite">
            {data.total} khoá học
            {loading ? " · đang cập nhật…" : ""}
          </p>

          <div className={`card overflow-hidden p-0 transition-opacity ${loading ? "opacity-60" : ""}`}>
            <CourseList courses={data.courses} percents={percents} />
          </div>

          {data.pageCount > 1 && (
            <div className="mt-3 flex items-center justify-between text-sm text-muted">
              <span>
                Trang {data.page + 1} / {data.pageCount} · {data.total} khoá học
              </span>
              <div className="flex gap-1">
                <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0 || loading} className="btn-ghost btn-sm">
                  ← Trước
                </button>
                <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= data.pageCount - 1 || loading} className="btn-ghost btn-sm">
                  Sau →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
