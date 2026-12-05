/** Đặt video tiếng Anh vào một bài English Idioms (hàm thuần): 4 Video nhà Rosie thay tranh ở bốn mục, video mở bài thay video cũ. */
export type Film = { key: string; idiom: string; url: string; track: string; poster: string };

const decode = (s: string) => s.replace(/&#39;|&#x27;|&apos;|’/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const plain = (s: string) => decode(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().toLowerCase();
// khung đang hiện ở đầu mục: video đã gắn lượt trước, hoặc tranh
const SHOWN = /<video [^>]*data-watch-key="[^"]*"[\s\S]*?<\/video>|<img src="[^"]+"[^>]*>/;

export function placeVideos(html: string, films: Film[]): string {
  const parts = html.split(/(?=<h3 id="muc-\d-)/);
  if (films.length !== 4 || parts.length < 5) throw new Error("bài phải có đủ bốn mục thành ngữ và bốn video");
  films.forEach((film, k) => {
    const part = parts[k + 1]!;
    const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(part)?.[1] ?? "";
    const name = plain(heading).replace(/^\d+\.\s*/, "");
    if (name !== plain(film.idiom)) throw new Error(`mục ${k + 1}: tiêu đề «${name}» không phải «${film.idiom}»`);
    const next = part.indexOf("<h2");                       // không lấy nhầm tranh của phần đứng sau mục cuối
    const found = SHOWN.exec(next < 0 ? part : part.slice(0, next));
    const picture = found && (/data-picture="([^"]+)"/.exec(found[0]) ?? /<img src="([^"]+)"/.exec(found[0]))?.[1];
    if (!found || !picture) throw new Error(`mục ${k + 1}: không còn tranh để thay`);
    // data-watch-key: phải xem đủ cả bốn mới hoàn thành bài; data-picture giữ tranh vẽ cho bài tập (như Bài 1)
    const player =
      `<video controls playsinline preload="none" poster="${film.poster}" data-watch-key="${film.key}" data-picture="${picture}" src="${film.url}" ` +
      `style="width:100%;max-width:52rem;aspect-ratio:16/9;background:#000;border-radius:.6rem;display:block;margin-inline:auto">` +
      `<track kind="captions" src="${film.track}" srclang="en" label="English"></video>`;
    parts[k + 1] = part.slice(0, found.index) + player + part.slice(found.index + found[0].length);
  });
  return parts.join("");
}

export function introVideo(x: { url: string; track: string; poster: string; seconds: number }) {
  return { url: x.url, title: "Intro video: four idioms", posterUrl: x.poster, transcriptUrl: x.track, captionLang: "en", durationSec: Math.round(x.seconds) };
}
