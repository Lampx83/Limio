import { describe, expect, it } from "vitest";
import { courseJsonLd, fitTitle, isLessonIndexable, isThinCourse, lessonTitle, withoutOutlineNumber, pageMetadata, truncateForMeta } from "./seo";

const base = { slug: "py", title: "Python", description: "Học Python" };

describe("courseJsonLd — giá", () => {
  it("VND lưu thẳng số đồng, không chia 100", () => {
    const ld = courseJsonLd({ ...base, paymentEnabled: true, priceCents: 500_000, currency: "VND" });
    expect(ld.offers.price).toBe("500000");
    expect(ld.offers.priceCurrency).toBe("VND");
  });

  it("tiền tệ khác lưu cent nên chia 100", () => {
    const ld = courseJsonLd({ ...base, paymentEnabled: true, priceCents: 4999, currency: "USD" });
    expect(ld.offers.price).toBe("49.99");
    expect(ld.offers.priceCurrency).toBe("USD");
  });

  it("tắt thanh toán toàn hệ thống thì khoá nào cũng miễn phí", () => {
    const ld = courseJsonLd({ ...base, paymentEnabled: false, priceCents: 4999, currency: "USD" });
    expect(ld.offers.price).toBe("0");
    expect(ld.offers.category).toBe("Free");
  });
});

describe("courseJsonLd — cấu trúc", () => {
  it("khai syllabusSections theo thứ tự module, bỏ qua khi không có", () => {
    expect(courseJsonLd({ ...base, modules: ["A", "B"] }).syllabusSections).toEqual([
      { "@type": "Syllabus", name: "A", position: 1 },
      { "@type": "Syllabus", name: "B", position: 2 },
    ]);
    expect(courseJsonLd(base)).not.toHaveProperty("syllabusSections");
  });

  it("khoá tiếng Anh khai inLanguage en", () => {
    expect(courseJsonLd({ ...base, language: "en" }).inLanguage).toBe("en");
    expect(courseJsonLd(base).inLanguage).toBe("vi-VN");
  });
});

describe("pageMetadata", () => {
  const input = { title: "T", description: "D", path: "/catalog/x" };

  it("noIndex tắt index nhưng vẫn follow", () => {
    const m = pageMetadata({ ...input, noIndex: true });
    expect(m.robots).toMatchObject({ index: false, follow: true });
  });

  it("canonical là URL tuyệt đối của chính trang", () => {
    expect(String(pageMetadata(input).alternates?.canonical)).toMatch(/^https?:\/\/.+\/catalog\/x$/);
  });

  it("locale mặc định vi_VN, ghi đè được cho khoá tiếng Anh", () => {
    expect(pageMetadata(input).openGraph).toMatchObject({ locale: "vi_VN" });
    expect(pageMetadata({ ...input, locale: "en_US" }).openGraph).toMatchObject({ locale: "en_US" });
  });
});

describe("truncateForMeta", () => {
  it("cắt ở ranh giới từ, không vượt quá giới hạn", () => {
    const out = truncateForMeta("một hai ba bốn năm sáu bảy tám chín mười ".repeat(10), 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.endsWith("…")).toBe(true);
  });
});

