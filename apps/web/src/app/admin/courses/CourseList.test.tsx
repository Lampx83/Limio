import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CourseList } from "./CourseList";

const courses = [
  { id: "c1", title: "Khoá đã đăng", status: "published", priceCents: null, currency: "VND" },
  { id: "c2", title: "Khoá nháp", status: "draft", priceCents: 199000, currency: "VND" },
];

describe("danh sách khoá ở trang quản trị: mỗi khoá một dòng", () => {
  const html = renderToStaticMarkup(<CourseList courses={courses} percents={{ c1: 29 }} />);

  it("mỗi dòng dẫn vào trang chi tiết, có tên và giá", () => {
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toContain('href="/admin/courses/c1"');
    expect(html).toContain("Khoá đã đăng");
    expect(html).toContain("Miễn phí");
    expect(html).toMatch(/199[.,]000/);
  });

  it("chỉ khoá đã publish có biểu tượng, không ghi chữ trạng thái", () => {
    expect(html.match(/aria-label="Đã publish"/g)).toHaveLength(1);
    expect(html).not.toContain(">Nháp<");
    expect(html).not.toContain(">Đã publish<");
  });

  it("có cột phần trăm biên soạn, khoá không đo được thì gạch ngang", () => {
    expect(html).toContain("Biên soạn");
    expect(html).toContain("29%");
    expect(html).toContain("—");
  });

  it("không còn tổ chức sở hữu, khoá mẫu, gói bán trên danh sách", () => {
    for (const chu of ["Tổ chức sở hữu", "Khoá mẫu", "Gói bán", "Giọng đọc"]) expect(html).not.toContain(chu);
  });
});
