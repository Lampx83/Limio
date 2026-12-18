// Chạy: npx vitest run scripts/content/english-idioms/video/place.test.ts
import { test } from "vitest";
import assert from "node:assert/strict";
import { bookFiles, introVideo, lessonNumber, pictureIntoPlayer, placeSome, placeVideos, sectionHasAudio, type Film } from "./place";

const section = (n: number, idiom: string, inside: string) => `<h3 id="muc-${n}-x" style="a">${n}. ${idiom}</h3>${inside}<p style="b"><audio src="/a${n}"></audio></p>`;
const figure = (n: number) => `<figure style="margin:1rem 0"><img src="/img/${n}.webp" alt="Illustration: ${n}" loading="lazy" style="c"></figure>`;
const names = ["fifth wheel", "one over the eight", "5 o&#39;clock shadow", "at sixes and sevens"];
const lesson = `<p>head</p>${names.map((name, k) => section(k + 1, name, figure(k + 1))).join("")}<h2 id="muc-on-nhanh">Review</h2><img src="/img/other.webp">`;
const films: Film[] = ["fifth wheel", "one over the eight", "5 o'clock shadow", "at sixes and sevens"].map((idiom, k) => ({
  key: `bai002${"abcd"[k]}`, idiom, url: `/v/${k}`, track: `/t/${k}`, poster: `/p/${k}`,
}));

test("mỗi mục đổi tranh thành video của đúng thành ngữ, giữ đường dẫn tranh cho bài tập", () => {
  const out = placeVideos(lesson, films);
  assert.equal(out.match(/<video /g)?.length, 4);
  assert.match(out, /<figure style="margin:1rem 0"><video [^>]*data-watch-key="bai002c" data-picture="\/img\/3\.webp" src="\/v\/2"/);
  assert.match(out, /<track kind="captions" src="\/t\/2" srclang="en" label="English"><\/video><\/figure>/);
  assert.ok(out.endsWith('<img src="/img/other.webp">'), "tranh ngoài bốn mục để nguyên");
  assert.equal(out.match(/<audio /g)?.length, 4);
});

test("đổi sang bản ráp mới: thay video cũ, tranh vẽ vẫn còn dấu", () => {
  const first = placeVideos(lesson, films);
  const again = placeVideos(first, films.map((f) => ({ ...f, url: f.url + "-2" })));
  assert.equal(again.match(/<video /g)?.length, 4);
  assert.match(again, /data-picture="\/img\/1\.webp" src="\/v\/0-2"/);
});

test("tên mục không khớp thành ngữ của phim thì dừng, không gắn nhầm", () => {
  assert.throws(() => placeVideos(lesson, [films[1]!, films[0]!, films[2]!, films[3]!]), /mục 1/);
});

test("mục mất tranh thì dừng chứ không lấy tranh ở phần sau", () => {
  const broken = lesson.replace(figure(4), "");
  assert.throws(() => placeVideos(broken, films), /mục 4/);
});

test("video mở bài thay trọn khối cũ, không mang theo phụ đề tiếng Việt", () => {
  assert.deepEqual(introVideo({ url: "/v", track: "/t", poster: "/p", seconds: 41.6 }), {
    url: "/v", title: "Intro video: four idioms", posterUrl: "/p", transcriptUrl: "/t", captionLang: "en", durationSec: 42,
  });
});

const six = ["a", "b", "c", "d", "e", "f"];
const longer = `<p>head</p>${six.map((name, k) => section(k + 1, name, k === 4 ? "" : figure(k + 1))).join("")}<h2 id="muc-on-nhanh">Review</h2><img src="/img/other.webp">`;
const sixFilms: Film[] = six.map((idiom, k) => ({ key: `bai501${idiom}`, idiom, url: `/v/${k}`, track: `/t/${k}`, poster: `/p/${k}` }));

test("bài sáu thành ngữ nhận đủ sáu video; mục chưa có tranh thì chèn video ngay dưới tiêu đề, lấy ảnh bìa làm tranh", () => {
  const out = placeVideos(longer, sixFilms, { allowBare: true });
  assert.equal(out.match(/<video /g)?.length, 6);
  assert.match(out, /5\. e<\/h3><figure style="margin:1rem 0"><video [^>]*data-watch-key="bai501e" data-picture="\/p\/4" src="\/v\/4"/);
  assert.ok(out.endsWith('<img src="/img/other.webp">'));
  assert.equal(placeVideos(out, sixFilms, { allowBare: true }), out, "chạy lại không thêm video thứ hai");
});

test("số video phải đúng bằng số mục", () => {
  assert.throws(() => placeVideos(longer, sixFilms.slice(0, 4), { allowBare: true }), /đủ/);
});

