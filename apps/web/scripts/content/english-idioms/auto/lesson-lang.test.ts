// Chạy: npx vitest run scripts/content/english-idioms/auto/lesson-lang.test.ts
import { test } from "vitest";
import assert from "node:assert/strict";
import { titlePrefixes, wordsFor } from "./lesson-lang";

test("bài đổi sang tiếng Anh vẫn tìm được theo số bài", () => {
  assert.deepEqual(titlePrefixes("Bài 5 ·"), ["Bài 5 ·", "Lesson 5 ·"]);
});

test("tiền tố khác giữ nguyên", () => {
  assert.deepEqual(titlePrefixes("Start here"), ["Start here"]);
});

test("bài tiếng Anh nhận chú thích tiếng Anh", () => {
  const w = wordsFor("Lesson 5 · Food");
  assert.equal(w.alt("Minh hoạ: a piece of cake"), "Illustration: a piece of cake");
  assert.equal(w.noAudio, "Your browser cannot play this audio.");
});

test("bài còn tiếng Việt giữ chú thích tiếng Việt", () => {
  const w = wordsFor("Bài 5 · Food — Đồ ăn");
  assert.equal(w.alt("Minh hoạ: a piece of cake"), "Minh hoạ: a piece of cake");
  assert.equal(w.noAudio, "Trình duyệt không hỗ trợ phát âm thanh.");
});
