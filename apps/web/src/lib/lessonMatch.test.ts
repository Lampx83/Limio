// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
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
