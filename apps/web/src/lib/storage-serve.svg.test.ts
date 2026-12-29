import { describe, expect, it } from "vitest";
import { NextResponse } from "next/server";
import { hardenUploadResponse } from "./storage-serve";

describe("hardenUploadResponse", () => {
  it("tệp SVG: mở thẳng không chạy được mã, vẫn là ảnh", () => {
    const res = hardenUploadResponse(new NextResponse("<svg/>", { headers: { "content-type": "image/svg+xml" } }));
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
  });

  it("tệp khác: chỉ thêm nosniff, không đụng trình xem PDF hay video", () => {
    const res = hardenUploadResponse(new NextResponse("x", { headers: { "content-type": "application/pdf" } }));
    expect(res.headers.get("content-security-policy")).toBeNull();
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
