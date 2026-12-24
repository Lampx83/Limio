import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finishLogin, markLoginStarted, trackEvent } from "./analytics";

const gtag = vi.fn();
const store = new Map<string, string>();

beforeEach(() => {
  vi.useFakeTimers();
  gtag.mockReset();
  store.clear();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("window", { gtag });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("trackEvent", () => {
  it("gửi tên và tham số sang gtag", () => {
    trackEvent("join_course", { course: "english-idioms" });
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "join_course", { course: "english-idioms" });
  });

  it("gtag chưa nạp thì chờ rồi gửi một lần; máy chủ không có GA thì thôi hẳn", () => {
    const w = {} as { gtag?: typeof gtag };
    vi.stubGlobal("window", w);
    trackEvent("in_app_notice");
    vi.advanceTimersByTime(1000);
    w.gtag = gtag;
    vi.advanceTimersByTime(5000);
    expect(gtag).toHaveBeenCalledTimes(1);

    vi.stubGlobal("window", {});
    trackEvent("in_app_notice");
    vi.advanceTimersByTime(60_000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gtag lỗi không làm hỏng thao tác; chạy ở máy chủ không lỗi", () => {
    gtag.mockImplementation(() => {
      throw new Error("bị chặn");
    });
    expect(() => trackEvent("sign_up")).not.toThrow();
    vi.stubGlobal("window", undefined);
    expect(() => trackEvent("sign_up")).not.toThrow();
  });
});

describe("login", () => {
  it("bấm Google rồi quay về đã đăng nhập → đúng một sự kiện login kèm cách đăng nhập", () => {
    markLoginStarted("google", "Zalo");
    finishLogin(false); // còn ở trang đăng nhập
    expect(gtag).toHaveBeenCalledTimes(1);
    finishLogin(true);
    finishLogin(true);
    expect(gtag.mock.calls.slice(1)).toEqual([["event", "login", { method: "google", in_app: "Zalo" }]]);
  });

  it("đã đăng nhập từ trước (không bấm) thì không tính là login", () => {
    finishLogin(true);
    expect(gtag).not.toHaveBeenCalled();
  });
});
