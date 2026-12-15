// Chạy: npx vitest run scripts/content/english-idioms/video/arrange.test.ts
import { test } from "vitest";
import assert from "node:assert/strict";
import { pictureBelow } from "./arrange";
import { placeSome } from "./place";

const PIC = "/api/lesson-media/images/p1.webp";
const video = (key = "bai607a", picture = PIC, poster = "/api/lesson-media/images/poster1.jpg") =>
  `<video controls playsinline preload="none" poster="${poster}" data-watch-key="${key}" data-picture="${picture}" src="/v.mp4"><track kind="captions" src="/t.vtt" srclang="en" label="English"></video>`;
const ipa = `<p data-ipa="1" lang="en-fonipa" style="x">/ˈaɪpiːeɪ/</p>`;
const examples = `<p style="a"><strong>Examples</strong></p><ul style="b"><li>One.</li><li>Two.</li></ul>`;
const tip = `<aside style="t"><div>💡 Practice tip</div><div>tip</div></aside>`;
const nguon = `<aside data-nguon-goc="chu"><div>🔎 Behind the words</div><p>text</p></aside><p data-parity="more">📖 <b>Read more:</b> <a href="https://x">x</a></p>`;
const section = (head: string, n = 1, name = "long story short") => `<h3 id="muc-${n}-x" style="h">${n}. ${name}</h3>${head}<p><audio src="/a.mp4"></audio></p><p><strong>${name}</strong> — meaning.</p>${examples}${tip}${nguon}`;
const tail = `<h2 id="muc-on-nhanh"><span>3</span></h2><img src="/other.webp">`;
const figure = (inner: string) => `<figure style="margin:1rem 0">${inner}</figure>`;

test("có phim: phim ngay dưới tên và IPA, ảnh màu nước xuống sau Examples (trước hộp Practice tip)", () => {
  const html = `<p>head</p>${section(`${ipa}${figure(video())}`)}${tail}`;
  const out = pictureBelow(html);
  assert.equal(out.moved, 1);
  const i = (s: string) => out.html.indexOf(s);
  assert.ok(i("</h3>") < i("data-ipa") && i("data-ipa") < i("<video") && i("<video") < i("<audio"));
  assert.ok(i("</ul>") < i('data-lk-picture="below"') && i('data-lk-picture="below"') < i("Practice tip"));
  assert.match(out.html, new RegExp(`<figure data-lk-picture="below"[^>]*><img src="${PIC}" alt="long story short"`));
  assert.ok(out.html.endsWith(tail), "phần sau mục không đụng tới");
});

test("phim đứng sai chỗ (trước IPA) thì dời xuống ngay sau IPA", () => {
  const out = pictureBelow(section(`${figure(video())}${ipa}`));
  assert.ok(out.html.indexOf("data-ipa") < out.html.indexOf("<video"));
});

test("không có dòng IPA thì phim ngay dưới tên", () => {
  const out = pictureBelow(section(figure(video())));
  assert.match(out.html, /<\/h3><figure[^>]*><video /);
});

test("chạy lại không nhân đôi, kết quả y hệt", () => {
  const once = pictureBelow(`${section(`${ipa}${figure(video())}`)}${tail}`);
  const twice = pictureBelow(once.html);
  assert.equal(twice.html, once.html);
  assert.equal(twice.moved, 0);
  assert.equal(once.html.match(/data-lk-picture/g)?.length, 1);
});

test("tranh của bài tập đổi (data-picture mới) thì ảnh bên dưới đổi theo", () => {
  const first = pictureBelow(section(`${ipa}${figure(video())}`)).html;
  const next = pictureBelow(first.replace(PIC, "/api/lesson-media/images/p2.webp"));
  assert.match(next.html, /data-lk-picture="below"[^>]*><img src="\/api\/lesson-media\/images\/p2\.webp"/);
  assert.equal(next.html.match(/data-lk-picture/g)?.length, 1);
  assert.equal(next.moved, 1);
});

test("chưa có phim thì giữ ảnh ở chỗ cũ, không đụng gì", () => {
  const html = section(`${ipa}${figure(`<img src="${PIC}" alt="x">`)}`);
  const out = pictureBelow(html);
  assert.equal(out.html, html);
  assert.equal(out.moved, 0);
});

test("ảnh bìa video chỉ là khung phim (không có tranh vẽ riêng) thì không nhắc lại ở dưới", () => {
  const poster = "/api/lesson-media/images/poster1.jpg";
  const out = pictureBelow(section(`${ipa}${figure(video("bai607a", poster, poster))}`));
  assert.equal(out.html.includes("data-lk-picture"), false);
});

test("mục không có phần Examples thì chỉ đặt phim, không đặt ảnh, và báo lại", () => {
  const html = `<h3 id="muc-1-x">1. odd</h3>${figure(video())}<p>no examples</p>${tail}`;
  const out = pictureBelow(html);
  assert.equal(out.html.includes("data-lk-picture"), false);
  assert.deepEqual(out.skipped, ["odd"]);
});

test("khối của việc khác (Behind the words, Read more, Practice tip) giữ nguyên từng chữ", () => {
  const out = pictureBelow(section(`${ipa}${figure(video())}`));
  for (const block of [nguon, tip, examples]) assert.ok(out.html.includes(block));
});

test("mỗi mục xử lý riêng: mục có phim đổi, mục chưa có phim giữ nguyên", () => {
  const a = section(`${ipa}${figure(video("bai607a"))}`, 1, "a");
  const b = section(`${ipa}${figure(`<img src="/b.webp" alt="b">`)}`, 2, "b");
  const out = pictureBelow(`${a}${b}${tail}`);
  assert.equal(out.moved, 1);
  assert.ok(out.html.includes(b));
});

test("placeSome đặt luôn bố cục mới: phim trên, ảnh dưới Examples", () => {
  const html = `<p>head</p>${section(`${figure(`<img src="${PIC}" alt="x">`)}${ipa}`)}`;
  const out = placeSome(html, [{ key: "bai607a", idiom: "long story short", url: "/v", track: "/t", poster: "/p" }]).html;
  assert.match(out, /<\/h3>[\s\S]*data-ipa[\s\S]*<video [^>]*data-picture="\/api\/lesson-media\/images\/p1\.webp"/);
  assert.ok(out.indexOf("</ul>") < out.indexOf('data-lk-picture="below"'));
});
