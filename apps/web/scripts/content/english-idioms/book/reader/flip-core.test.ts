import { describe, expect, it } from "vitest";
import "./flip-core.js";

type Spread = { left: number | null; right: number | null };
const core = (globalThis as unknown as { FlipCore: any }).FlipCore;

describe("toán lật trang của sách lật", () => {
  it("hai trang mở: bìa đứng một mình, rồi từng đôi chẵn–lẻ, bìa sau đứng một mình", () => {
    const spreads: Spread[] = core.spreads(24, false);
    expect(spreads).toHaveLength(13);
    expect(spreads[0]).toEqual({ left: null, right: 1 });
    expect(spreads[1]).toEqual({ left: 2, right: 3 });
    expect(spreads[6]).toEqual({ left: 12, right: 13 });
    expect(spreads[12]).toEqual({ left: 24, right: null });
  });

  it("màn hẹp: mỗi lần một trang", () => {
    const spreads: Spread[] = core.spreads(24, true);
    expect(spreads).toHaveLength(24);
    expect(spreads[11]).toEqual({ left: null, right: 12 });
  });

  it("đổi qua lại giữa hai chế độ vẫn đứng đúng trang", () => {
    expect(core.spreadOf(core.spreads(24, false), 13)).toBe(6);
    expect(core.spreadOf(core.spreads(24, true), 13)).toBe(12);
    expect(core.spreadOf(core.spreads(24, false), 99)).toBe(0);
  });

  it("trang giấy nằm phẳng ở hai đầu và cong ở giữa, mép ngoài đi sau gáy", () => {
    expect(core.angles(0, 12, 50).every((a: number) => Math.abs(a) < 1e-9)).toBe(true);
    expect(core.angles(1, 12, 50).every((a: number) => Math.abs(a - 180) < 1e-9)).toBe(true);
    const mid: number[] = core.angles(0.5, 12, 50);
    expect(mid[0]!).toBeGreaterThan(mid[11]!);
    for (let i = 1; i < mid.length; i++) expect(mid[i]!).toBeLessThan(mid[i - 1]!);
    for (const a of [...core.angles(0.05, 12, 50), ...core.angles(0.95, 12, 50)]) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(180);
    }
  });

  it("tờ đang lật nhô về phía người xem: độ sâu 3D chọn sao cho phần cao thêm vừa khoảng trống phía trên", () => {
    // mép ngoài gần mắt nhất khi tờ giấy dựng đứng (z = bề ngang trang): mỗi đầu cao thêm bấy nhiêu
    const rise = (w: number, h: number, p: number) => (h / 2) * (p / (p - w) - 1);
    for (const [w, h, room] of [[682, 841, 61], [976, 1204, 61], [354, 437, 140], [409, 505, 40]] as const) {
      const p: number = core.perspective(w, h, room);
      expect(rise(w, h, p)).toBeLessThanOrEqual(room + 0.5);
      expect(p, "không bao giờ gắt quá: trang giấy không phóng to đột ngột").toBeGreaterThanOrEqual(w * 8);
    }
  });

  it("bìa cứng không cong", () => {
    expect(core.angles(0.5, 1, 0)).toEqual([90]);
  });

  it("kéo bằng tay: tiến độ theo quãng kéo, thả ra thì đi tiếp hay quay về", () => {
    expect(core.dragProgress(0, 400)).toBe(0);
    expect(core.dragProgress(300, 400)).toBeCloseTo(0.5);
    expect(core.dragProgress(5000, 400)).toBe(1);
    expect(core.settle(0.7, 0)).toBe(1);
    expect(core.settle(0.2, 0)).toBe(0);
    expect(core.settle(0.15, 0.9)).toBe(1);
    expect(core.settle(0.8, -0.9)).toBe(0);
  });

  it("ghi nhãn trang đang mở", () => {
    expect(core.label({ left: 12, right: 13 }, 24)).toBe("Pages 12–13 of 24");
    expect(core.label({ left: null, right: 1 }, 24)).toBe("Cover");
    expect(core.label({ left: 24, right: null }, 24)).toBe("Back cover");
    expect(core.label({ left: null, right: 7 }, 24)).toBe("Page 7 of 24");
  });

  it("chấm câu điền từ: không kể hoa thường, dấu cách, dấu chấm", () => {
    expect(core.sameWord(" Cookie. ", "cookie")).toBe(true);
    expect(core.sameWord("cookies", "cookie")).toBe(false);
    expect(core.sameWord("", "eye")).toBe(false);
  });

  it("chụm hai ngón: điểm nằm giữa hai ngón đứng yên khi phóng", () => {
    const view = core.zoomAt({ s: 1, x: 0, y: 0 }, 2, 100, 450, 400, 600);
    expect(view.s).toBe(2);
    expect((100 - view.x) / view.s).toBeCloseTo(100);
    expect((450 - view.y) / view.s).toBeCloseTo(450);
    const more = core.zoomAt(view, 3, 200, 300, 400, 600);
    expect((200 - more.x) / more.s).toBeCloseTo((200 - view.x) / view.s);
  });

  it("phóng to không kéo trang ra khỏi khung; thu nhỏ hết cỡ thì về như cũ; phóng có trần", () => {
    const pulled = core.zoomAt({ s: 2, x: -200, y: -300 }, 2, 0, 0, 400, 600, 9999, -9999);
    expect(pulled).toEqual({ s: 2, x: 0, y: -600 });
    expect(core.zoomAt({ s: 2, x: -200, y: -300 }, 0.6, 10, 10, 400, 600)).toEqual({ s: 1, x: 0, y: 0 });
    expect(core.zoomAt({ s: 1, x: 0, y: 0 }, 40, 200, 300, 400, 600).s).toBe(3.2);
  });

  it("vuốt ngang để sang trang khi đọc chữ lớn; cuộn dọc không bị nhầm là vuốt", () => {
    expect(core.swipe(-120, 20)).toBe(1);
    expect(core.swipe(90, -10)).toBe(-1);
    expect(core.swipe(-30, 0)).toBe(0);
    expect(core.swipe(-90, 140)).toBe(0);
  });

  it("điện thoại bị hiện kiểu máy tính (trang rộng ~980 thu nhỏ lại): phóng nút và chữ về đúng cỡ", () => {
    expect(core.farOut({ w: 980, h: 2100 }, { w: 412, h: 915 }, true)).toBeCloseTo(980 / 412);
    expect(core.farOut({ w: 390, h: 780 }, { w: 390, h: 844 }, true), "điện thoại hiện đúng cỡ").toBe(1);
    expect(core.farOut({ w: 844, h: 340 }, { w: 390, h: 844 }, true), "nằm ngang: iOS báo màn hình theo chiều dọc").toBe(1);
    expect(core.farOut({ w: 1024, h: 1300 }, { w: 1024, h: 1366 }, true), "máy tính bảng").toBe(1);
    expect(core.farOut({ w: 1440, h: 860 }, { w: 800, h: 600 }, false), "máy tính dùng chuột").toBe(1);
    expect(core.farOut({ w: 980, h: 2100 }, { w: 0, h: 0 }, true), "không biết cỡ màn hình").toBe(1);
    expect(core.farOut({ w: 2000, h: 4000 }, { w: 360, h: 800 }, true), "có trần").toBe(2.8);
  });

  it("phim lọt vào khung tranh: phóng sao cho vùng hình phủ kín khung, dải đen trên dưới nằm ngoài", () => {
    const view = [0, 92, 1280, 536];
    const exact = core.cover(view, 1280 / 536);
    expect(exact.width).toBeCloseTo(100);
    expect(exact.left).toBeCloseTo(0);
    expect(exact.height).toBeCloseTo((720 / 536) * 100);
    expect(exact.top).toBeCloseTo((-92 / 536) * 100);
    const narrow = core.cover(view, 2); // khung hẹp hơn: cắt đều hai bên, không hở
    expect(narrow.height).toBeCloseTo((720 / 536) * 100);
    expect(narrow.width).toBeCloseTo((1280 / (536 * 2)) * 100);
    expect(narrow.left).toBeCloseTo((-(1280 - 536 * 2) / 2 / (536 * 2)) * 100);
    const wide = core.cover([60, 112, 1160, 486], 3);
    expect(wide.width).toBeCloseTo((1280 / 1160) * 100);
    expect(wide.left).toBeCloseTo((-60 / 1160) * 100);
  });

  it("phụ đề theo giây đang chiếu", () => {
    const cues = [[2, 6.76, "Grandpa, look!"], [7.51, 9.67, "smart cookie"]];
    expect(core.cueAt(cues, 1)).toBe("");
    expect(core.cueAt(cues, 3)).toBe("Grandpa, look!");
    expect(core.cueAt(cues, 7)).toBe("");
    expect(core.cueAt(cues, 8)).toBe("smart cookie");
    expect(core.cueAt(undefined, 8)).toBe("");
  });
});
