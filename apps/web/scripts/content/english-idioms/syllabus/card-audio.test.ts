// Chạy: npx vitest run scripts/content/english-idioms/syllabus/card-audio.test.ts
import { test } from "vitest";
import assert from "node:assert/strict";
import { fillCardAudio } from "./card-audio";

const body =
  '<h3 id="muc-1-spill-the-tea">1. spill the tea</h3><p>x</p><audio controls src="/a/1.mp4"></audio>' +
  '<h3 id="muc-2-apple">2. the apple of one&#39;s eye</h3><figure></figure><p><audio controls preload="none" src="/a/2.mp4?x=1&amp;y=2">no</audio></p><audio src="/a/2b.mp4"></audio>' +
  '<h3 id="muc-3-moon">3. over the moon</h3><p>no sound yet</p>' +
  '<h2 id="muc-on-nhanh">Quick review</h2><audio src="/a/review.mp4"></audio>';

test("thẻ thiếu tiếng lấy audio đầu tiên trong mục cùng tên", () => {
  const items = [{ term: "Spill the tea" }, { term: "the apple of one’s eye" }, { term: "over the moon" }];
  const out = fillCardAudio([body], items);
  assert.equal(out.filled, 2);
  assert.deepEqual(out.items, [{ term: "Spill the tea", audioUrl: "/a/1.mp4" }, { term: "the apple of one’s eye", audioUrl: "/a/2.mp4?x=1&y=2" }, { term: "over the moon" }]);
});

test("thẻ đã có tiếng giữ nguyên; thẻ không có mục cùng tên thì thôi", () => {
  const items = [{ term: "spill the tea", audioUrl: "/cu.mp4" }, { term: "on cloud nine" }];
  assert.deepEqual(fillCardAudio([body], items), { items, filled: 0 });
});

test("mục nằm ở khối richtext sau vẫn tìm thấy", () => {
  assert.equal(fillCardAudio(["<p>intro</p>", body], [{ term: "spill the tea" }]).filled, 1);
});
