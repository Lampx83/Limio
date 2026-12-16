"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/apiUrl";
import { isFree } from "@/lib/formatPrice";
import { toast } from "@/lib/toast";

export interface AdminCourse {
  id: string;
  title: string;
  status: string;
  priceCents: number | null;
  publicAccess: boolean;
  enrollMode: string;
  isSample: boolean;
  isLearnerSample: boolean;
  /** null = theo mặc định hệ thống. */
  virtualLecturerMode: string | null;
  /** Người giảng ảo riêng của khoá; null = theo mặc định hệ thống. */
  virtualLecturerCode: string | null;
  /** Tổ chức sở hữu khoá (nhà xuất bản/trường); quyết định ai xem được Báo cáo nhà xuất bản. */
  organizationId: string | null;
}

const VIRTUAL_LECTURER_OPTIONS = [
  { value: "", label: "Theo mặc định hệ thống" },
  { value: "BAT_BUOC", label: "Bắt buộc" },
  { value: "HIEN", label: "Hiện" },
  { value: "TU_BAT", label: "Em tự bật" },
  { value: "AN", label: "Không hiện" },
];

/** Công tắc bật/tắt kèm nhãn và điều kiện còn thiếu. */
function SampleSwitch({ label, hint, checked, disabled, onChange }: { label: string; hint: string; checked: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="flex items-center gap-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${checked ? "bg-brand-600" : "bg-[rgb(var(--border))]"}`}>
          <span className={`absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-3" : ""}`} />
        </span>
        <span className={checked ? "font-medium" : "text-muted"}>{label}</span>
      </button>
      <p className="ml-9 text-xs text-faint">{hint}</p>
    </div>
  );
}

