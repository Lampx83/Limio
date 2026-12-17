import { describe, expect, it } from "vitest";
import { memoryLedgerStore } from "./memoryStore";
import { canonical, loadLedger, saveLedger } from "./save";
import type { Ledger } from "./types";

function sample(): Ledger {
  return {
    seriesKey: "demo",
    title: "Demo",
    nuclei: [
      { key: "b", kind: "idiom", label: "b", data: { level: 2 } },
      { key: "a", kind: "idiom", label: "a", data: { level: 1 } },
    ],
    groups: [
      { code: "l1", tier: "lesson", title: "L1", orderIndex: 1, parentCode: "b1" },
      { code: "b1", tier: "book", title: "B1", orderIndex: 1, parentCode: "c1" },
      { code: "c1", tier: "collection", title: "C1", orderIndex: 1, parentCode: null },
    ],
    placements: [
      { lessonCode: "l1", nucleusKey: "a", position: 1 },
      { lessonCode: "l1", nucleusKey: "b", position: 2 },
    ],
    relations: [],
    gaps: ["chưa có dữ liệu X"],
  };
}

describe("saveLedger", () => {
  it("lưu hai lần cho cùng sổ cái không nhân đôi hàng", async () => {
    const store = memoryLedgerStore();
    await saveLedger(store, sample());
    const once = store.counts();
    await saveLedger(store, sample());
    expect(store.counts()).toEqual(once);
    expect(once).toEqual({ series: 1, groups: 3, nuclei: 2, placements: 2, relations: 0 });
  });

  it("hạt nhân biến mất khỏi lần nhập sau được báo stale, không bị xoá", async () => {
    const store = memoryLedgerStore();
    await saveLedger(store, sample());
    await new Promise((r) => setTimeout(r, 5));
    const smaller = sample();
    smaller.nuclei = smaller.nuclei.filter((n) => n.key === "a");
    smaller.placements = smaller.placements.filter((p) => p.nucleusKey === "a");
    const report = await saveLedger(store, smaller);
    expect(report.stale).toEqual({ groups: 0, nuclei: 1, placements: 1, relations: 0 });
    expect(store.counts().nuclei).toBe(2);
  });

  it("loadLedger trả lại đúng sổ cái đã lưu", async () => {
    const store = memoryLedgerStore();
    await saveLedger(store, sample());
    expect(await loadLedger(store, "demo")).toEqual(canonical(sample()));
    expect(await loadLedger(store, "khong-co")).toBeNull();
  });

  it("sổ cái không hợp lệ thì không ghi gì", async () => {
    const store = memoryLedgerStore();
    const bad = sample();
    bad.placements[1]!.position = 5;
    await expect(saveLedger(store, bad)).rejects.toThrow(/liền/);
    expect(store.counts().series).toBe(0);
  });

  it("lỗi giữa chừng thì hoàn tác cả lần ghi", async () => {
    const store = memoryLedgerStore();
    await expect(store.transaction(async (tx) => { await tx.ensureSeries("x", "X", [], new Date()); throw new Error("hỏng"); })).rejects.toThrow("hỏng");
    expect(store.counts().series).toBe(0);
  });

  it("hạt nhân chuyển sang Lesson khác thì đọc lại chỉ thấy vị trí mới, vị trí cũ được báo stale", async () => {
    const store = memoryLedgerStore();
    await saveLedger(store, sample());
    await new Promise((r) => setTimeout(r, 5));
    const moved = sample();
    moved.groups.push({ code: "l2", tier: "lesson", title: "L2", orderIndex: 2, parentCode: "b1" });
    moved.placements = [
      { lessonCode: "l1", nucleusKey: "a", position: 1 },
      { lessonCode: "l2", nucleusKey: "b", position: 1 },
    ];
    const report = await saveLedger(store, moved);
    expect(report.stale.placements).toBe(1);
    expect(await loadLedger(store, "demo")).toEqual(canonical(moved));
  });

  it("quan hệ không còn trong nguồn không hiện ra khi đọc lại", async () => {
    const store = memoryLedgerStore();
    const first = sample();
    first.groups.push({ code: "l2", tier: "lesson", title: "L2", orderIndex: 2, parentCode: "b1" });
    first.relations = [{ kind: "sequence", fromType: "group", fromCode: "l1", toType: "group", toCode: "l2", source: "test" }];
    await saveLedger(store, first);
    await new Promise((r) => setTimeout(r, 5));
    const second = { ...first, relations: [] };
    const report = await saveLedger(store, second);
    expect(report.stale.relations).toBe(1);
    expect((await loadLedger(store, "demo"))!.relations).toEqual([]);
  });
});
