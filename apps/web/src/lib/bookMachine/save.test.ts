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
    expect(report.stale).toEqual({ groups: 0, nuclei: 1 });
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
    await expect(store.transaction(async (tx) => { await tx.ensureSeries("x", "X", []); throw new Error("hỏng"); })).rejects.toThrow("hỏng");
    expect(store.counts().series).toBe(0);
  });
});
