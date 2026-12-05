import type { MouseEvent } from "react";
import { safeStorage } from "./narration/learner";

/**
 * "Nối từ" ngay trong bài văn bản (đoán trước khi học, không chấm điểm): bấm một cụm, bấm nghĩa của nó, nối hết thì
 * bấm Kiểm tra. Đánh dấu trong HTML:
 *
 *   <div data-match="1">
 *     <ol data-match-items="1"><li data-key="a">smart cookie</li>…</ol>
 *     <ol type="A" data-match-choices="1"><li data-key="c">người nằm ườn</li>…</ol>
 *   </div>
 *
 * Ở trang học: cụm xếp một cột bên trái, nghĩa một cột bên phải, mỗi cặp đã chọn là một đường nối ở khoảng giữa.
 * Hàng của hai cột cao bằng nhau nên đầu đường tính theo số thứ tự hàng (hệ toạ độ 100 mỗi hàng), không phải đo
 * trên màn hình: đổi cỡ cửa sổ hay cỡ chữ vẫn khớp.
 *
 * Cặp đúng là hai dòng cùng `data-key`. HTML đã lưu vẫn là hai danh sách chữ, nên in ra, xuất, trình soạn và người
 * không chạy được script đều đọc được. Nút bấm chỉ dựng ở đây, trên HTML đã làm sạch, ở trình duyệt.
 *
 * Bài đang nối và kết quả đã kiểm tra được nhớ trong localStorage (theo trang và theo chữ của bài nối) nên tải lại
 * trang không mất. Đây là bài đoán không chấm điểm: không gửi lên máy chủ, không theo sang thiết bị khác.
 */

/** Chữ theo ngôn ngữ giao diện; `score` có `{n}` và `{total}`, `all` có `{total}`. */
export interface MatchLabels {
  hint: string;
  check: string;
  reset: string;
  score: string;
  all: string;
}
export const VI_MATCH_LABELS: MatchLabels = {
  hint: "Bấm một cụm, rồi bấm nghĩa của nó.",
  check: "Kiểm tra",
  reset: "Làm lại",
  score: "Đúng {n}/{total}. Bấm cặp sai để nối lại.",
  all: "Đúng cả {total}!",
};

const SVG = "http://www.w3.org/2000/svg";
const ROW = 100;
const rowMiddle = (index: number) => String((index + 0.5) * ROW);

const fill = (tpl: string, values: Record<string, number>) => tpl.replace(/\{(\w+)\}/g, (m, k: string) => String(values[k] ?? m));
const rows = (box: Element, list: "items" | "choices") => Array.from(box.querySelectorAll(`:scope > [data-match-${list}] > li`));

/** Khoá lưu: trang đang mở + chữ của cả hai cột. Sửa chữ bài nối thì bài làm cũ không còn áp vào. */
function memoryKey(box: Element): string {
  const text = Array.from(box.querySelectorAll("button[data-match-item],button[data-match-choice]"))
    .map((b) => `${b.getAttribute("data-key")}=${b.querySelector(".lk-match-text")!.textContent}`)
    .join("|");
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `limio.match.v1:${typeof location === "undefined" ? "" : location.pathname}:${hash.toString(36)}`;
}

function remember(box: Element) {
  const picks = Object.fromEntries(Array.from(box.querySelectorAll("button[data-picked]"), (c) => [c.getAttribute("data-picked")!, c.getAttribute("data-key")!]));
  try {
    if (Object.keys(picks).length === 0) safeStorage()?.removeItem(memoryKey(box));
    else safeStorage()?.setItem(memoryKey(box), JSON.stringify({ p: picks, c: box.querySelector("[data-result]") ? 1 : 0 }));
  } catch {
    /* bộ nhớ trình duyệt đầy hay bị chặn: bài vẫn làm được, chỉ không nhớ */
  }
}

function recall(box: Element) {
  let saved: { p?: Record<string, unknown>; c?: unknown } | null = null;
  try {
    saved = JSON.parse(safeStorage()?.getItem(memoryKey(box)) ?? "null");
  } catch {
    return;
  }
  const items = Array.from(box.querySelectorAll("button[data-match-item]"));
  const choices = Array.from(box.querySelectorAll("button[data-match-choice]"));
  let restored = 0;
  for (const [item, choice] of Object.entries(saved?.p ?? {})) {
    const target = choices.find((c) => c.getAttribute("data-key") === choice && !c.hasAttribute("data-picked"));
    if (!target || !items.some((b) => b.getAttribute("data-key") === item)) continue;
    target.setAttribute("data-picked", item);
    restored++;
  }
  if (restored === 0) return;
  activate(box, items.find((b) => !choiceOf(box, b.getAttribute("data-key")!)));
  if (saved?.c && restored === items.length) grade(box);
  paint(box);
}