test("tranh đến sau video thì thành tranh cho bài tập, không hiện thêm hình thứ hai", () => {
  const out = placeVideos(longer, sixFilms, { allowBare: true });
  const done = pictureIntoPlayer(out, 5, "/img/new.webp")!;
  assert.match(done.html, /data-watch-key="bai501e" data-picture="\/img\/new\.webp"/);
  assert.equal(done.html.match(/<img /g)?.length, out.match(/<img /g)?.length);
  assert.match(done.html.slice(done.at), /^<p style="b"><audio src="\/a5">/);
  assert.match(done.html, /data-watch-key="bai501d" data-picture="\/img\/4\.webp"/);
  assert.equal(pictureIntoPlayer(longer, 5, "/img/new.webp"), null, "mục chưa có video thì gắn tranh như thường");
});

test("mã 501 là Lesson 1 của đề cương mới; video mở bài nói đúng số thành ngữ", () => {
  assert.equal(lessonNumber(501), 1);
  assert.equal(lessonNumber(601), 1);
  assert.equal(lessonNumber(766), 166);
  assert.equal(lessonNumber(2), 2);
  assert.equal(introVideo({ url: "/v", track: "/t", poster: "/p", seconds: 60 }, 6).title, "Intro video: six idioms");
});

test("bài có sách lật: phim cũng được chép vào sách để tải lại trang là xem được", () => {
  const spec = { lesson: 501, intro: { mp4: "g.mp4", jpg: "g.jpg" }, films: [{ key: "bai501a", mp4: "a.mp4", jpg: "a.jpg" }] };
  assert.deepEqual(bookFiles(spec), [
    ["videos/intro501.mp4", "g.mp4"], ["posters/intro501.jpg", "g.jpg"],
    ["videos/bai501a.mp4", "a.mp4"], ["posters/bai501a.jpg", "a.jpg"],
  ]);
  assert.deepEqual(bookFiles({ ...spec, lesson: 502 }), [], "bài chưa có sách");
});

test("placeSome: chỉ những thành ngữ có video được thay, mục khác giữ nguyên tranh", () => {
  const some = [sixFilms[1]!, sixFilms[3]!];
  const { html, placed, missing } = placeSome(longer, some);
  assert.deepEqual(placed, ["bai501b", "bai501d"]);
  assert.deepEqual(missing, []);
  assert.equal(html.match(/<video /g)?.length, 2);
  assert.match(html, /<h3[^>]*>2\. b<\/h3><figure style="margin:1rem 0"><video [^>]*data-watch-key="bai501b" data-picture="\/img\/2\.webp" src="\/v\/1"/);
  assert.match(html, /<img src="\/img\/1\.webp"/, "mục 1 chưa có video: tranh còn nguyên");
  assert.match(html, /<img src="\/img\/6\.webp"/);
  assert.ok(html.endsWith('<img src="/img/other.webp">'));
});

test("placeSome: có video rồi thì thay video, tranh bài tập vẫn giữ; chạy lại không nhân đôi", () => {
  const first = placeSome(longer, [sixFilms[1]!]).html;
  const again = placeSome(first, [{ ...sixFilms[1]!, url: "/v/new" }, sixFilms[2]!]);
  assert.equal(again.html.match(/<video /g)?.length, 2);
  assert.match(again.html, /data-watch-key="bai501b" data-picture="\/img\/2\.webp" src="\/v\/new"/);
  assert.equal(placeSome(again.html, [{ ...sixFilms[1]!, url: "/v/new" }, sixFilms[2]!]).html, again.html);
});

test("placeSome: thành ngữ không thấy trong bài thì báo thiếu chứ không dừng cả bài, mục không có tranh thì chèn video dưới tiêu đề", () => {
  const stranger: Film = { key: "bai501z", idiom: "not here", url: "/v/z", track: "/t/z", poster: "/p/z" };
  const { html, placed, missing } = placeSome(longer, [sixFilms[0]!, stranger, sixFilms[4]!]);
  assert.deepEqual(placed, ["bai501a", "bai501e"]);
  assert.equal(missing.length, 1);
  assert.match(missing[0]!, /not here/);
  assert.match(html, /5\. e<\/h3><figure style="margin:1rem 0"><video [^>]*data-watch-key="bai501e" data-picture="\/p\/4"/);
});

test("placeSome: tên có dấu nháy kiểu web và kiểu kịch bản vẫn khớp", () => {
  const { placed } = placeSome(lesson, [{ key: "bai002c", idiom: "5 o'clock shadow", url: "/v", track: "/t", poster: "/p" }]);
  assert.deepEqual(placed, ["bai002c"]);
});

test("mục đã có thanh phát âm thì không gắn thêm (18/12/2026: bài 176, 177 có hai audio giống hệt vì lần gắn thứ hai tải lại tệp, ra đường dẫn mới)", () => {
  const html = `<p>head</p>${section(1, "fifth wheel", figure(1))}${section(2, "one over the eight", figure(2)).replace(/<p style="b">.*<\/p>$/, "")}<h2 id="muc-on-nhanh">Review</h2><audio src="/other"></audio>`;
  assert.equal(sectionHasAudio(html, 1), true);
  assert.equal(sectionHasAudio(html, 2), false, "audio của phần sau không tính cho mục này");
  assert.equal(sectionHasAudio(html, 3), false);
});
