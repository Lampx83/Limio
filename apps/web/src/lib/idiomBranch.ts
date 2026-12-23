import type { MouseEvent } from "react";

/**
 * «Phim chọn nhánh» (A3): dưới phim của mỗi thành ngữ có câu đoán nghĩa. Chọn đáp án KHÔNG tự phát phim (tiếng bật lên bất
 * chợt làm người học giật mình), chỉ hiện nút xem cảnh. Bấm nút: chọn sai thì phim chiếu cảnh NGHĨA ĐEN (cảnh 1
 * của khuôn phim) rồi dừng; chọn đúng thì tô nghĩa đúng (dòng nghĩa bên dưới ẩn vì đã thừa) và chiếu tiếp từ cảnh giải nghĩa. Mốc cảnh đọc từ phụ đề của
 * chính phim, nên không cần tệp phim riêng. Mọi lựa chọn sai đều xem cùng một cảnh nghĩa đen.
 *
 * Bài đoán không chấm điểm, không gửi lên máy chủ. Mục chưa có phim giữ nguyên.
 */

export interface BranchLabels {
  /** Có `{idiom}`. */
  ask: string;
  right: string;
  wrong: string;
  show: string;
  /** Nút chiếu cảnh ứng với đáp án vừa chọn. */
  watch: string;
}
export interface Cue {
  start: number;
  end: number;
}

const seconds = (stamp: string) => stamp.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);

export const parseCues = (vtt: string): Cue[] =>
  Array.from(vtt.matchAll(/((?:\d+:)?\d{2}:\d{2}\.\d{3}) --> ((?:\d+:)?\d{2}:\d{2}\.\d{3})/g), (m) => ({ start: seconds(m[1]!), end: seconds(m[2]!) }));

const ms = (n: number) => Math.round(n * 1000) / 1000;

/** Khuôn phim: câu 1 = cảnh nghĩa đen, câu 2 = tên thành ngữ (lúc đoán), câu 3 trở đi = giải nghĩa và cách dùng. */
export function segmentFor(cues: Cue[], correct: boolean): { from: number; to: number | null } {
  if (cues.length < 3) return { from: 0, to: null };
  return correct ? { from: ms(Math.max(cues[2]!.start - 1, 0)), to: null } : { from: 0, to: ms(cues[0]!.end + 0.5) };
}

interface Section {
  idiom: string;
  /** null = mục chưa có phim (hoặc phim không phụ đề): chỉ góp nghĩa nhiễu. */
  video: Element | null;
  line: Element;
  meaning: string;
}

function sectionsOf(root: DocumentFragment): Section[] {
  const found: Section[] = [];
  for (const head of Array.from(root.querySelectorAll("h3"))) {
    const idiom = (head.textContent ?? "").replace(/^\s*\d+\.\s*/, "").trim();
    let video: Element | null = null;
    for (let el = head.nextElementSibling; el && !/^H[1-3]$/.test(el.tagName); el = el.nextElementSibling) {
      video ??= el.matches("video[data-watch-key]") ? el : el.querySelector("video[data-watch-key]");
      const strong = el.tagName === "P" ? el.querySelector(":scope > strong:first-child") : null;
      if (strong?.textContent?.trim() === idiom) {
        const meaning = (el.textContent ?? "").slice(strong.textContent.length).replace(/^\s*—\s*/, "").replace(/\.\s*$/, "").trim();
        if (meaning) found.push({ idiom, video: video?.querySelector("track[src]") ? video : null, line: el, meaning });
        break;
      }
    }
  }
  return found;
}

