import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, activeTab, pathInSection } from "@/app/admin/_components/adminNav";

// Thầy Lâm 12/12/2026: «có gom được cái khoá học và học liệu vào 1 được không?»
describe("gộp Khoá học và Học liệu", () => {
  it("khu Khoá học có bốn tab", () => {
    expect(ADMIN_SECTIONS.content.tabs.map((t) => t.label)).toEqual(["Khoá học", "Học liệu", "Nhóm danh mục", "Skill"]);
  });

  it("Học liệu là một tab riêng của khu Khoá học, kể cả trang cây đơn vị bên trong", () => {
    for (const path of ["/admin/tien-do-hoc-lieu", "/admin/tien-do-hoc-lieu/cay"]) {
      expect(activeTab(path, "content")?.label).toBe("Học liệu");
      expect(pathInSection(path, "content")).toBe(true);
    }
  });

  it("trang tạo khoá thuộc tab Khoá học", () => {
    for (const path of ["/admin/courses", "/admin/courses/abc/narrations", "/admin/tao-khoa", "/admin/tao-khoa/abc"]) {
      expect(activeTab(path, "content")?.label).toBe("Khoá học");
      expect(pathInSection(path, "content")).toBe(true);
    }
    expect(activeTab("/admin/skills", "content")?.label).toBe("Skill");
    expect(activeTab("/admin/users", "content")).toBeUndefined();
  });
});
