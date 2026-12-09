import { describe, expect, it } from "vitest";
import { defaultDurationSec, formatMinutes } from "./qrDuration";

describe("formatMinutes", () => {
  it("số nguyên bỏ phần lẻ, số lẻ dùng dấu phẩy", () => {
    expect(formatMinutes(30)).toBe("0,5");
    expect(formatMinutes(90)).toBe("1,5");
    expect(formatMinutes(180)).toBe("3");
    expect(formatMinutes(15)).toBe("0,25");
    expect(formatMinutes(900)).toBe("15");
  });
});

describe("defaultDurationSec", () => {
  const quiz = { title: "Điểm danh 3", secPerQuestion: 90 };

  it("không có quiz hoặc quiz không đặt giờ: 30 giây mỗi câu", () => {
    expect(defaultDurationSec(3, null)).toEqual({ sec: 90, fromQuiz: false });
    expect(defaultDurationSec(3, { title: "X", secPerQuestion: null })).toEqual({ sec: 90, fromQuiz: false });
  });

  it("một quiz có đặt giờ: nhân giây mỗi câu của quiz với số câu mỗi người làm", () => {
    expect(defaultDurationSec(2, quiz)).toEqual({ sec: 180, fromQuiz: true });
  });

  it("kẹp trong 15 đến 900 giây", () => {
    expect(defaultDurationSec(20, quiz)).toEqual({ sec: 900, fromQuiz: true });
    expect(defaultDurationSec(1, { title: "X", secPerQuestion: 5 })).toEqual({ sec: 15, fromQuiz: true });
    expect(defaultDurationSec(40, null)).toEqual({ sec: 900, fromQuiz: false });
  });
});