const choiceOf = (box: Element, key: string) => box.querySelector(`button[data-match-choice][data-picked="${key.replace(/["\\]/g, "")}"]`);
const activate = (box: Element, item: Element | undefined) => box.querySelectorAll("button[data-match-item]").forEach((b) => b.setAttribute("aria-pressed", String(b === item)));
const say = (box: Element, text: string) => {
  const status = box.querySelector(".lk-match-status")!;
  if (status.textContent !== text) status.textContent = text;
};

/** Chấm tại chỗ: đánh dấu cặp đúng, sai và đếm; không lộ đáp án của cặp sai. */
function grade(box: Element) {
  const items = Array.from(box.querySelectorAll("button[data-match-item]"));
  let right = 0;
  items.forEach((b) => {
    const key = b.getAttribute("data-key")!, picked = choiceOf(box, key);
    if (!picked) return;
    const result = picked.getAttribute("data-key") === key ? "ok" : "no";
    if (result === "ok") right++;
    b.setAttribute("data-result", result);
    picked.setAttribute("data-result", result);
  });
  activate(box, undefined);
  say(box, right === items.length
    ? fill(box.getAttribute("data-all") ?? VI_MATCH_LABELS.all, { total: items.length })
    : fill(box.getAttribute("data-score") ?? VI_MATCH_LABELS.score, { n: right, total: items.length }));
}

/** Vẽ lại phần phụ thuộc các cặp đã chọn: nhãn, màu, đường nối, nút kiểm tra. */
function paint(box: Element) {
  const items = Array.from(box.querySelectorAll("button[data-match-item]"));
  const choices = Array.from(box.querySelectorAll("button[data-match-choice]"));
  // Nhãn nối hai chiều (chỉ trình đọc màn hình thấy): nghĩa mang tên cụm, cụm mang chữ cái của nghĩa; cùng một màu.
  items.forEach((b) => {
    const picked = choiceOf(box, b.getAttribute("data-key")!);
    b.querySelector(".lk-match-tag")!.textContent = picked?.getAttribute("data-mark") ?? "";
    b.toggleAttribute("data-done", !!picked);
  });
  choices.forEach((c) => {
    const owner = items.find((b) => b.getAttribute("data-key") === c.getAttribute("data-picked"));
    c.querySelector(".lk-match-tag")!.textContent = owner?.querySelector(".lk-match-text")!.textContent ?? "";
    if (owner) c.setAttribute("data-color", owner.getAttribute("data-color")!);
    else c.removeAttribute("data-color");
  });
  box.querySelector("svg.lk-match-lines")?.replaceChildren(
    ...items.flatMap((b, i) => {
      const picked = choiceOf(box, b.getAttribute("data-key")!);
      if (!picked) return [];
      const path = box.ownerDocument.createElementNS(SVG, "path");
      const result = b.getAttribute("data-result");
      // Đường cong chữ S: rời cụm và vào nghĩa đều theo phương ngang.
      const from = rowMiddle(i), to = rowMiddle(choices.indexOf(picked)), half = ROW / 2;
      const attrs = { d: `M0 ${from}C${half} ${from} ${half} ${to} ${ROW} ${to}`, "data-key": b.getAttribute("data-key")!, "data-color": b.getAttribute("data-color")!, ...(result ? { "data-result": result } : {}) };
      Object.entries(attrs).forEach(([name, value]) => path.setAttribute(name, value));
      return [path];
    }),
  );
  box.querySelector("button[data-match-check]")!.toggleAttribute("disabled", items.some((b) => !choiceOf(box, b.getAttribute("data-key")!)));
}

