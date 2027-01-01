import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst, tokenFindFirst } = vi.hoisted(() => ({ findFirst: vi.fn(), tokenFindFirst: vi.fn() }));
vi.mock("@feedbackme/db", () => ({ prisma: { order: { findFirst }, aiTokenOrder: { findFirst: tokenFindFirst } } }));
vi.mock("@/lib/seo", () => ({ absoluteUrl: (p: string) => `https://limio.vn${p}` }));

const OID = "11111111-2222-4333-8444-555555555555";
const get = (status: string) => new Request(`http://x/api/payments/sepaypg/return?order=${OID}&status=${status}`);

describe("GET /api/payments/sepaypg/return — đơn gói", () => {
  beforeEach(() => findFirst.mockReset().mockResolvedValue({ planPriceId: "pp1", course: null, bundle: null }));

  it("thành công → /me/goi?paid=1", async () => {
    const { GET } = await import("./route");
    const res = await GET(get("success"));
    expect(res.headers.get("location")).toBe("https://limio.vn/me/goi?paid=1");
  });

  it.each([["error"], ["cancel"]])("%s → /me/goi?cancelled=1", async (s) => {
    const { GET } = await import("./route");
    const res = await GET(get(s));
    expect(res.headers.get("location")).toBe("https://limio.vn/me/goi?cancelled=1");
  });
});

describe("GET /api/payments/sepaypg/return — đơn trọn bộ", () => {
  beforeEach(() => findFirst.mockReset().mockResolvedValue({ planPriceId: null, course: null, bundle: { slug: "hsk-4 trọn bộ" } }));

  it("thành công → trang Khoá học của tôi, là trang có thật", async () => {
    const { GET } = await import("./route");
    const res = await GET(get("success"));
    expect(res.headers.get("location")).toBe("https://limio.vn/me/enrollments?paid=1");
  });

  it.each([["error"], ["cancel"]])("%s → quay lại trang trọn bộ, không báo đã trả tiền", async (s) => {
    const { GET } = await import("./route");
    const res = await GET(get(s));
    expect(res.headers.get("location")).toBe(`https://limio.vn/combo/${encodeURIComponent("hsk-4 trọn bộ")}?cancelled=1`);
  });
});

describe("GET /api/payments/sepaypg/return — đơn token AI", () => {
  const tokenGet = (id: string, status: string) =>
    new Request(`http://x/api/payments/sepaypg/return?tokenOrder=${id}&status=${status}`);
  beforeEach(() => {
    findFirst.mockReset();
    tokenFindFirst.mockReset().mockResolvedValue({ id: OID });
  });

  it("thành công → /me/ai-tokens?paid=1, chỉ tra đơn sepay_pg", async () => {
    const { GET } = await import("./route");
    const res = await GET(tokenGet(OID, "success"));
    expect(res.headers.get("location")).toBe("https://limio.vn/me/ai-tokens?paid=1");
    expect(tokenFindFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: OID, provider: "sepay_pg" } }));
    expect(findFirst).not.toHaveBeenCalled();
  });

  it.each([["error"], ["cancel"]])("%s → /me/ai-tokens?cancelled=1", async (s) => {
    const { GET } = await import("./route");
    const res = await GET(tokenGet(OID, s));
    expect(res.headers.get("location")).toBe("https://limio.vn/me/ai-tokens?cancelled=1");
  });

  it("mã không phải UUID → trang chủ, không tra DB", async () => {
    const { GET } = await import("./route");
    const res = await GET(tokenGet("abc'; drop", "success"));
    expect(res.headers.get("location")).toBe("https://limio.vn/");
    expect(tokenFindFirst).not.toHaveBeenCalled();
  });

  it("đơn không có → trang chủ", async () => {
    tokenFindFirst.mockResolvedValue(null);
    const { GET } = await import("./route");
    const res = await GET(tokenGet(OID, "success"));
    expect(res.headers.get("location")).toBe("https://limio.vn/");
  });
});
