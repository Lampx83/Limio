import { describe, expect, it } from "vitest";
import { BOOK_1 } from "./bookLinks";
import {
  IDIOMS_BOOK_COUNT,
  idiomPath,
  idiomSlug,
  idiomsBookLessons,
  idiomsBookPath,
  idiomsBookTitle,
  idiomsSitemapPaths,
  idiomsBookUrlParam,
  parseBookParam,
} from "./idiomsBooks";

describe("Book → bài học → thành ngữ", () => {
  it("Book 1 dùng đúng 5 bài đầu của khoá, mỗi bài 6 cụm", () => {
    const lessons = idiomsBookLessons(1);
    expect(lessons.map((l) => l.lessonId)).toEqual(BOOK_1.map(([id]) => id));
    expect(lessons.every((l) => l.anchors.length === 6)).toBe(true);
  });

  it("Book 2–35 mỗi cuốn 5 bài × 6 cụm = 30 thành ngữ; Book 36 («Extra») chỉ 2 bài, 9 cụm", () => {
    for (let n = 2; n <= 35; n++) {
      const lessons = idiomsBookLessons(n);
      expect(lessons, `Book ${n}`).toHaveLength(5);
      expect(lessons.flatMap((l) => l.anchors), `Book ${n}`).toHaveLength(30);
    }
    const extra = idiomsBookLessons(36);
    expect(extra.map((l) => l.anchors.length)).toEqual([5, 4]);
  });

  it("không bài nào thuộc hai Book, không thành ngữ nào trùng đường dẫn trong cùng Book hay giữa các Book", () => {
    const lessonIds = new Set<string>();
    const slugs = new Set<string>();
    for (let n = 1; n <= IDIOMS_BOOK_COUNT; n++) {
      for (const l of idiomsBookLessons(n)) {
        expect(lessonIds.has(l.lessonId), `bài ${l.lessonId}`).toBe(false);
        lessonIds.add(l.lessonId);
        for (const a of l.anchors) {
          const s = idiomSlug(a);
          expect(s, a).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
          expect(slugs.has(s), `trùng «${s}»`).toBe(false);
          slugs.add(s);
        }
      }
    }
    expect(slugs.size).toBe(30 * 35 + 9);
  });

  it("Book ngoài 1–36 không có bài", () => {
    expect(idiomsBookLessons(0)).toEqual([]);
    expect(idiomsBookLessons(37)).toEqual([]);
  });
});

describe("đường dẫn", () => {
  it("bỏ tiền tố «muc-N-» của mục để ra đường dẫn gọn", () => {
    expect(idiomSlug("muc-3-couch-potato")).toBe("couch-potato");
    expect(idiomSlug("muc-4-don-t-judge-a-book-by-its-cover")).toBe("don-t-judge-a-book-by-its-cover");
  });

  it("trang Book và trang thành ngữ nằm dưới /english-idioms", () => {
    expect(idiomsBookPath(7)).toBe("/english-idioms/book-7");
    expect(idiomPath(1, "couch-potato")).toBe("/english-idioms/book-1/couch-potato");
    expect(idiomsBookUrlParam(12)).toBe("book-12");
  });

  it("chỉ nhận «book-<số 1–36>», không số 0 đứng đầu, không chữ thừa", () => {
    expect(parseBookParam("book-1")).toBe(1);
    expect(parseBookParam("book-36")).toBe(36);
    for (const bad of ["book-0", "book-37", "book-01", "book-1x", "Book-1", "1", "", "book-"]) expect(parseBookParam(bad), bad).toBeNull();
  });

  it("tên Book: 35 tên theo đề cương, Book 36 là Extra", () => {
    expect(idiomsBookTitle(1)).toBe("Everyday Favorites");
    expect(idiomsBookTitle(35)).toBe("Wise Heads and Warm Hearts");
    expect(idiomsBookTitle(36)).toBe("Extra");
  });
});

describe("danh sách URL cho sitemap", () => {
  const book2 = idiomsBookLessons(2);
  const updated = new Map<string, Date>([
    [book2[0]!.lessonId, new Date("2026-12-10T00:00:00Z")],
    [book2[1]!.lessonId, new Date("2026-12-12T00:00:00Z")],
  ]);

  it("Book chỉ có mặt khi có ít nhất một bài đọc được; ngày sửa của Book là ngày mới nhất trong các bài", () => {
    const rows = idiomsSitemapPaths(updated);
    const book = rows.filter((r) => r.kind === "book");
    expect(book.map((r) => r.path)).toEqual(["/english-idioms/book-2"]);
    expect(book[0]!.lastModified).toEqual(new Date("2026-12-12T00:00:00Z"));
  });

  it("chỉ thành ngữ của bài đọc được mới có URL (bài ẩn hay chưa đăng không lọt vào sitemap), mỗi cụm mang ngày sửa của bài mình", () => {
    const idioms = idiomsSitemapPaths(updated).filter((r) => r.kind === "idiom");
    expect(idioms).toHaveLength(12);
    expect(idioms[0]).toMatchObject({ path: `/english-idioms/book-2/${idiomSlug(book2[0]!.anchors[0]!)}`, lastModified: new Date("2026-12-10T00:00:00Z") });
    expect(idioms[11]!.lastModified).toEqual(new Date("2026-12-12T00:00:00Z"));
  });

  it("không có bài nào đọc được thì không có URL nào; ngày không hợp lệ thì bỏ ngày chứ không bịa", () => {
    expect(idiomsSitemapPaths(new Map())).toEqual([]);
    const rows = idiomsSitemapPaths(new Map([[book2[0]!.lessonId, "không phải ngày"]]));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.lastModified === undefined)).toBe(true);
  });
});