export function buildMatch(html: string, labels: MatchLabels = VI_MATCH_LABELS): string {
  if (!html.includes("data-match")) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  let built = 0;
  doc.body.querySelectorAll("div[data-match]").forEach((box) => {
    const items = rows(box, "items"), choices = rows(box, "choices");
    const keys = (list: Element[]) => list.map((li) => li.getAttribute("data-key") ?? "").sort();
    const a = keys(items), b = keys(choices);
    if (items.length < 2 || new Set(a).size !== a.length || a.includes("") || a.join("\n") !== b.join("\n")) return;
    const button = (li: Element, kind: "item" | "choice", mark: string, index: number) => {
      const el = doc.createElement("button");
      el.setAttribute("type", "button");
      el.setAttribute(`data-match-${kind}`, "1");
      el.setAttribute("data-key", li.getAttribute("data-key")!);
      el.setAttribute("data-mark", mark);
      if (kind === "item") {
        el.setAttribute("data-color", String((index % 4) + 1));
        el.setAttribute("aria-pressed", index === 0 ? "true" : "false");
      }
      el.innerHTML = `<b class="lk-match-mark">${mark}</b><span class="lk-match-text">${li.innerHTML}</span><span class="lk-match-tag"></span>`;
      li.innerHTML = "";
      li.appendChild(el);
    };
    items.forEach((li, i) => button(li, "item", String(i + 1), i));
    choices.forEach((li, i) => button(li, "choice", String.fromCharCode(65 + i), i));
    const [left, right] = (["items", "choices"] as const).map((list) => box.querySelector(`:scope > [data-match-${list}]`)!);
    const board = doc.createElement("div");
    board.className = "lk-match-board";
    const lines = doc.createElementNS(SVG, "svg");
    lines.setAttribute("class", "lk-match-lines");
    lines.setAttribute("viewBox", `0 0 ${ROW} ${items.length * ROW}`);
    lines.setAttribute("preserveAspectRatio", "none");
    lines.setAttribute("aria-hidden", "true");
    left!.before(board);
    board.append(left!, lines, right!);
    const ctl = doc.createElement("div");
    ctl.className = "lk-match-ctl";
    ctl.innerHTML = `<button type="button" data-match-check="1" disabled></button><button type="button" data-match-reset="1"></button><span class="lk-match-status" aria-live="polite"></span>`;
    ctl.querySelector("[data-match-check]")!.textContent = labels.check;
    ctl.querySelector("[data-match-reset]")!.textContent = labels.reset;
    ctl.querySelector(".lk-match-status")!.textContent = labels.hint;
    box.appendChild(ctl);
    box.classList.add("lk-match");
    // Chữ cho lúc bấm (nút dựng bằng innerHTML, không giữ được hàm nhãn) theo đúng ngôn ngữ lúc dựng.
    box.setAttribute("data-hint", labels.hint);
    box.setAttribute("data-score", labels.score);
    box.setAttribute("data-all", labels.all);
    recall(box);
    built++;
  });
  return built ? doc.body.innerHTML : html;
}

/** Uỷ quyền một chỗ ở khung bài, như "Bước tiếp" của lời giải từng bước. */
export function handleMatchClick(e: MouseEvent<HTMLElement>) {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-match-item],button[data-match-choice],button[data-match-check],button[data-match-reset]");
  const box = target?.closest<HTMLElement>(".lk-match");
  if (!target || !box) return;
  const items = Array.from(box.querySelectorAll<HTMLButtonElement>("button[data-match-item]"));
  const hint = box.getAttribute("data-hint") ?? VI_MATCH_LABELS.hint;
  const clearResults = () => box.querySelectorAll("[data-result]").forEach((b) => b.removeAttribute("data-result"));

  if (target.hasAttribute("data-match-item")) {
    activate(box, target);
  } else if (target.hasAttribute("data-match-choice")) {
    const item = items.find((b) => b.getAttribute("aria-pressed") === "true");
    if (!item) { say(box, hint); return; }
    const key = item.getAttribute("data-key")!;
    choiceOf(box, key)?.removeAttribute("data-picked");
    target.setAttribute("data-picked", key);
    clearResults();
    activate(box, items.find((b) => !choiceOf(box, b.getAttribute("data-key")!)));
    say(box, hint);
  } else if (target.hasAttribute("data-match-reset")) {
    box.querySelectorAll("[data-picked]").forEach((c) => c.removeAttribute("data-picked"));
    clearResults();
    activate(box, items[0]);
    say(box, hint);
  } else {
    grade(box);
  }
  paint(box);
  remember(box);
}
