/**
 * Bố cục một mục thành ngữ của bài English Idioms (thầy Lâm 16/12/2026): «với mỗi Idioms thì bên trên là Phim (hoặc phim 4 cảnh, nếu có), nếu chưa có thì dùng
 * ảnh màu nước, nếu có phim rồi thì ảnh màu nước đưa xuống dưới, để sau examples».
 *
 *   tên thành ngữ › IPA › PHIM › âm thanh › nghĩa › Examples › ẢNH MÀU NƯỚC › Practice tip … (các khối của việc khác giữ nguyên)
 *
 * Hàm thuần: chỉ đụng hai thứ của mình, khung phim (`<figure>` chứa `<video data-watch-key>`) và khung ảnh có dấu `data-lk-picture="below"`. Khối khác của mục
 * (Practice tip, «Behind the words», «Read more», nguồn gốc…) do script khác chèn, ở đây không đọc lại và không viết lại. Chạy lại an toàn: ảnh dưới luôn được dựng
 * lại từ `data-picture` của phim, nên tranh đổi thì ảnh dưới đổi theo và không bao giờ nhân đôi. Mục chưa có phim giữ nguyên ảnh ở chỗ cũ.
 */
const VIDEO = /<video [^>]*data-watch-key="[^"]*"[\s\S]*?<\/video>/;
const MARKED = /<figure data-lk-picture="below"[^>]*>[\s\S]*?<\/figure>/g;
const IPA = /<p data-ipa="1"[^>]*>[\s\S]*?<\/p>/;
const EXAMPLES = /<strong>Examples<\/strong><\/p>\s*<ul[\s\S]*?<\/ul>/;
const FIGURE = 'style="margin:1rem 0"';
const IMG_STYLE = "max-width:100%;max-height:60vh;width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);border-radius:.5rem;display:block;margin-inline:auto";

const nameOf = (part: string) => (/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(part)?.[1] ?? "").replace(/<[^>]+>/g, "").replace(/^\s*\d+\.\s*/, "").trim();

function arrange(part: string): { part: string; skipped: boolean } {
  const stop = part.indexOf("<h2");                      // không đụng phần đứng sau mục cuối
  const rest = stop < 0 ? "" : part.slice(stop);
  let body = (stop < 0 ? part : part.slice(0, stop)).replace(MARKED, "");
  const found = VIDEO.exec(body);
  if (!found) return { part, skipped: false };           // chưa có phim: ảnh giữ chỗ cũ
  const picture = /data-picture="([^"]+)"/.exec(found[0])?.[1];
  const poster = /poster="([^"]+)"/.exec(found[0])?.[1];
  // khung chứa phim: lấy cả <figure> bao ngoài nếu có
  let from = found.index, to = found.index + found[0].length;
  const open = /<figure[^>]*>$/.exec(body.slice(0, from));
  if (open && body.startsWith("</figure>", to)) { from -= open[0].length; to += "</figure>".length; }
  const player = open && to > found.index + found[0].length ? body.slice(from, to) : `<figure ${FIGURE}>${found[0]}</figure>`;
  body = body.slice(0, from) + body.slice(to);
  // phim ngay dưới tên thành ngữ, sau dòng IPA nếu có
  const head = body.indexOf("</h3>") + "</h3>".length;
  const ipa = IPA.exec(body.slice(head));
  const at = ipa ? head + ipa.index + ipa[0].length : head;
  body = body.slice(0, at) + player + body.slice(at);
  // ảnh màu nước sau Examples (không nhắc lại nếu tranh chỉ là ảnh bìa của chính phim)
  const examples = EXAMPLES.exec(body);
  if (!examples) return { part: body + rest, skipped: true };
  if (picture && picture !== poster) {
    const end = examples.index + examples[0].length;
    const alt = nameOf(part).replace(/"/g, "&quot;");
    body = `${body.slice(0, end)}<figure data-lk-picture="below" ${FIGURE}><img src="${picture}" alt="${alt}" loading="lazy" style="${IMG_STYLE}"></figure>${body.slice(end)}`;
  }
  return { part: body + rest, skipped: false };
}

/** Đặt lại bố cục của mọi mục thành ngữ trong HTML một bài. `moved`: số mục đã đổi; `skipped`: mục có phim nhưng không có Examples để đặt ảnh sau nó. */
export function pictureBelow(html: string): { html: string; moved: number; skipped: string[] } {
  const parts = html.split(/(?=<h3 id="muc-\d-)/);
  let moved = 0;
  const skipped: string[] = [];
  for (let k = 0; k < parts.length; k++) {
    if (!parts[k]!.startsWith('<h3 id="muc-')) continue;      // phần đầu bài
    const out = arrange(parts[k]!);
    if (out.skipped) skipped.push(nameOf(parts[k]!));
    if (out.part !== parts[k]) { parts[k] = out.part; moved++; }
  }
  return { html: parts.join(""), moved, skipped };
}
