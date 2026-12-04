// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { buildMatch, handleMatchClick } from "./lessonMatch";

const li = (rows: [string, string][]) => rows.map(([k, text]) => `<li data-key="${k}">${text}</li>`).join("");
const source = (items: [string, string][], choices: [string, string][]) =>
  `<p>Trước</p><div data-match="1"><ol data-match-items="1">${li(items)}</ol><ol type="A" data-match-choices="1">${li(choices)}</ol></div><p>Sau</p>`;
const html = source(
  [["a", "<strong>smart cookie</strong>"], ["b", "<strong>big cheese</strong>"], ["c", "<strong>couch potato</strong>"]],
  [["c", "người nằm ườn"], ["a", "người lanh lợi"], ["b", "sếp lớn"]],
);

function mount(src = html) {
  const root = document.createElement("div");
  root.innerHTML = buildMatch(src);
  root.addEventListener("click", (e) => handleMatchClick(e as unknown as Parameters<typeof handleMatchClick>[0]));
  const items = () => [...root.querySelectorAll<HTMLButtonElement>("button[data-match-item]")];
  const choices = () => [...root.querySelectorAll<HTMLButtonElement>("button[data-match-choice]")];
  const check = () => root.querySelector<HTMLButtonElement>("button[data-match-check]")!;
  const status = () => root.querySelector(".lk-match-status")!.textContent;
  return { root, items, choices, check, status };
}

beforeEach(() => localStorage.clear());