export default function CourseSettings({
  course,
  orgs,
  lecturers,
}: {
  course: AdminCourse;
  orgs: { id: string; name: string }[];
  /** Danh mục giảng viên ảo, truyền từ server page để không kéo core-lms vào bundle trình duyệt. */
  lecturers: { code: string; name: string; gender: "female" | "male" }[];
}) {
  const [c, setC] = useState(course);
  const [busy, setBusy] = useState(false);

  // Giảng viên mới không ghi danh nên chỉ xem được khoá công khai. Đang là mẫu thì luôn cho tắt, dù khoá đã đổi sang riêng tư.
  const teacherEligible = c.status === "published" && c.publicAccess;
  // "Học thử" ghi danh thật nên khoá phải published + tự ghi danh + miễn phí. Đang là mẫu thì luôn cho tắt.
  const learnerEligible = c.status === "published" && c.enrollMode === "open" && isFree(c.priceCents);

  /** Một đường lưu cho mọi công tắc và ô chọn: khoá thao tác khi đang lưu, lỗi báo bằng toast. */
  async function save(path: string, body: unknown, patch: Partial<AdminCourse>, opts: { errorFor?: (code?: string) => string | undefined; done?: string } = {}) {
    setBusy(true);
    try {
      const r = await fetch(apiUrl(`/api/admin/courses/${c.id}/${path}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const d = (await r.json().catch(() => ({}))) as { error?: string };
        toast.error("Chưa lưu được", { description: opts.errorFor?.(d.error) ?? "Thử lại sau." });
        return;
      }
      setC((x) => ({ ...x, ...patch }));
      if (opts.done) toast.success(opts.done);
    } catch {
      toast.error("Chưa lưu được", { description: "Mạng không ổn định, thử lại sau." });
    } finally {
      setBusy(false);
    }
  }

  // Gắn khoá vào tổ chức = cho quản trị và người xem báo cáo của tổ chức thấy doanh thu, số liệu học tập tổng hợp
  // (docs/tieu-chi/bao-cao-nha-xuat-ban.md, AC8). Hỏi lại trước khi đổi vì đây là quyết định chia sẻ dữ liệu.
  function changeOrganization(value: string) {
    const next = value === "" ? null : value;
    if (next === c.organizationId) return;
    const nextName = orgs.find((o) => o.id === next)?.name ?? "";
    const currentName = orgs.find((o) => o.id === c.organizationId)?.name ?? "tổ chức";
    const question = next
      ? `Gắn "${c.title}" vào ${nextName}? Quản trị viên và người xem báo cáo của ${nextName} sẽ thấy doanh thu và số liệu học tập tổng hợp của khoá này.`
      : `Gỡ "${c.title}" khỏi ${currentName}? Họ sẽ không xem được báo cáo của khoá này nữa.`;
    if (!window.confirm(question)) return;
    void save("organization", { organizationId: next }, { organizationId: next }, { done: next ? `Đã gắn vào ${nextName}` : "Đã gỡ khỏi tổ chức" });
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-2 p-4">
        <h2 className="font-semibold">Tổ chức sở hữu</h2>
        <select value={c.organizationId ?? ""} disabled={busy} aria-label="Tổ chức sở hữu khoá" onChange={(e) => changeOrganization(e.target.value)} className="input max-w-md text-sm">
          <option value="">Chưa thuộc tổ chức nào</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-faint">Quản trị viên và người xem báo cáo của tổ chức sẽ thấy doanh thu và số liệu học tập tổng hợp của khoá.</p>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">Khoá mẫu</h2>
        <p className="text-xs text-muted">Khoá mẫu hiện sẵn cho người mới xem thử khi họ chưa có khoá nào.</p>
        <SampleSwitch
          label="Cho giảng viên"
          hint={c.isSample || teacherEligible ? "Hiện cho giảng viên chưa có khoá nào xem thử." : "Cần publish và bật đọc công khai trước."}
          checked={c.isSample}
          disabled={busy || (!c.isSample && !teacherEligible)}
          onChange={(next) =>
            void save("sample", { isSample: next }, { isSample: next }, {
              errorFor: (code) => (code === "sample_requires_public" ? "Khoá cần đã publish và bật đọc công khai thì mới làm khoá mẫu được." : undefined),
            })
          }
        />
        <SampleSwitch
          label="Cho học viên"
          hint={c.isLearnerSample || learnerEligible ? "Hiện ở thẻ «Thử học ngay»; nhiều khoá bật thì hiện khoá bật gần nhất." : "Cần publish, cho tự ghi danh và miễn phí trước."}
          checked={c.isLearnerSample}
          disabled={busy || (!c.isLearnerSample && !learnerEligible)}
          onChange={(next) =>
            void save("learner-sample", { on: next }, { isLearnerSample: next }, {
              errorFor: (code) =>
                code === "learner_sample_requires_open_free" ? "Khoá cần đã publish, cho học viên tự ghi danh và miễn phí thì mới làm khoá mẫu cho học viên được." : undefined,
            })
          }
        />
      </section>

      <section className="card grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Giảng viên ảo</h2>
        <label className="block text-xs text-muted">
          <span className="mb-1 block">Chế độ hiện</span>
          <select
            value={c.virtualLecturerMode ?? ""}
            disabled={busy}
            onChange={(e) => {
              const mode = e.target.value === "" ? null : e.target.value;
              void save("virtual-lecturer", { mode }, { virtualLecturerMode: mode });
            }}
            className="input text-sm"
          >
            {VIRTUAL_LECTURER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-muted">
          <span className="mb-1 block">Người giảng</span>
          <select
            value={c.virtualLecturerCode ?? ""}
            disabled={busy}
            onChange={(e) => {
              const lecturerCode = e.target.value === "" ? null : e.target.value;
              void save("virtual-lecturer", { lecturerCode }, { virtualLecturerCode: lecturerCode });
            }}
            className="input text-sm"
          >
            <option value="">Theo mặc định hệ thống</option>
            {lecturers.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.gender === "female" ? "nữ" : "nam"})
              </option>
            ))}
          </select>
        </label>
      </section>
    </div>
  );
}
