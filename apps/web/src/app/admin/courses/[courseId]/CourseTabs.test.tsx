import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CourseTabs, courseView } from "./CourseTabs";

describe("mọi khoá cùng một bộ tab quản trị", () => {
  it("bốn tab như nhau, chỉ tên gọi mục là theo khoá", () => {
    const idioms = renderToStaticMarkup(<CourseTabs view="bien-soan" unit="thành ngữ" />);
    const other = renderToStaticMarkup(<CourseTabs view="bien-soan" />);
    for (const html of [idioms, other]) {
      expect(html.match(/<a /g)).toHaveLength(4);
      for (const label of ["Biên soạn", "Mỗi bài có gì", "Cài đặt"]) expect(html).toContain(label);
    }
    expect(idioms).toContain("Mỗi thành ngữ có gì");
    expect(other).toContain("Mỗi mục có gì");
  });

  it("đường dẫn lạ thì về tab Biên soạn, tab đang mở được đánh dấu", () => {
    expect(courseView("muc")).toBe("muc");
    expect(courseView("linh-tinh")).toBe("bien-soan");
    expect(courseView(undefined)).toBe("bien-soan");
    expect(renderToStaticMarkup(<CourseTabs view="bai" />)).toMatch(/aria-current="page"[^>]*>Mỗi bài có gì/);
  });
});
