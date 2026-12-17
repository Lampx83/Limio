import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TreeView } from "./TreeView";
import type { TreeData } from "./loadTree";

const data: TreeData = {
  title: "English Idioms",
  gaps: ["Quan hệ bài ôn lấy mẫu từ Book trước: chưa có dữ liệu"],
  kindCounts: { idiom: 3 },
  collections: [
    {
      code: "c1",
      title: "Collection 1",
      books: [
        {
          code: "b1",
          title: "Everyday Favorites",
          lessons: [
            { code: "l1", title: "Working Hard", nuclei: [{ key: "x1", label: "couch potato", kind: "idiom" }, { key: "x2", label: "lend a hand", kind: "idiom" }], webMeasured: true, have: { chu: true, tu: true, am: true, baitap: false, tranh: false, phim: false } },
            { code: "l2", title: "Learning Gets Tough", nuclei: [{ key: "x3", label: "hit the books", kind: "idiom" }], webMeasured: false, have: {} },
          ],
        },
      ],
    },
  ],
  looseBooks: [{ code: "b36", title: "Extra", lessons: [] }],
};

describe("TreeView", () => {
  const html = renderToStaticMarkup(<TreeView data={data} />);

  it("hiện Collection, Book và Lesson theo thứ tự lồng nhau", () => {
    expect(html.indexOf("Collection 1")).toBeLessThan(html.indexOf("Everyday Favorites"));
    expect(html.indexOf("Everyday Favorites")).toBeLessThan(html.indexOf("Working Hard"));
  });

  it("Book không thuộc Collection nằm dưới tiêu đề «Ngoài Collection»", () => {
    expect(html).toContain("Ngoài Collection");
    expect(html.indexOf("Ngoài Collection")).toBeLessThan(html.indexOf("Extra"));
  });

  it("chỗ chưa có dữ liệu hiện ở khung thông tin", () => {
    expect(html).toContain("banner-info");
    expect(html).toContain("chưa có dữ liệu");
  });

  it("Lesson chưa đo được ghi «chưa đo», không ghi là thiếu", () => {
    const second = html.slice(html.indexOf("Learning Gets Tough"));
    expect(second).toContain("chưa đo");
  });

  it("Lesson đo được ghi có hay thiếu từng thứ", () => {
    const first = html.slice(html.indexOf("Working Hard"), html.indexOf("Learning Gets Tough"));
    expect(first).toContain("Tiếng: có");
    expect(first).toContain("Phim: thiếu");
    expect(first).toContain("thiếu");
    expect(first).toContain("couch potato");
  });

  it("ghi số đơn vị mỗi Lesson", () => {
    expect(html).toContain("2 đơn vị");
  });
});

describe("TreeView khi chỉ mở một Book (trang Học liệu)", () => {
  const html = renderToStaticMarkup(<TreeView data={data} openBook="b36" bookHref={(code) => `?sb=${code}`} />);

  it("Book không mở chỉ còn một dòng tóm tắt kèm liên kết, không liệt kê bài và đơn vị", () => {
    expect(html).toContain('href="?sb=b1"');
    expect(html).toContain("Everyday Favorites");
    expect(html).toContain("2 bài, 3 đơn vị");
    expect(html).not.toContain("Working Hard");
    expect(html).not.toContain("couch potato");
  });

  it("Book đang mở vẫn hiện đủ bài và đơn vị", () => {
    const open = renderToStaticMarkup(<TreeView data={data} openBook="b1" bookHref={(code) => `?sb=${code}`} />);
    expect(open).toContain("Working Hard");
    expect(open).toContain("couch potato");
  });
});