describe("pageMetadata — hreflang", () => {
  it("khai bản ngôn ngữ khác thành URL tuyệt đối, canonical vẫn là chính trang", () => {
    const m = pageMetadata({
      title: "T",
      description: "D",
      path: "/english-idioms?lang=vi",
      languages: { en: "/english-idioms", vi: "/english-idioms?lang=vi", "x-default": "/english-idioms" },
    });
    expect(String(m.alternates?.canonical)).toMatch(/\/english-idioms\?lang=vi$/);
    const langs = m.alternates?.languages as Record<string, string>;
    expect(Object.keys(langs)).toEqual(["en", "vi", "x-default"]);
    for (const u of Object.values(langs)) expect(u).toMatch(/^https?:\/\//);
  });

  it("không truyền languages thì không khai hreflang", () => {
    expect(pageMetadata({ title: "T", description: "D", path: "/x" }).alternates).not.toHaveProperty("languages");
  });
});

describe("số mục trong tên bài", () => {
  it.each([
    ["2.5 Bootstrapping and Random Forest", "Bootstrapping and Random Forest"],
    ["5.4 · Building a Data Story", "Building a Data Story"],
    ["1.2.3. Mảng", "Mảng"],
    ["5 cách học từ vựng", "5 cách học từ vựng"],
    ["2.5", "2.5"],
  ])("%s → %s", (from, to) => expect(withoutOutlineNumber(from)).toBe(to));

  it("thẻ title không còn số mục", () => {
    expect(lessonTitle("2.4 Gini impurity", "Machine Learning")).toBe("Gini impurity — Machine Learning | Limio");
  });
});

describe("isThinCourse", () => {
  const description = "Khoá tự học có đủ mô tả để người đọc biết mình sẽ học gì.";
  it("khoá thử hoặc mô tả vài chữ (kể cả bọc HTML) là mỏng", () => {
    expect(isThinCourse({ title: "[TEST] Tiếng Trung", description })).toBe(true);
    expect(isThinCourse({ title: "Lớp 4", description: `<p class="${"x".repeat(60)}">Nope</p>` })).toBe(true);
    expect(isThinCourse({ title: "Lớp 4", description: null })).toBe(true);
    expect(isThinCourse({ title: "Test và đánh giá", description })).toBe(false);
  });
});

describe("isLessonIndexable", () => {
  const open = { publicAccess: true, status: "published", lessonHidden: false, moduleHidden: false };

  it("bài công khai, không ẩn thì lập chỉ mục", () => {
    expect(isLessonIndexable(open)).toBe(true);
  });

  it.each([
    ["khoá không mở công khai", { publicAccess: false }],
    ["khoá còn nháp", { status: "draft" }],
    ["bài ẩn", { lessonHidden: true }],
    ["module ẩn", { moduleHidden: true }],
  ])("%s thì không", (_name, change) => {
    expect(isLessonIndexable({ ...open, ...change })).toBe(false);
  });
});

describe("tiêu đề không quá 70 ký tự", () => {
  it("vừa khổ thì để layout gắn hậu tố; dài thì bỏ hậu tố, dài nữa thì cắt; OG giữ tên đầy đủ", () => {
    expect(pageMetadata({ title: "Python", description: "D", path: "/x" }).title).toBe("Python");
    const t66 = "a".repeat(66);
    expect(pageMetadata({ title: t66, description: "D", path: "/x" }).title).toEqual({ absolute: t66 });
    const long = "Tập huấn nâng cao nhận thức ".repeat(5).trim();
    const m = pageMetadata({ title: long, description: "D", path: "/x" });
    expect((m.title as { absolute: string }).absolute.length).toBeLessThanOrEqual(70);
    expect(m.openGraph).toMatchObject({ title: long });
  });

  it("fitTitle lấy cách viết đầu tiên còn vừa", () => {
    expect(fitTitle("x".repeat(71), "vừa", "ngắn")).toBe("vừa");
  });

  it("bài học: đủ chỗ thì có tên khoá, tên bài dài thì bỏ tên khoá, tên bài ngắn thì giữ một phần tên khoá", () => {
    expect(lessonTitle("Mở đầu", "Python cơ bản")).toBe("Mở đầu — Python cơ bản | Limio");
    expect(lessonTitle("Period 2 · Loading and Inspecting Data with Pandas", "Data Cleaning and Preprocessing with Python")).toBe(
      "Period 2 · Loading and Inspecting Data with Pandas | Limio",
    );
    const short = lessonTitle("Final assessment", "Mathematical Foundations for Data Science and Many Other Things Too");
    expect(short).toMatch(/^Final assessment — Mathematical Foundations/);
    expect(short.length).toBeLessThanOrEqual(70);
  });
});
