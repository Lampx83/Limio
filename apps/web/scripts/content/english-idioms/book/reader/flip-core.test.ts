import { describe, expect, it } from "vitest";
import "./flip-core.js";

type Spread = { left: number | null; right: number | null };
const core = (globalThis as unknown as { FlipCore: any }).FlipCore;

describe("toán lật trang của sách lật", () => {
  it("sách nhiều bài: nút Quiz ở thanh đáy mở bộ câu hỏi của bài đang đọc", () => {
    const sets = { "601": { from: 14 }, "602": { from: 38 }, "603": { from: 60 } };
    expect([1, 14, 33, 37, 38, 59, 60, 140].map((page) => core.setFor(sets, page))).toEqual(["601", "601", "601", "601", "602", "602", "603", "603"]);
  });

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

  it("tờ đang lật đủ nhiều dải để mỗi nếp gập nhỏ, máy cảm ứng ít dải hơn", () => {
    for (const w of [380, 520, 700]) {
      const n: number = core.stripCount(w, false);
      const mid: number[] = core.angles(0.5, n, 86);
      const step = Math.max(...mid.slice(1).map((a, i) => Math.abs(a - mid[i])));
      expect(step, `trang rộng ${w}px: ${n} dải`).toBeLessThanOrEqual(3.2);
      expect(core.stripCount(w, true)).toBeLessThanOrEqual(n);
    }
    expect(core.stripCount(100, true)).toBe(16);
    expect(core.stripCount(5000, false)).toBe(44);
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

  it("điện thoại, một trang: vuốt lùi thì tờ giấy ló ra theo ngón tay ngay, không nằm khuất ngoài mép trái", () => {
    // mép ngoài tờ giấy cách gáy bao xa (âm: còn nằm ngoài màn hình)
    const edge = (t: number) => core.angles(t, 24, 86).reduce((sum: number, a: number) => sum + (Math.cos((a * Math.PI) / 180) * 360) / 24, 0);
    expect(edge(core.dragPose(false, 40, 360, true)), "kéo 40px đã thấy tờ giấy").toBeGreaterThan(20);
    expect(edge(core.dragPose(false, 180, 360, true)), "kéo nửa trang thì tờ giấy phủ quá nửa").toBeGreaterThan(180);
    for (let d = 10; d <= 360; d += 10) expect(core.dragPose(false, d, 360, true)).toBeLessThan(core.dragPose(false, d - 10, 360, true));
    // vuốt tới, và sách mở hai trang, giữ như cũ
    expect(core.dragPose(true, 270, 360, true)).toBeCloseTo(0.5);
    expect(core.dragPose(false, 270, 360, false)).toBeCloseTo(0.5);
  });

  it("vuốt bằng ngón tay: đi 1/5 trang hay hất nhẹ là lật, kéo ngược lại thì thôi", () => {
    expect(core.swiped(140, 0, 360)).toBe(1);
    expect(core.swiped(75, 0.1, 360)).toBe(1);
    expect(core.swiped(40, 0.5, 360)).toBe(1);
    expect(core.swiped(40, 0, 360)).toBe(0);
    expect(core.swiped(12, 0.9, 360), "chạm run tay").toBe(0);
    expect(core.swiped(200, -0.6, 360), "đổi ý, hất ngược").toBe(0);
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
    // bàn phím điện thoại gõ nháy cong
    expect(core.sameWord("one’s", "one's")).toBe(true);
  });

  it("làm bài ngay trên trang: ô nào là câu trả lời chấm được", () => {
    expect(core.gradable("l601.q3")).toEqual({ set: "601", kind: "q", i: 2 });
    expect(core.gradable("l605.f6")).toEqual({ set: "605", kind: "f", i: 5 });
    expect(core.gradable("l601.r1")).toBeNull();
    expect(core.gradable("l600.w12")).toBeNull();
  });

  it("chấm chữ gõ trên trang theo bộ câu hỏi của bài", () => {
    const set = {
      idioms: [{ name: "lose one's temper" }, { name: "a piece of cake" }],
      quiz: {
        situations: [{ text: "s1", answer: 0 }, { text: "s2", answer: 1 }],
        judgements: [{ text: "j1", correct: false }],
        fills: [{ stem: "a piece of ____", answer: "cake", accept: ["pie"] }],
      },
    };
    const mark = (kind: string, i: number, typed: string) => core.grade(set, { kind, i }, typed).right;
    expect(mark("q", 1, "A piece of cake.")).toBe(true);
    expect(mark("q", 1, "lose his temper")).toBe(false);
    expect(mark("q", 0, "lose his temper")).toBe(true);
    expect(mark("q", 0, "lose one’s temper")).toBe(true);
    expect(mark("t", 0, "Wrong")).toBe(true);
    expect(mark("t", 0, "false")).toBe(true);
    expect(mark("t", 0, "right")).toBe(false);
    expect(mark("t", 0, "maybe")).toBe(false);
    expect(mark("f", 0, "pie")).toBe(true);
    expect(core.grade(set, { kind: "q", i: 0 }, "x")).toEqual({ right: false, answer: "lose one's temper", prompt: "s1" });
    expect(core.grade(set, { kind: "t", i: 0 }, "x").answer).toBe("wrong");
  });

  it("sổ câu sai: sai thì ghi một lần, làm đúng thì gạch đi", () => {
    expect(core.tally([], "601.q1", false)).toEqual(["601.q1"]);
    expect(core.tally(["601.q1"], "601.q1", false)).toEqual(["601.q1"]);
    expect(core.tally(["601.q1", "602.f2"], "601.q1", true)).toEqual(["602.f2"]);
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

  describe("Song studio: điền từ và karaoke", () => {
    const line = (start: number, text: string) => ({ start, end: start + 3, text, words: text.split(" ").map((w, i) => ({ w, s: start + i * 0.5, e: start + i * 0.5 + 0.4 })) });
    const lines = [line(0, "Pancakes on the floor"), line(5, "so try it one more time,"), line(10, "Practice makes perfect, he says"), line(15, "Biscuit sees a friend"), line(20, "It's love at first sight"), line(25, "Thank you, family, thank you")];

    it("chọn đúng số ô trống, rải đều theo bài, mỗi dòng nhiều nhất một ô, chữ dài và không phải chữ đệm", () => {
      const gaps = core.pickGaps(lines, 4);
      expect(gaps).toHaveLength(4);
      expect(new Set(gaps.map((g: any) => g.line)).size).toBe(4);
      expect(gaps.map((g: any) => g.line)).toEqual([...gaps.map((g: any) => g.line)].sort((a: number, b: number) => a - b));
      for (const g of gaps) expect(core.lyricWord(lines[g.line]!.words[g.word]!.w).length).toBeGreaterThanOrEqual(4);
      expect(core.pickGaps(lines, 4)).toEqual(gaps);             // cùng bài, cùng ô
      const chorus = [...lines.slice(0, 3), line(30, "Practice makes perfect, he says"), line(35, "Practice makes perfect, he says")];
      const words = core.pickGaps(chorus, 5).map((g: any) => core.lyricWord(chorus[g.line]!.words[g.word]!.w));
      expect(new Set(words).size).toBe(words.length);            // điệp khúc lặp không cho ra cùng một chữ nhiều lần
      expect(core.pickGaps(lines.slice(0, 2), 9).length).toBeLessThanOrEqual(2);
    });

    it("ô trống: không phân biệt hoa thường, dấu câu, dấu nháy cong", () => {
      expect(core.gapRight("PERFECT", "perfect,")).toBe(true);
      expect(core.gapRight("its", "It’s")).toBe(false);
      expect(core.gapRight("it’s", "It's")).toBe(true);
      expect(core.gapRight("pancake", "Pancakes")).toBe(false);
    });

    it("nghe chép: so từng chữ, bỏ hoa thường và dấu câu, gõ sai nhẹ được nửa điểm và hiện chữ đúng", () => {
      const goal = "Rosie, practice makes perfect, even with pancakes all over the floor!";
      const full = core.dictate(goal, "rosie practice makes perfect even with pancakes all over the floor");
      expect(full).toMatchObject({ right: 11, typos: 0, total: 11, accuracy: 1, pass: true });
      const slip = core.dictate(goal, "rosie practise makes perfect even with pancakes all over the floor");
      expect(slip.words[1]).toMatchObject({ shown: "practice", state: "typo", typed: "practise" });
      expect(slip.accuracy).toBeCloseTo(10.5 / 11);
      expect(slip.pass).toBe(true);                                  // 95%
      const gap = core.dictate(goal, "rosie practice makes perfect even with pancakes over the floor");
      expect(gap.words.map((w: any) => w.state).join(",")).toBe("ok,ok,ok,ok,ok,ok,ok,miss,ok,ok,ok");   // thiếu «all» không làm lệch phần sau
      expect(gap.pass).toBe(true);                                   // 10/11 = 91%: thiếu một chữ vẫn qua
      expect(core.dictate(goal, "rosie practice makes perfect even with pancakes the floor").pass).toBe(false);   // thiếu hai chữ thì chưa
    });

    it("nghe chép: chữ thừa, gõ lung tung, bỏ trống", () => {
      const goal = "Look at its picture again";
      expect(core.dictate(goal, "look at its picture again please now").extra).toEqual(["please", "now"]);
      expect(core.dictate(goal, "look at its picture again please now").pass).toBe(false);
      expect(core.dictate(goal, "hello there").accuracy).toBe(0);
      expect(core.dictate(goal, "").words.every((w: any) => w.state === "miss")).toBe(true);
      expect(core.dictate("", "anything")).toMatchObject({ total: 0, pass: false });
      expect(core.dictate("It’s fine", "its fine").words[0].state).toBe("miss");   // «its» ≠ «it's»: ngắn dưới 5 ký tự nên không châm chước
      expect(core.dictate("It’s fine", "it's fine").pass).toBe(true);
    });

    it("chấm karaoke theo dòng: nghe đủ ≥ 40% chữ trong khoảng của dòng thì tính là hát đúng", () => {
      const heard = [{ t: 1, text: "pancakes on the floor" }, { t: 11, text: "practice perfect" }, { t: 40, text: "pancakes" }];
      const score = core.singScore(lines, heard);
      expect(score.per[0]).toMatchObject({ matched: 4, total: 4, nailed: true });
      expect(score.per[2]).toMatchObject({ matched: 2, total: 5, nailed: true });
      expect(score.per[1].matched).toBe(0);
      expect(score.nailed).toBe(2);
      expect(core.singScore(lines, []).stars).toBe(0);
      expect(core.singScore(lines, heard).stars).toBeGreaterThanOrEqual(1);
    });

    it("dòng đang hát theo thời gian", () => {
      expect([0, 4, 7, 11, 40].map((t) => core.lineAt(lines, t))).toEqual([0, -1, 1, 2, -1]);
    });
  });

  describe("nối thành ngữ với nghĩa (trang Guess first)", () => {
    const tap = (state: { pairs: Record<number, number>; pick: any }, side: "l" | "r", i: number) => core.matchTap(state.pairs, state.pick, side, i);
    const start = { pairs: {}, pick: null };

    it("bấm một đầu rồi đầu bên kia thì nối hai hàng, hết chọn", () => {
      const a = tap(start, "l", 2);
      expect(a).toEqual({ pairs: {}, pick: { side: "l", i: 2 } });
      expect(tap(a, "r", 5)).toEqual({ pairs: { 2: 5 }, pick: null });
      expect(tap(tap(start, "r", 5), "l", 2)).toEqual({ pairs: { 2: 5 }, pick: null });
    });

    it("nối lại: đầu nào đã có dây thì dây cũ bị thay, không có hai dây chung một đầu", () => {
      const joined = { pairs: { 0: 1, 3: 4 }, pick: null };
      expect(tap(tap(joined, "l", 0), "r", 4).pairs).toEqual({ 0: 4 });
      expect(tap(tap(joined, "r", 1), "l", 3).pairs).toEqual({ 3: 1 });
    });

    it("bấm lại đầu đang chọn: có dây thì gỡ dây, chưa có thì chỉ bỏ chọn; bấm đầu khác cùng bên thì đổi chọn", () => {
      const linked = { pairs: { 1: 2 }, pick: null };
      expect(tap(tap(linked, "l", 1), "l", 1)).toEqual({ pairs: {}, pick: null });
      expect(tap(tap(linked, "r", 2), "r", 2)).toEqual({ pairs: {}, pick: null });
      expect(tap({ pairs: {}, pick: { side: "l", i: 4 } }, "l", 4)).toEqual({ pairs: {}, pick: null });
      expect(tap({ pairs: {}, pick: { side: "l", i: 4 } }, "l", 0)).toEqual({ pairs: {}, pick: { side: "l", i: 0 } });
    });

    it("bấm đầu đã nối khi chưa chọn gì thì chỉ chọn nó, dây cũ giữ đến khi nối chỗ mới", () => {
      expect(tap({ pairs: { 1: 2 }, pick: null }, "l", 1)).toEqual({ pairs: { 1: 2 }, pick: { side: "l", i: 1 } });
    });

    it("không sửa trạng thái cũ", () => {
      const before = { pairs: { 0: 1 }, pick: null };
      tap(before, "l", 0);
      expect(before).toEqual({ pairs: { 0: 1 }, pick: null });
    });
  });
});

describe("nhiều Book trên cùng một web", () => {
  it("mỗi Book nhớ trang đang đọc riêng và tải PDF đúng tên; Book 1 giữ khoá cũ", () => {
    expect(core.bookIds("/read/english-idioms/index.html")).toEqual({ page: "idioms-page", pdf: "English-Idioms-Book-1.pdf" });
    expect(core.bookIds("/read/english-idioms-2/index.html")).toEqual({ page: "idioms-page-english-idioms-2", pdf: "English-Idioms-Book-2.pdf" });
    expect(core.bookIds("/read/english-idioms-36/index.html")).toEqual({ page: "idioms-page-english-idioms-36", pdf: "English-Idioms-Book-36.pdf" });
    expect(core.bookIds("/Users/x/xem.html")).toEqual({ page: "idioms-page", pdf: "English-Idioms-Book-1.pdf" });
  });
});
