/**
 * «Start here» của từng Book (thầy 07/12/2026): mỗi Book có bài mở đầu như Book 1, coi người học CHƯA đọc Book trước, và chỉ giới thiệu
 * nhân vật của chính Book đó. Hàm thuần: lấy HTML bài «Start here» của Book 1 làm khuôn rồi sinh bản cho Book N.
 *
 * Chưa có dàn nhân vật riêng cho Book 2 trở đi (phim, chân dung và trang phục từng Book chưa làm) nên mặc định BỎ mục «Meet Rosie's family»,
 * đánh số lại các mục còn lại. Có dàn nhân vật của Book thì truyền `cast` (HTML thay cho phần thân của mục đó).
 */
export const START_TITLE = "Start here · How to learn idioms on your own";
export const START_DESC = "Who this course is for, what an idiom is, how to study a lesson, and the road ahead.";

const CAST_ID = "muc-lam-quen-voi-nha-rosie";
const NEXT_ID = "muc-thanh-ngu-la-gi-va-vi-sao-kho";

function renumber(html: string): string {
  // Mục lục (trong <nav>) rồi các tiêu đề <h2 id="muc-…">: mỗi nơi đánh số lại 1, 2, 3 … theo thứ tự xuất hiện.
  const end = html.indexOf("</nav>");
  const count = (part: string, re: RegExp) => {
    let k = 0;
    return part.replace(re, (_m, a: string, _n: string, b: string) => `${a}${++k}${b}`);
  };
  const nav = count(html.slice(0, end), /(<li\b[^>]*>\s*<span\b[^>]*>)(\d+)()(?=<\/span>)/g);
  const rest = count(html.slice(end), /(<h2 id="muc-[^"]*"[^>]*>\s*<span\b[^>]*>)(\d+)()(?=<\/span>)/g);
  return nav + rest;
}

export function startHereHtml(book1Html: string, n: number, bookTitle: string, opts: { cast?: string } = {}): string {
  let html = book1Html;
  const a = html.indexOf(`<h2 id="${CAST_ID}"`);
  const b = html.indexOf(`<h2 id="${NEXT_ID}"`);
  if (a < 0 || b < a) throw new Error("khuôn Start here không có mục nhân vật như dự kiến");
  html = opts.cast === undefined ? html.slice(0, a) + html.slice(b) : html.slice(0, a) + opts.cast + html.slice(b);
  if (opts.cast === undefined) {
    // bỏ mục «Meet Rosie's family» khỏi mục lục
    html = html.replace(new RegExp(`<li\\b[^>]*>(?:(?!</li>).)*href="#${CAST_ID}"(?:(?!</li>).)*</li>`), "");
  }
  html = renumber(html);
  // Câu mở đầu nói rõ đây là Book nào và người học không cần đã đọc Book trước: chèn ngay sau tiêu đề mục 1, cùng kiểu chữ đoạn văn kế tiếp.
  const h2 = html.match(/<h2 id="muc-khoa-hoc-nay-danh-cho-ai"[\s\S]*?<\/h2>/);
  if (!h2 || h2.index === undefined) throw new Error("khuôn Start here không có mục 1");
  const at = h2.index + h2[0].length;
  const p = html.slice(at).match(/^<p\b[^>]*>/);
  const open = p ? p[0] : "<p>";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const line = `${open}This is <strong>Book ${n}: ${esc(bookTitle)}</strong>. You don’t need to have read the earlier Books: everything you need to start is on this page.</p>`;
  html = html.slice(0, at) + line + html.slice(at);
  // «19 questions» là số câu của Bài 1; Book khác không chắc cùng số
  html = html.replace(/19 questions with answers and explanations straight away/, "Questions with answers and explanations straight away");
  return html;
}
