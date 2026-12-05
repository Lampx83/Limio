// Chạy: npx vitest run scripts/content/english-idioms/syllabus/apply-plan.test.ts
import { test } from "vitest";
import assert from "node:assert/strict";
import { contentInput, importProblem, lessonTodo, swapModules, swapProblems, type Manifest, type State } from "./apply-plan";

const lesson = (n: number) => ({ title: `Lesson ${n}`, description: "d", durationMin: 30, contents: ["a", "b", "c"], quiz: { title: "q", passThresholdPct: 70, requireConfidence: false, questions: [{ key: `n00${n}-match` }, { key: `n00${n}-s1` }] } });
const manifest = { modules: [{ title: "One", lessons: [lesson(1), lesson(2)] }, { title: "Two", lessons: [lesson(3)] }] } as unknown as Manifest;
const full = (n: number) => ({ contentCount: 3, hasQuiz: true, keys: [`n00${n}-match`, `n00${n}-s1`] });
const state: State = { modules: { "0": "M1", "1": "M2" }, lessons: { "0/0": "L1", "0/1": "L2", "1/0": "L3" } };
const db: Record<string, ReturnType<typeof full>> = { L1: full(1), L2: full(2), L3: full(3) };

test("bài mới tinh thì làm đủ khối, quiz và câu hỏi", () => {
  assert.deepEqual(lessonTodo(lesson(1), { contentCount: 0, hasQuiz: false, keys: [] }), { contentFrom: 0, quiz: true, questions: [0, 1] });
});

test("bài tạo dở thì chỉ làm phần còn thiếu", () => {
  assert.deepEqual(lessonTodo(lesson(1), { contentCount: 3, hasQuiz: true, keys: ["n001-match"] }), { contentFrom: 3, quiz: false, questions: [1] });
});

test("bài đang có nhiều khối hơn hoặc câu lạ thì dừng, không đoán", () => {
  assert.throws(() => lessonTodo(lesson(1), { contentCount: 4, hasQuiz: true, keys: [] }), /khối/);
  assert.throws(() => lessonTodo(lesson(1), { contentCount: 3, hasQuiz: true, keys: ["l01-s1"] }), /câu hỏi lạ/);
});

test("mất tệp trạng thái mà khoá đã có câu hỏi của đề cương mới thì không nhập lần hai", () => {
  assert.match(importProblem({ modules: {}, lessons: {} }, ["l01-match", "n001-match"], manifest)!, /trạng thái/);
  assert.equal(importProblem({ modules: {}, lessons: {} }, ["l01-match"], manifest), null);
  assert.equal(importProblem(state, ["n001-match"], manifest), null);
});

test("chỉ đổi khi mọi bài của mọi chặng đã nhập đủ", () => {
  assert.deepEqual(swapProblems(manifest, state, (id) => db[id]), []);
  assert.equal(swapProblems(manifest, { ...state, lessons: { "0/0": "L1", "0/1": "L2" } }, (id) => db[id]).length, 1);
  assert.equal(swapProblems(manifest, state, (id) => (id === "L2" ? { ...full(2), keys: [] } : db[id])).length, 1);
  assert.equal(swapProblems(manifest, state, () => undefined).length, 3);
});

test("đổi: ẩn mọi chặng cũ đang hiện, mở chặng mới; chặng vốn ẩn giữ nguyên", () => {
  const all = [{ id: "start", isHidden: true }, { id: "old1", isHidden: false }, { id: "old2", isHidden: false }, { id: "M1", isHidden: true }, { id: "M2", isHidden: true }];
  assert.deepEqual(swapModules(all, ["M1", "M2"]), { hide: ["old1", "old2"], show: ["M1", "M2"] });
  const after = all.map((m) => ({ ...m, isHidden: !["M1", "M2"].includes(m.id) }));
  assert.deepEqual(swapModules(after, ["M1", "M2"]), { hide: [], show: [] });
});

test("khối chữ thành richtext, khối bảng từ giữ nguyên loại; thứ tự theo vị trí", () => {
  assert.deepEqual(contentInput("<p>x</p>", 0), { type: "richtext", orderIndex: 0, payload: { html: "<p>x</p>" } });
  const cards = { type: "vocab_list" as const, payload: { title: "Flashcards", items: [] } };
  assert.deepEqual(contentInput(cards, 2), { type: "vocab_list", orderIndex: 2, payload: cards.payload });
});
