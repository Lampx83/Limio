import { describe, expect, it } from "vitest";
import { qrEntryUrl } from "./qrAttendance";
import { parseScanTarget } from "./scanTarget";

describe("parseScanTarget", () => {
  it("nhận link thi viết, kể cả khi sau tiền tố đường dẫn production", () => {
    expect(parseScanTarget("https://limio.vn/exam/ab12cd")).toEqual({
      kind: "exam",
      code: "AB12CD",
      path: "/exam/AB12CD",
    });
    expect(parseScanTarget("https://x.vn/app/exam/ABCD2345?src=qr")?.path).toBe("/exam/ABCD2345");
  });

  it("nhận link vấn đáp", () => {
    expect(parseScanTarget("https://limio.vn/oral/a3k7m2")).toEqual({
      kind: "oral",
      code: "A3K7M2",
      path: "/oral/A3K7M2",
    });
  });

  it("mã trần coi như mã thi (hành vi cũ)", () => {
    expect(parseScanTarget(" abc123 ")?.kind).toBe("exam");
  });

  it("từ chối QR không liên quan", () => {
    expect(parseScanTarget("https://example.com/hello")).toBeNull();
    expect(parseScanTarget("https://limio.vn/oral/ABC")).toBeNull();
    expect(parseScanTarget("")).toBeNull();
  });
});

describe("parseScanTarget — mã điểm danh", () => {
  it("nhận link điểm danh và yêu cầu tải thẳng, kể cả sau tiền tố production", () => {
    expect(parseScanTarget(qrEntryUrl("https://x.vn", "/limio", "s-1", 42, "abc_-1"))).toEqual({
      kind: "attendance",
      code: "s-1",
      path: "/api/qr-attendance/enter?s=s-1&t=42&k=abc_-1",
      hard: true,
    });
  });

  it("link thi và vấn đáp không cần tải thẳng", () => {
    expect(parseScanTarget("https://limio.vn/exam/ab12cd")?.hard).toBeUndefined();
  });
});