export function buildBranch(html: string, labels: BranchLabels): string {
  if (!html.includes("data-watch-key")) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  const sections = sectionsOf(template.content);
  const meanings = Array.from(new Set(sections.map((s) => s.meaning)));
  const filmed = sections.filter((s) => s.video);
  if (meanings.length < 3 || filmed.length === 0) return html;
  const doc = template.content.ownerDocument;
  const el = (tag: string, cls: string, text?: string) => {
    const node = doc.createElement(tag);
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  filmed.forEach((s, n) => {
    const at = meanings.indexOf(s.meaning);
    const options = [meanings[(at + 1) % meanings.length]!, meanings[(at + 2) % meanings.length]!];
    options.splice((n * 2 + 1) % 3, 0, s.meaning);
    const panel = el("div", "lk-branch");
    panel.append(el("p", "lk-branch-ask", labels.ask.replace("{idiom}", s.idiom)));
    for (const option of options) {
      const button = el("button", "lk-branch-choice", option);
      button.setAttribute("type", "button");
      button.setAttribute("data-choice", option === s.meaning ? "right" : "wrong");
      panel.append(button);
    }
    const status = el("p", "lk-branch-status");
    status.setAttribute("role", "status");
    status.setAttribute("data-right", labels.right);
    status.setAttribute("data-wrong", labels.wrong);
    const unveil = el("button", "lk-unveil", labels.show);
    unveil.setAttribute("type", "button");
    const watch = el("button", "lk-branch-watch", labels.watch);
    watch.setAttribute("type", "button");
    watch.setAttribute("hidden", "");
    panel.append(status, watch, unveil);
    s.line.setAttribute("data-veiled", "");
    s.line.before(panel);
  });
  return template.innerHTML;
}

/** Dòng nghĩa của mục đứng ngay sau khung đoán. */
const reveal = (panel: Element) => {
  panel.nextElementSibling?.removeAttribute("data-veiled");
  panel.querySelector("button.lk-unveil")?.remove();
};

function videoBefore(panel: Element): HTMLVideoElement | null {
  for (let el = panel.previousElementSibling; el; el = el.previousElementSibling) {
    const video = el.matches("video") ? el : el.querySelector("video");
    if (video) return video as HTMLVideoElement;
  }
  return null;
}

const stops = new WeakMap<HTMLVideoElement, () => void>();
const turns = new WeakMap<HTMLVideoElement, object>();

async function playSegment(video: HTMLVideoElement, correct: boolean) {
  const turn = {};
  turns.set(video, turn);
  stops.get(video)?.();
  // Phát NGAY trong cú bấm: iOS từ chối phát nếu chờ tải phụ đề xong mới gọi.
  if (!correct) video.currentTime = 0;
  void video.play()?.catch(() => undefined);
  video.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  const src = video.querySelector("track[src]")?.getAttribute("src");
  let cues: Cue[] = [];
  try {
    const res = src ? await fetch(src) : null;
    if (res?.ok) cues = parseCues(await res.text());
  } catch {
    /* không đọc được phụ đề: phim cứ chiếu tiếp */
  }
  if (turns.get(video) !== turn) return;
  const { from, to } = segmentFor(cues, correct);
  if (correct && cues.length >= 3) {
    video.currentTime = from;
    void video.play()?.catch(() => undefined);
  }
  if (to === null) return;
  const watch = () => {
    if (video.currentTime < to) return;
    stop();
    video.pause();
  };
  const stop = () => video.removeEventListener("timeupdate", watch);
  video.addEventListener("timeupdate", watch);
  stops.set(video, stop);
}

export function handleBranchClick(e: MouseEvent<HTMLElement>) {
  const button = (e.target as Element).closest?.(".lk-branch button");
  const panel = button?.closest(".lk-branch");
  if (!button || !panel) return;
  if (button.classList.contains("lk-unveil")) return reveal(panel);
  if (button.classList.contains("lk-branch-watch")) {
    const video = videoBefore(panel);
    if (video) void playSegment(video, button.getAttribute("data-scene") === "right");
    return;
  }
  const correct = button.getAttribute("data-choice") === "right";
  const status = panel.querySelector("[role=status]")!;
  status.textContent = status.getAttribute(correct ? "data-right" : "data-wrong");
  button.setAttribute("data-picked", correct ? "ok" : "no");
  (button as HTMLButtonElement).disabled = true;
  if (correct) {
    panel.querySelectorAll<HTMLButtonElement>("button[data-choice]").forEach((b) => (b.disabled = true));
    reveal(panel);
    panel.nextElementSibling?.setAttribute("data-answered", ""); // nghĩa đã tô xanh ngay trên, không viết lại ở dưới
  }
  const watch = panel.querySelector<HTMLButtonElement>("button.lk-branch-watch");
  if (watch) {
    watch.setAttribute("data-scene", correct ? "right" : "wrong");
    watch.hidden = false;
  }
}
