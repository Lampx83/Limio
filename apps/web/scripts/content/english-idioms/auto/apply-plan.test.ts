// Chạy: npx vitest run scripts/content/english-idioms/auto/apply-plan.test.ts
import { test } from "vitest";
import assert from "node:assert/strict";
import { decide, type Change } from "./apply-plan";

const change = (id: string, from: string, to: string): Change => ({ table: "question", id, field: "prompt", from, to });
const read = (values: Record<string, string | undefined>) => (c: Change) => values[c.id];

test("mọi trường còn đúng bản lúc xuất thì đăng hết", () => {
  const changes = [change("a", "Một", "One"), change("b", "Hai", "Two")];
  assert.deepEqual(decide(changes, read({ a: "Một", b: "Hai" })), { action: "apply", todo: changes });
});

test("đăng dở lượt trước thì chỉ làm phần còn lại", () => {
  const changes = [change("a", "Một", "One"), change("b", "Hai", "Two")];
  assert.deepEqual(decide(changes, read({ a: "One", b: "Hai" })), { action: "apply", todo: [changes[1]] });
});

test("đã đăng đủ thì không làm gì", () => {
  assert.deepEqual(decide([change("a", "Một", "One")], read({ a: "One" })), { action: "done", todo: [] });
});

test("một trường đã bị sửa nơi khác thì bỏ cả đơn vị, không đăng nửa vời", () => {
  const changes = [change("a", "Một", "One"), change("b", "Hai", "Two")];
  assert.deepEqual(decide(changes, read({ a: "Một", b: "Hai có thêm ảnh" })), { action: "stale", todo: [] });
});

test("dòng đã mất thì coi là đã đổi", () => {
  assert.deepEqual(decide([change("a", "Một", "One")], read({})), { action: "stale", todo: [] });
});

test("cơ sở dữ liệu cắt khoảng trắng đầu cuối vẫn tính là đã đăng", () => {
  assert.deepEqual(decide([change("a", "Một", "One \n")], read({ a: "One" })), { action: "done", todo: [] });
});
