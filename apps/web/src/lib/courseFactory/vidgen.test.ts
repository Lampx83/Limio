import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { vidgenPainter } from "./vidgen";

const keyFile = join(mkdtempSync(join(tmpdir(), "vidgen-")), "k.env");
writeFileSync(keyFile, "VIDGEN_API_BASE=http://ve\nVIDGEN_API_KEY=thu\n");
afterEach(() => vi.unstubAllGlobals());

it("không đọc được tệp khoá thì không có máy vẽ", () => {
  expect(vidgenPainter("/khong/co")).toBeNull();
});

it("nhiều tranh cùng chờ chỉ hỏi danh sách một lần; đặt tranh mới thì hỏi lại", async () => {
  const items = [{ id: "a", state: "done" }, { id: "b", state: "queued" }];
  const lists = vi.fn(() => Response.json({ items }));
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (init.method !== "POST") return lists();
    items.push({ id: "c", state: "queued" });
    return Response.json({ ids: ["c"] });
  });
  const p = vidgenPainter(keyFile)!;
  expect(await Promise.all(["a", "b", "x"].map((id) => p.state(id)))).toEqual(["done", "busy", "failed"]);
  expect(lists).toHaveBeenCalledTimes(1);
  expect(await p.state(await p.submit("cảnh"))).toBe("busy");
});

it("hỏi danh sách lỗi thì báo lỗi, lần sau hỏi lại chứ không giữ lỗi cũ", async () => {
  const answers = [new Response("", { status: 502 }), Response.json({ items: [{ id: "a", state: "done" }] })];
  vi.stubGlobal("fetch", async () => answers.shift());
  const p = vidgenPainter(keyFile)!;
  await expect(p.state("a")).rejects.toThrow("502");
  expect(await p.state("a")).toBe("done");
});
