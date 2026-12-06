import type { MouseEvent } from "react";

/**
 * «Tranh động và đọc theo» cho mục thành ngữ trong bài văn bản tiếng Anh. Nhận ra mục theo đúng khuôn bài đã lưu
 * (`<p><strong>Examples</strong></p><ul>…`), nên bài soạn lại hay đăng lại không cần thêm đánh dấu:
 *
 *   - hình đứng giữa tiêu đề mục và phần Examples được đánh dấu `data-lively` → trôi và phóng rất chậm (CSS);
 *   - mỗi câu ví dụ có một nút nghe: trình duyệt đọc câu đó và từng từ sáng lên theo giọng đọc.
 *
 * Giọng đọc là của trình duyệt (Web Speech), không gửi gì lên máy chủ. Bài không có mục Examples giữ nguyên.
 */

export interface LivelyLabels {
  listen: string;
}
export interface WordRange {
  start: number;
  end: number;
}

const LANG = "en-US";
const RATE = 0.9;
/** Tiếng bắt đầu mà chừng này vẫn chưa báo từ nào thì tô theo mốc ước lượng (nhiều giọng không báo vị trí). */
const BOUNDARY_WAIT = 600;

export const splitWords = (text: string): WordRange[] => Array.from(text.matchAll(/\S+/g), (m) => ({ start: m.index, end: m.index + m[0].length }));

/** Từ chứa vị trí ký tự; trúng khoảng trắng thì lấy từ đứng trước. */
export function wordIndexAt(words: WordRange[], charIndex: number): number {
  let found = 0;
  for (let i = 0; i < words.length && words[i]!.start <= charIndex; i++) found = i;
  return found;
}

/** Mốc bắt đầu (ms) của từng từ khi chỉ biết độ dài chữ. */
export function wordStartTimes(words: WordRange[], rate: number): number[] {
  let at = 0;
  return words.map((w) => {
    const start = at;
    at += (150 + 60 * (w.end - w.start)) / rate;
    return start;
  });
}

const canSpeak = () => typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";

/** Bọc từng từ của câu vào span (giữ nguyên thẻ in đậm, nghiêng bên trong), thêm nút nghe sau câu. */
function dressSentence(li: Element, labels: LivelyLabels) {
  const doc = li.ownerDocument;
  const words = splitWords(li.textContent ?? "");
  const line = doc.createElement("span");
  line.className = "lk-line";
  line.append(...Array.from(li.childNodes));

  const walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  let offset = 0;
  for (const node of nodes) {
    const text = node.data;
    const parts: Node[] = [];
    let done = 0;
    words.forEach((w, i) => {
      const from = Math.max(w.start - offset, 0);
      const to = Math.min(w.end - offset, text.length);
      if (from >= to) return;
      if (from > done) parts.push(doc.createTextNode(text.slice(done, from)));
      const span = doc.createElement("span");
      span.className = "lk-w";
      span.setAttribute("data-w", String(i));
      span.textContent = text.slice(from, to);
      parts.push(span);
      done = to;
    });
    if (done < text.length) parts.push(doc.createTextNode(text.slice(done)));
    offset += text.length;
    node.replaceWith(...parts);
  }

  const button = doc.createElement("button");
  button.type = "button";
  button.className = "lk-say";
  button.title = labels.listen;
  button.setAttribute("aria-label", labels.listen);
  button.setAttribute("aria-pressed", "false");
  button.textContent = "🔊";
  li.append(line, button);
}

export function buildLively(html: string, labels: LivelyLabels): string {
  if (!html.includes("Examples")) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  const heads = Array.from(template.content.querySelectorAll("p")).filter(
    (p) => p.textContent?.trim() === "Examples" && p.nextElementSibling?.tagName === "UL",
  );
  if (heads.length === 0) return html;
  for (const head of heads) {
    // Lùi từ «Examples» về tiêu đề mục: mọi hình gặp trên đường là hình của thành ngữ này.
    for (let el = head.previousElementSibling; el && !/^H[1-6]$/.test(el.tagName); el = el.previousElementSibling) {
      if (el.tagName === "FIGURE" && el.querySelector("img")) el.setAttribute("data-lively", "1");
    }
    if (canSpeak()) head.nextElementSibling!.querySelectorAll(":scope > li").forEach((li) => dressSentence(li, labels));
  }
  return template.innerHTML;
}

interface Reading {
  button: Element;
  utterance: SpeechSynthesisUtterance;
  timers: ReturnType<typeof setTimeout>[];
}
let reading: Reading | null = null;

function light(button: Element, index: number | null) {
  const line = button.parentElement;
  line?.querySelectorAll(".lk-w[data-on]").forEach((w) => w.removeAttribute("data-on"));
  if (index !== null) line?.querySelectorAll(`.lk-w[data-w="${index}"]`).forEach((w) => w.setAttribute("data-on", ""));
}

const clearTimers = (r: Reading) => r.timers.splice(0).forEach(clearTimeout);

function finish() {
  if (!reading) return;
  clearTimers(reading);
  light(reading.button, null);
  reading.button.setAttribute("aria-pressed", "false");
  reading = null;
}

function read(button: Element) {
  const text = button.parentElement?.querySelector(".lk-line")?.textContent ?? "";
  const words = splitWords(text);
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG;
  utterance.rate = RATE;
  const mine: Reading = { button, utterance, timers: [] };
  reading = mine;
  button.setAttribute("aria-pressed", "true");

  utterance.onboundary = (e) => {
    if (reading !== mine || (e.name && e.name !== "word")) return;
    clearTimers(mine);
    light(button, wordIndexAt(words, e.charIndex));
  };
  utterance.onend = utterance.onerror = () => {
    if (reading === mine) finish();
  };

  // Đếm từ lúc tiếng thật sự bắt đầu: có máy mất vài giây mới phát.
  utterance.onstart = () => {
    if (reading !== mine) return;
    const starts = wordStartTimes(words, RATE);
    mine.timers.push(
      setTimeout(() => {
        const passed = starts.filter((s) => s <= BOUNDARY_WAIT).length - 1;
        light(button, passed);
        starts.slice(passed + 1).forEach((s, i) => mine.timers.push(setTimeout(() => light(button, passed + 1 + i), s - BOUNDARY_WAIT)));
      }, BOUNDARY_WAIT),
    );
  };
  speechSynthesis.speak(utterance);
}

export function handleLivelyClick(e: MouseEvent<HTMLElement>) {
  const button = (e.target as Element).closest?.("button.lk-say");
  if (!button || !canSpeak()) return;
  const again = reading?.button === button;
  finish();
  speechSynthesis.cancel();
  if (!again) read(button);
}
