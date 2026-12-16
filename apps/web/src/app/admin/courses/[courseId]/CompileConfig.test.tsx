import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PROFILES } from "@/lib/courseProfiles";
import type { CourseSummary } from "../../tien-do-hoc-lieu/loadMaterials";

vi.mock("../../tien-do-hoc-lieu/actions", () => ({ setCourseRunningAction: vi.fn(), tickItem: vi.fn() }));

const { CompileConfig } = await import("./CompileConfig");

const profile = DEFAULT_PROFILES.find((p) => p.key === "english-idioms")!;
const summary = { key: profile.key, title: profile.title, profile, steps: [], books: [] } as unknown as CourseSummary;

describe("cấu hình biên soạn trong trang chi tiết khoá", () => {
  const html = renderToStaticMarkup(<CompileConfig summary={summary} running ticked={[]} percent={29} />);

  it("ghi %, cho tạm nghỉ máy và mở trang học liệu", () => {
    expect(html).toContain("29%");
    expect(html).toContain("Tạm nghỉ");
    expect(html).toContain('href="/admin/tien-do-hoc-lieu?khoa=english-idioms"');
  });

  it("mỗi món một dòng có ô tích «Làm»", () => {
    expect(html).toMatch(/type="checkbox"/);
    expect(html).toContain("Làm ");
  });
});
