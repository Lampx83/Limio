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

  it("ghi số hạt nhân mỗi Lesson", () => {
    expect(html).toContain("2 hạt nhân");
  });
});
