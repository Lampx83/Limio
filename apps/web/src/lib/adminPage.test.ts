import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ auth: vi.fn(), isAdmin: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@feedbackme/core-lms", () => ({ isAdmin: m.isAdmin }));

import { viewerIsAdmin } from "./adminPage";

const ROOT = path.resolve(__dirname, "../app/admin");
const pages = readdirSync(ROOT, { recursive: true, encoding: "utf8" }).filter((f) => /(^|\/)page\.tsx$/.test(f));

describe("trang quản trị", () => {
  // Layout không che được dữ liệu của page (xem lib/adminPage.ts), nên từng trang phải tự kiểm quyền.
  it("tìm thấy các trang để kiểm", () => expect(pages.length).toBeGreaterThan(20));
  it.each(pages)("%s tự kiểm quyền, hoặc chỉ chuyển hướng", (file) => {
    const src = readFileSync(path.join(ROOT, file), "utf8");
    const onlyRedirects = /\bredirect\(/.test(src) && !/<\w/.test(src) && !/prisma/.test(src);
    expect(onlyRedirects || /\b(viewerIsAdmin|isAdmin)\(/.test(src)).toBe(true);
  });
});

describe("viewerIsAdmin", () => {
  beforeEach(() => void m.isAdmin.mockReset());
  it("chưa đăng nhập → false, không hỏi quyền", async () => {
    m.auth.mockResolvedValue(null);
    expect(await viewerIsAdmin()).toBe(false);
    expect(m.isAdmin).not.toHaveBeenCalled();
  });
  it("đăng nhập thì theo quyền thật", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1" } });
    m.isAdmin.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await viewerIsAdmin()).toBe(false);
    expect(await viewerIsAdmin()).toBe(true);
    expect(m.isAdmin).toHaveBeenCalledWith("u1");
  });
});