describe("nối từ tương tác", () => {
  it("không có data-match thì HTML không đổi", () => {
    expect(buildMatch("<p>bài thường</p>")).toBe("<p>bài thường</p>");
  });

  it("khoá hai cột không khớp thì giữ nguyên danh sách chữ", () => {
    const bad = source([["a", "x"], ["b", "y"]], [["a", "1"], ["z", "2"]]);
    expect(buildMatch(bad)).toBe(bad);
  });

  it("mỗi dòng thành nút bấm; nút kiểm tra khoá khi chưa nối hết; cụm đầu được chọn sẵn", () => {
    const m = mount();
    expect(m.items()).toHaveLength(3);
    expect(m.choices()).toHaveLength(3);
    expect(m.items()[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(m.check().disabled).toBe(true);
  });

  it("bấm nghĩa thì nối với cụm đang chọn rồi tự chuyển sang cụm chưa nối", () => {
    const m = mount();
    m.choices()[1]!.click();
    expect(m.choices()[1]!.getAttribute("data-picked")).toBe("a");
    expect(m.choices()[1]!.querySelector(".lk-match-tag")!.textContent).toBe("smart cookie");
    expect(m.items()[0]!.querySelector(".lk-match-tag")!.textContent).toBe("B");
    expect(m.items()[1]!.getAttribute("aria-pressed")).toBe("true");
  });

  it("chọn lại một nghĩa đã có chủ thì cụm cũ được thả ra", () => {
    const m = mount();
    m.choices()[0]!.click(); // smart cookie → A
    m.choices()[0]!.click(); // big cheese giành A
    expect(m.choices()[0]!.getAttribute("data-picked")).toBe("b");
    expect(m.items()[0]!.querySelector(".lk-match-tag")!.textContent).toBe("");
    expect(m.items()[1]!.querySelector(".lk-match-tag")!.textContent).toBe("A");
  });

  it("một cụm chỉ giữ một nghĩa", () => {
    const m = mount();
    m.choices()[0]!.click();
    m.items()[0]!.click();
    m.choices()[2]!.click();
    expect(m.choices()[0]!.hasAttribute("data-picked")).toBe(false);
    expect(m.choices()[2]!.getAttribute("data-picked")).toBe("a");
  });

  it("hai cột đối diện: cụm bên trái, nghĩa bên phải, giữa là lớp vẽ đường nối", () => {
    const m = mount();
    const board = m.root.querySelector(".lk-match-board")!;
    expect([...board.children].map((c) => c.getAttribute("data-match-items") ? "items" : c.getAttribute("data-match-choices") ? "choices" : c.getAttribute("class"))).toEqual(["items", "lk-match-lines", "choices"]);
    const svg = board.querySelector("svg.lk-match-lines")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 100 300");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelectorAll("path")).toHaveLength(0);
  });

  const lines = (root: Element) => [...root.querySelectorAll("svg.lk-match-lines path")].map((l) => ["data-key", "d", "data-color", "data-result"].map((a) => l.getAttribute(a)));
  /** Đường cong mềm: rời cụm và vào nghĩa đều theo phương ngang. */
  const curve = (from: number, to: number) => `M0 ${from}C50 ${from} 50 ${to} 100 ${to}`;

  it("mỗi cặp đã chọn là một đường cong từ hàng của cụm sang hàng của nghĩa, cùng màu với cụm", () => {
    const m = mount();
    m.choices()[1]!.click(); // hàng 0 → hàng 1
    m.choices()[0]!.click(); // hàng 1 → hàng 0
    expect(lines(m.root)).toEqual([["a", curve(50, 150), "1", null], ["b", curve(150, 50), "2", null]]);
    expect(m.root.querySelector("svg.lk-match-lines path")!.namespaceURI).toBe("http://www.w3.org/2000/svg");
  });

  it("đường nối đổi theo khi chọn lại, mang kết quả sau kiểm tra, mất khi làm lại", () => {
    const m = mount();
    m.choices()[0]!.click();
    m.choices()[0]!.click(); // cụm thứ hai giành nghĩa A
    expect(lines(m.root)).toEqual([["b", curve(150, 50), "2", null]]);
    m.items()[0]!.click();
    m.choices()[1]!.click(); // đúng
    m.items()[2]!.click();
    m.choices()[2]!.click(); // sai
    m.check().click();
    expect(lines(m.root).map((l) => [l[0], l[3]])).toEqual([["a", "ok"], ["b", "no"], ["c", "no"]]);
    m.root.querySelector<HTMLButtonElement>("button[data-match-reset]")!.click();
    expect(lines(m.root)).toEqual([]);
  });

  it("nối hết rồi kiểm tra: đánh dấu đúng, sai và đếm; không lộ đáp án của cặp sai", () => {
    const m = mount();
    m.choices()[1]!.click(); // smart cookie → người lanh lợi (đúng)
    m.choices()[0]!.click(); // big cheese → người nằm ườn (sai)
    m.choices()[2]!.click(); // couch potato → sếp lớn (sai)
    expect(m.check().disabled).toBe(false);
    m.check().click();
    expect(m.items().map((b) => b.getAttribute("data-result"))).toEqual(["ok", "no", "no"]);
    expect(m.choices().map((b) => b.getAttribute("data-result"))).toEqual(["no", "ok", "no"]);
    expect(m.status()).toContain("1/3");
  });

  it("đổi một cặp thì xoá kết quả cũ; làm lại thì xoá hết", () => {
    const m = mount();
    m.choices()[1]!.click();
    m.choices()[2]!.click();
    m.choices()[0]!.click();
    m.check().click();
    expect(m.status()).toBe("Đúng cả 3!");
    m.items()[0]!.click();
    m.choices()[0]!.click();
    expect(m.root.querySelector("[data-result]")).toBeNull();
    m.root.querySelector<HTMLButtonElement>("button[data-match-reset]")!.click();
    expect(m.root.querySelector("[data-picked]")).toBeNull();
    expect(m.items()[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(m.check().disabled).toBe(true);
  });
});

describe("bài nối được nhớ qua lần tải lại trang", () => {
  const picked = (m: ReturnType<typeof mount>) => m.choices().map((c) => c.getAttribute("data-picked"));
  const paths = (m: ReturnType<typeof mount>) => m.root.querySelectorAll("svg.lk-match-lines path").length;

  it("đang nối dở: dựng lại thì còn nguyên cặp, đường nối, và chọn sẵn cụm chưa nối", () => {
    const before = mount();
    before.choices()[1]!.click();
    const after = mount();
    expect(picked(after)).toEqual([null, "a", null]);
    expect(paths(after)).toBe(1);
    expect(after.items()[0]!.querySelector(".lk-match-tag")!.textContent).toBe("B");
    expect(after.items()[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(after.check().disabled).toBe(true);
  });

  it("đã bấm kiểm tra: dựng lại thì còn kết quả và điểm", () => {
    const before = mount();
    before.choices()[1]!.click();
    before.choices()[0]!.click();
    before.choices()[2]!.click();
    before.check().click();
    const after = mount();
    expect(after.items().map((b) => b.getAttribute("data-result"))).toEqual(["ok", "no", "no"]);
    expect(after.status()).toContain("1/3");
    expect(after.check().disabled).toBe(false);
  });

  it("bấm Làm lại thì không còn gì để nhớ", () => {
    const before = mount();
    before.choices()[1]!.click();
    before.root.querySelector<HTMLButtonElement>("button[data-match-reset]")!.click();
    expect(picked(mount())).toEqual([null, null, null]);
    expect(localStorage.length).toBe(0);
  });

  it("bài nối khác (chữ khác, hay trang khác) không nhận bài làm của nhau", () => {
    mount().choices()[1]!.click();
    const other = source([["a", "x"], ["b", "y"], ["c", "z"]], [["c", "3"], ["a", "1"], ["b", "2"]]);
    expect(picked(mount(other))).toEqual([null, null, null]);
    history.pushState({}, "", "/learn/khoa/lessons/khac");
    expect(picked(mount())).toEqual([null, null, null]);
    history.pushState({}, "", "/");
  });

  it("dữ liệu lưu hỏng hay trỏ tới dòng không còn thì bỏ qua", () => {
    mount().choices()[1]!.click();
    const key = localStorage.key(0)!;
    localStorage.setItem(key, "{hỏng");
    expect(picked(mount())).toEqual([null, null, null]);
    localStorage.setItem(key, JSON.stringify({ p: { a: "zz", zz: "a" }, c: 1 }));
    expect(picked(mount())).toEqual([null, null, null]);
  });
});
