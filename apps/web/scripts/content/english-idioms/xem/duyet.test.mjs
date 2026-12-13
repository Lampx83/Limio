// Kiểm quy tắc chấm của trang «Duyệt nhanh». Chạy: node --test duyet.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("./duyet.html", import.meta.url), "utf8");
const logic = html.split('<script id="logic">')[1].split("</script>")[0];
const { sceneState, buildPosts } = new Function(logic + "\nreturn {sceneState, buildPosts}")();

const scene = { code: "bai606a", n: 2, frame: "F", idiom: "foot the bill", image: "duyetm/f-bai606a-F-aaa.jpg", clip: null };
const withClip = { ...scene, clip: "duyetm/c-bai606a-2-ccc.mp4" };
const note = (item, src, text, done = false, createdAt = "2026-12-13T10:00:00Z") => ({ item, src, text, done, createdAt });
const F = "bai606a:frame-F", C = "bai606a:clip-2";

test("chưa có góp ý thì chờ duyệt", () => {
  assert.deepEqual(sceneState(scene, []), { state: "pending", redone: false });
});

test("chê ảnh đang hiện thì không đạt, kể cả góp ý gõ ở trang cũ", () => {
  assert.equal(sceneState(scene, [note(F, scene.image, "[Không đạt] Lỗi ảnh: Thừa người, thú.")]).state, "bad");
  assert.equal(sceneState(scene, [note(F, scene.image, "Con vẹt mọc tay")]).state, "bad");
});

test("ảnh đã vẽ lại thì quay về chờ duyệt và đánh dấu đã làm lại", () => {
  const old = note(F, "duyetm/f-bai606a-F-old.jpg", "[Không đạt] Lỗi ảnh: Chữ méo, biển.");
  assert.deepEqual(sceneState(scene, [old]), { state: "pending", redone: true });
  assert.deepEqual(sceneState(scene, [{ ...old, done: true }]), { state: "pending", redone: true });
});

test("duyệt đạt chỉ có giá trị với đúng bản ảnh đó", () => {
  assert.equal(sceneState(scene, [note(F, scene.image, "[Đạt] ảnh", true)]).state, "ok");
  assert.equal(sceneState(scene, [note(F, "duyetm/f-bai606a-F-old.jpg", "[Đạt] ảnh", true)]).state, "pending");
});

test("có phim mới sau khi duyệt ảnh thì còn chờ duyệt phim", () => {
  const ok = note(F, scene.image, "[Đạt] ảnh", true);
  assert.equal(sceneState(withClip, [ok]).state, "pending");
  assert.equal(sceneState(withClip, [ok, note(C, withClip.clip, "[Đạt] phim", true)]).state, "ok");
});

test("không lỗi, không ghi chú: lưu Đạt cho phần chưa duyệt", () => {
  const posts = buildPosts(withClip, { anh: [], phim: [] }, "", [note(F, scene.image, "[Đạt] ảnh", true)]);
  assert.deepEqual(posts.map((p) => [p.item, p.src, p.text, p.done]), [[C, withClip.clip, "[Đạt] phim", true]]);
});

test("chọn lỗi ảnh: một góp ý vào ảnh, để mở", () => {
  const posts = buildPosts(scene, { anh: ["Thừa người, thú", "Chữ méo, biển"], phim: [] }, "con gấu có ba tay", []);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].item, F);
  assert.equal(posts[0].done, false);
  assert.equal(posts[0].text, "[Không đạt] Lỗi ảnh: Thừa người, thú; Chữ méo, biển. con gấu có ba tay");
});

test("chỉ lỗi phim: góp ý vào phim, giữ ảnh", () => {
  const posts = buildPosts(withClip, { anh: [], phim: ["Giật, biến hình"] }, "tay biến mất", []);
  assert.deepEqual(posts.map((p) => p.item), [C]);
  assert.equal(posts[0].text, "[Không đạt] Lỗi phim: Giật, biến hình. tay biến mất");
});

test("chỉ gõ chữ cũng là không đạt", () => {
  const posts = buildPosts(scene, { anh: [], phim: [] }, "  nền lệch cảnh trước ", []);
  assert.deepEqual(posts.map((p) => [p.item, p.text, p.done]), [[F, "[Không đạt] nền lệch cảnh trước", false]]);
});

test("cảnh chỉ còn phim: góp ý gõ tay vào phim", () => {
  const posts = buildPosts({ ...withClip, image: null }, { anh: [], phim: [] }, "mất tiếng", []);
  assert.deepEqual(posts.map((p) => p.item), [C]);
});

test("góp ý dài được cắt cho vừa giới hạn 2000 ký tự của máy chủ", () => {
  const posts = buildPosts(scene, { anh: ["Không đúng mô tả"], phim: [] }, "a".repeat(3000), []);
  assert.equal(posts[0].text.length, 2000);
});
