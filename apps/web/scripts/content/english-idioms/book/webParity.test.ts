// @vitest-environment node
// Chạy: npx vitest run scripts/content/english-idioms/book/webParity.test.ts
import { expect, it } from "vitest";
import { addParity, AR_PATH, type Extra } from "./webParity";

const names = ["practice makes perfect", "lend a hand", "couch potato"];
const section = (n: number, name: string, inside = "") => `<h3 id="muc-${n}-x">${n}. ${name}</h3><p>def</p>${inside}`;
const html = `<p>head</p>${names.map((x, k) => section(k + 1, x, k === 2 ? '<p>Sources: <a href="https://csmonitor.com/x">CSM</a></p>' : "")).join("")}<h2 id="muc-on-nhanh">Quick review</h2><p>tail</p>`;
const extras: Extra[] = names.map((idiom, k) => ({ idiom, more: { label: `Wiktionary: ${idiom}`, url: `https://en.wiktionary.org/wiki/${k}` }, ar: { page: 16 + 2 * k } }));

it("mỗi thành ngữ có «đọc thêm» và dấu AR; thành ngữ đã có nguồn ngoài thì không thêm «đọc thêm»", () => {
  const out = addParity(html, extras);
  expect(out.match(/data-parity="ar"/g)).toHaveLength(3);
  expect(out.match(/data-parity="more"/g)).toHaveLength(2);
  expect(out).toContain(`href="${AR_PATH}"`);
  expect(out).toContain("Book 1, page 20");
  expect(out.indexOf("Read more")).toBeLessThan(out.indexOf("lend a hand"));
  expect(out.endsWith("<p>tail</p>")).toBe(true);
  expect(out.indexOf('data-parity="ar"')).toBeLessThan(out.indexOf("Quick review"));
});

it("chạy lại không thêm trùng", () => {
  const once = addParity(html, extras);
  expect(addParity(once, extras)).toBe(once);
});

it("tên mục không khớp hoặc thiếu mục thì dừng", () => {
  expect(() => addParity(html, [{ ...extras[0]!, idiom: "other" }, extras[1]!, extras[2]!])).toThrow(/không phải/);
  expect(() => addParity(html, extras.slice(0, 2))).toThrow(/đủ mỗi mục/);
});

it("thành ngữ không có tranh AR chỉ nhận «đọc thêm»", () => {
  const out = addParity(html, [{ idiom: names[0]!, more: extras[0]!.more }, extras[1]!, extras[2]!]);
  expect(out.match(/data-parity="ar"/g)).toHaveLength(2);
});
