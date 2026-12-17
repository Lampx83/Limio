import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import IdiomsBookIndex from "./IdiomsBookIndex";

describe("IdiomsBookIndex", () => {
  it("liên kết chữ tới trang công khai của cả 36 Book, kèm tên Book", () => {
    const html = renderToStaticMarkup(<IdiomsBookIndex title="Browse every Book" sub="x" />);
    for (let n = 1; n <= 36; n++) expect(html, `Book ${n}`).toContain(`href="/english-idioms/book-${n}"`);
    expect(html).toContain("Book 1: Everyday Favorites");
    expect(html).toContain("Book 36: Extra");
    expect(html).not.toContain("/read/");
  });
});
