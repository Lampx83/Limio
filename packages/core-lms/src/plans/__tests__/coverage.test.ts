import { describe, expect, it } from "vitest";
import { addVnMonths, coverageEnd } from "../coverage";

const at = (iso: string) => new Date(iso);

describe("addVnMonths", () => {
  it("31/01 00:00 giờ VN + 1 tháng ⇒ 28/02 00:00 giờ VN (không tràn sang tháng 3)", () => {
    expect(addVnMonths(at("2027-01-30T17:00:00Z"), 1).toISOString()).toBe("2027-02-27T17:00:00.000Z");
  });

  it("năm nhuận: 31/01/2028 ⇒ 29/02/2028", () => {
    expect(addVnMonths(at("2028-01-30T17:00:00Z"), 1).toISOString()).toBe("2028-02-28T17:00:00.000Z");
  });

  it("giữ giờ-phút giờ VN; ngày UTC khác ngày VN vẫn cộng theo ngày VN", () => {
    // 15/03 06:30 giờ VN = 14/03 23:30 UTC ⇒ 15/04 06:30 giờ VN.
    expect(addVnMonths(at("2027-03-14T23:30:00Z"), 1).toISOString()).toBe("2027-04-14T23:30:00.000Z");
  });

  it("+12 tháng qua năm đúng", () => {
    expect(addVnMonths(at("2027-02-28T17:00:00Z"), 12).toISOString()).toBe("2028-02-29T17:00:00.000Z");
    expect(addVnMonths(at("2026-11-29T03:00:00Z"), 12).toISOString()).toBe("2027-11-29T03:00:00.000Z");
    // Tháng 12 + 1 sang tháng 1 năm sau.
    expect(addVnMonths(at("2026-12-30T17:00:00Z"), 1).toISOString()).toBe("2027-01-30T17:00:00.000Z");
  });
});

describe("coverageEnd", () => {
  const now = at("2027-01-15T00:00:00Z");
  const jan1 = at("2026-12-31T17:00:00Z");
  const mar1 = at("2027-02-28T17:00:00Z");
  const apr1 = at("2027-03-31T17:00:00Z");

  it("nối hai dòng liền nhau [01/01–01/03) + [01/03–01/04) ⇒ 01/04", () => {
    expect(coverageEnd([{ startsAt: mar1, endsAt: apr1 }, { startsAt: jan1, endsAt: mar1 }], now)).toEqual(apr1);
  });

  it("dòng chồng lên nhau cũng nối", () => {
    const feb20 = at("2027-02-20T00:00:00Z");
    expect(coverageEnd([{ startsAt: jan1, endsAt: mar1 }, { startsAt: feb20, endsAt: apr1 }], now)).toEqual(apr1);
  });

  it("có khe hở ⇒ dừng ở dòng phủ `now`", () => {
    const mar2 = at("2027-03-01T17:00:00Z");
    expect(coverageEnd([{ startsAt: jan1, endsAt: mar1 }, { startsAt: mar2, endsAt: apr1 }], now)).toEqual(mar1);
  });

  it("không dòng nào phủ `now` ⇒ null", () => {
    expect(coverageEnd([], now)).toBeNull();
    expect(coverageEnd([{ startsAt: mar1, endsAt: apr1 }], now)).toBeNull();
    // endsAt là mốc mở: hết đúng lúc `now` thì không phủ.
    expect(coverageEnd([{ startsAt: jan1, endsAt: now }], now)).toBeNull();
  });
});
