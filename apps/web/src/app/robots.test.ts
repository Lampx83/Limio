import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://limio.vn" }));

import robots from "./robots";

const disallow = () => {
  vi.stubEnv("NODE_ENV", "production");
  const rules = robots().rules as Array<{ disallow: string[] }>;
  return rules[0]!.disallow;
};

describe("robots.txt", () => {
  afterEach(() => vi.unstubAllEnvs());

  // Chặn crawl thì Google không đọc được noindex, vẫn đưa URL trần vào kết quả.
  it.each(["/signin", "/tournaments"])("cho đọc %s để thấy noindex", (path) => {
    expect(disallow().filter((d) => path.startsWith(d))).toEqual([]);
    expect(middleware(new NextRequest(`https://limio.vn${path}`)).headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("vẫn chặn các biến thể /signin?callbackUrl=…", () => {
    expect(disallow().some((d) => "/signin?callbackUrl=/me".startsWith(d))).toBe(true);
  });

  // Trang công khai của sách English Idioms (SEO): phải crawl được và không bị gắn noindex
  it.each(["/english-idioms", "/english-idioms/book-1", "/english-idioms/book-36/couch-potato"])("mở %s cho Google, không noindex", (path) => {
    expect(disallow().some((d) => path.startsWith(d))).toBe(false);
    expect(middleware(new NextRequest(`https://limio.vn${path}`)).headers.get("x-robots-tag")).toBeNull();
  });

  // Sách lật cần tài khoản: chuyển hướng đăng nhập và đã noindex ở route; không chặn crawl để Google đọc được noindex
  it("không chặn crawl /read (route tự gắn noindex)", () => {
    expect(disallow().some((d) => "/read/english-idioms".startsWith(d))).toBe(false);
  });
});
