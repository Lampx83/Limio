import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, activeTab, pathInSection } from "@/app/admin/_components/adminNav";
import { materialsHref } from "@/lib/materialsLink";

// Thầy Lâm 12/12/2026: «có gom được cái khoá học và học liệu vào 1 được không?»
describe("gộp Khoá học và Học liệu", () => {
  it("khu Khoá học còn ba tab", () => {
    expect(ADMIN_SECTIONS.content.tabs.map((t) => t.label)).toEqual(["Khoá học", "Nhóm danh mục", "Skill"]);
  });

  it("trang học liệu và trang tạo khoá thuộc tab Khoá học", () => {
    for (const path of ["/admin/courses", "/admin/courses/abc/narrations", "/admin/tien-do-hoc-lieu", "/admin/tao-khoa", "/admin/tao-khoa/abc"]) {
      expect(activeTab(path, "content")?.label).toBe("Khoá học");
      expect(pathInSection(path, "content")).toBe(true);
    }
    expect(activeTab("/admin/skills", "content")?.label).toBe("Skill");
    expect(activeTab("/admin/users", "content")).toBeUndefined();
  });

  const profiles = [
    { key: "english-idioms", courses: "^english-idioms(-[0-9]+)?$" },
    { key: "hsk", courses: "^hsk-" },
  ];

  it("khoá thuộc một giáo trình dẫn tới học liệu của giáo trình đó", () => {
    expect(materialsHref({ id: "c1", slug: "hsk-4" }, profiles, [])).toBe("/admin/tien-do-hoc-lieu?khoa=hsk&xem=muc");
  });

  it("khoá tạo trên web dẫn về trang tạo khoá của nó", () => {
    expect(materialsHref({ id: "c2", slug: "kinh-te-vi-mo" }, profiles, ["c2"])).toBe("/admin/tao-khoa/c2");
  });

  it("khoá khác không có lối vào học liệu", () => {
    expect(materialsHref({ id: "c3", slug: "toan-roi-rac" }, profiles, ["c2"])).toBeNull();
  });

  it("mẫu tên khoá viết sai trong database không làm hỏng danh sách", () => {
    expect(materialsHref({ id: "c4", slug: "hsk-1" }, [{ key: "x", courses: "(" }, ...profiles], [])).toBe("/admin/tien-do-hoc-lieu?khoa=hsk&xem=muc");
  });
});
