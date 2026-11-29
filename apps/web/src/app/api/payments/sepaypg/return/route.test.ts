import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.fn();
vi.mock("@feedbackme/db", () => ({ prisma: { order: { findFirst } } }));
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
