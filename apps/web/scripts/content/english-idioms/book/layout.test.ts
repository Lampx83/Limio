// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bookLinkTarget } from "../../../../src/lib/bookLinks";
import { readBook } from "./content";
import { markIdiom, renderBook } from "./layout";

const book = readBook(JSON.parse(readFileSync(join(__dirname, "source/en.json"), "utf8")));
const html = renderBook(book, (code) => `<svg data-code="${code}"></svg>`);

describe("dàn trang sách", () => {
  it("số trang chia hết cho 4 để đóng sách được", () => {
    const pages = html.match(/<section class="page /g) ?? [];
    expect(pages.length).toBe(24);
  });

  it("mọi mã QR in trong sách đều có đích trên web", () => {
    const codes = [...html.matchAll(/data-code="([a-z0-9]+)"/g)].map((m) => m[1]!);
    expect(new Set(codes)).toEqual(new Set(["ei", "ei0", "ei1", "ei1a", "ei1b", "ei1c", "ei1d", "ei1q"]));
    for (const code of codes) expect(bookLinkTarget(code)).not.toBeNull();
  });

  it("mỗi thành ngữ có phim bấm được trong sách lật", () => {
    for (const film of ["intro", "bai001a", "bai001b", "bai001c", "bai001d"]) expect(html).toContain(`data-video="${film}"`);
  });

  it("tô đậm thành ngữ trong ví dụ, kể cả khi đổi đại từ hay số nhiều", () => {
    expect(markIdiom("Her youngest grandson is the apple of her eye.", "the apple of one's eye")).toContain("<mark>the apple of her eye</mark>");
    expect(markIdiom("Don't let the kids turn into couch potatoes.", "couch potato")).toContain("<mark>couch potatoes</mark>");
    expect(markIdiom("Smart cookie appears in 1939.", "smart cookie")).toContain("<mark>Smart cookie</mark>");
  });

  it("không dùng dấu chấm giữa để nối thông tin", () => {
    expect(html).not.toContain(" · ");
  });
});
