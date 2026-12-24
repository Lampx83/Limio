import { describe, expect, it } from "vitest";
import { detectInAppBrowser, safariLink } from "./inAppBrowser";

const IOS = (v: string, tail: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${v} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ${tail}`;
const PAGE = "https://limio.vn/signin?callbackUrl=%2Foral%2FABC";

describe("trình duyệt nhúng", () => {
  it("nhận ra Zalo, bỏ qua Safari thường", () => {
    expect(detectInAppBrowser(IOS("18_5", "Zalo iOS/600"))).toEqual({ appName: "Zalo" });
    expect(detectInAppBrowser(IOS("18_5", "Version/18.5 Safari/604.1"))).toBeNull();
  });

  it("liên kết mở Safari: từ iOS 17, giữ nguyên callbackUrl", () => {
    expect(safariLink(IOS("18_5", "Zalo iOS/600"), PAGE)).toBe(`x-safari-${PAGE}`);
    expect(safariLink(IOS("17_0_1", "Zalo iOS/600"), PAGE)).not.toBeNull();
    expect(safariLink(IOS("16_7", "Zalo iOS/600"), PAGE)).toBeNull();
  });

  it("Android, trang http hoặc không rõ máy thì không có liên kết", () => {
    expect(safariLink("Mozilla/5.0 (Linux; Android 14; wv) Zalo android/1", PAGE)).toBeNull();
    expect(safariLink(IOS("18_5", "Zalo iOS/600"), "http://localhost:3000/signin")).toBeNull();
    expect(safariLink(null, PAGE)).toBeNull();
  });
});
