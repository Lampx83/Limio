import { existsSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { list, redirect } = vi.hoisted(() => ({
  list: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@feedbackme/core-lms", () => ({ listEnrollmentsForUser: list, getCourseProgress: vi.fn() }));

import { BUNDLE_PAID_PATH } from "@/lib/paymentReturn";
import MyEnrollmentsPage from "./page";
import MePage from "../page";

const html = async (q: { paid?: string }) => renderToStaticMarkup(await MyEnrollmentsPage({ searchParams: Promise.resolve(q) }));

/** Người vừa mua trọn bộ quay về đây; IPN cấp quyền có thể tới sau vài giây. */
describe("trang Khoá học của tôi sau khi mua trọn bộ", () => {
  beforeEach(() => list.mockReset().mockResolvedValue([]));

  it("đích sau thanh toán là một trang có thật", () => {
    const route = BUNDLE_PAID_PATH.split("?")[0]!;
    expect(existsSync(path.join(process.cwd(), "src/app", route, "page.tsx"))).toBe(true);
  });

  it("vừa trả tiền mà quyền học chưa tới → báo đã nhận thanh toán, không nói chưa ghi danh", async () => {
    const h = await html({ paid: "1" });
    expect(h).toContain("Limio đã nhận thanh toán");
    expect(h).not.toContain("Bạn chưa ghi danh khoá học nào");
  });

  it("vào bình thường → không có thông báo thanh toán", async () => {
    const h = await html({});
    expect(h).not.toContain("đã nhận thanh toán");
    expect(h).toContain("Bạn chưa ghi danh khoá học nào");
  });

  it("/me (liên kết trong thư đã gửi trước đây) → Khoá học của tôi", () => {
    expect(() => MePage()).toThrow("redirect:/me/enrollments");
  });
});
