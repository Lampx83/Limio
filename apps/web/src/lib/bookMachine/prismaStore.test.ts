import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@feedbackme/db";
import { prismaLedgerStore } from "./prismaStore";
import { canonical, loadLedger, saveLedger } from "./save";
import type { Ledger } from "./types";

/**
 * Kiểm tra kho Prisma với database thật. Chỉ chạy khi đặt BOOK_MACHINE_TEST_DB (một database trống đã áp migration
 * 20261217100000_book_machine_ledger); bình thường bị bỏ qua để không đụng database dùng chung.
 */
const url = process.env.BOOK_MACHINE_TEST_DB;
const run = url ? describe : describe.skip;

function sample(): Ledger {
  return {
    seriesKey: "test-series",
    title: "Test",
    nuclei: [
      { key: "a", kind: "idiom", label: "a", data: { level: 1, nested: { x: [1, 2] } } },
      { key: "b", kind: "vocab", label: "b", data: {} },
    ],
    groups: [
      { code: "c1", tier: "collection", title: "C1", orderIndex: 1, parentCode: null },
      { code: "b1", tier: "book", title: "B1", orderIndex: 1, parentCode: "c1" },
      { code: "l1", tier: "lesson", title: "L1", orderIndex: 1, parentCode: "b1" },
      { code: "l2", tier: "lesson", title: "L2", orderIndex: 2, parentCode: "b1" },
    ],
    placements: [
      { lessonCode: "l1", nucleusKey: "a", position: 1 },
      { lessonCode: "l2", nucleusKey: "b", position: 1 },
    ],
    relations: [{ kind: "sequence", fromType: "group", fromCode: "l1", toType: "group", toCode: "l2", source: "test" }],
    gaps: ["chưa có dữ liệu X"],
  };
}

run("prismaLedgerStore", () => {
  const prisma = new PrismaClient({ datasourceUrl: url });
  const store = prismaLedgerStore(prisma);
  /** chỉ đếm hàng của giáo trình thử, để database có sẵn dữ liệu khác vẫn không làm sai test */
  const rows = async () => {
    const seriesId = (await prisma.bmSeries.findUnique({ where: { key: "test-series" }, select: { id: true } }))?.id ?? "none";
    return {
      series: await prisma.bmSeries.count({ where: { key: "test-series" } }),
      groups: await prisma.bmGroup.count({ where: { seriesId } }),
      nuclei: await prisma.bmNucleus.count({ where: { seriesId } }),
      placements: await prisma.bmPlacement.count({ where: { lesson: { seriesId } } }),
      relations: await prisma.bmRelation.count({ where: { seriesId } }),
    };
  };

  beforeEach(async () => {
    await prisma.bmSeries.deleteMany({ where: { key: "test-series" } });
  });
  afterAll(async () => {
    await prisma.bmSeries.deleteMany({ where: { key: "test-series" } });
    await prisma.$disconnect();
  });

  it("lưu rồi đọc lại đúng sổ cái", async () => {
    await saveLedger(store, sample());
    expect(await loadLedger(store, "test-series")).toEqual(canonical(sample()));
    expect(await loadLedger(store, "khong-co")).toBeNull();
  });

  it("lưu hai lần không nhân đôi hàng", async () => {
    await saveLedger(store, sample());
    const once = await rows();
    await saveLedger(store, sample());
    expect(await rows()).toEqual(once);
    expect(once).toEqual({ series: 1, groups: 4, nuclei: 2, placements: 2, relations: 1 });
  });

  it("đổi tên, đổi cha, đổi dữ liệu thì cập nhật chứ không tạo hàng mới", async () => {
    await saveLedger(store, sample());
    const changed = sample();
    changed.groups.push({ code: "b2", tier: "book", title: "B2", orderIndex: 2, parentCode: "c1" });
    changed.groups.find((g) => g.code === "l2")!.parentCode = "b2";
    changed.groups.find((g) => g.code === "l2")!.title = "L2 đổi tên";
    changed.nuclei[0]!.label = "a mới";
    changed.nuclei[0]!.data = { level: 3 };
    changed.nuclei.push({ key: "c", kind: "vocab", label: "c", data: {} });
    changed.placements = [
      { lessonCode: "l1", nucleusKey: "c", position: 1 },
      { lessonCode: "l1", nucleusKey: "a", position: 2 },
      { lessonCode: "l2", nucleusKey: "b", position: 1 },
    ];
    await saveLedger(store, changed);
    expect(await loadLedger(store, "test-series")).toEqual(canonical(changed));
    expect((await rows()).nuclei).toBe(3);
    expect((await rows()).groups).toBe(5);
  });

  it("hạt nhân chuyển sang Lesson khác: đọc lại chỉ thấy vị trí mới, vị trí cũ vẫn nằm trong database và được báo stale", async () => {
    await saveLedger(store, sample());
    await new Promise((r) => setTimeout(r, 20));
    const moved = sample();
    moved.placements = [
      { lessonCode: "l2", nucleusKey: "a", position: 1 },
      { lessonCode: "l2", nucleusKey: "b", position: 2 },
    ];
    const report = await saveLedger(store, moved);
    expect(report.stale.placements).toBe(1);
    expect(await loadLedger(store, "test-series")).toEqual(canonical(moved));
    expect((await rows()).placements).toBe(3);
  });

  it("quan hệ không còn trong nguồn không hiện ra khi đọc lại", async () => {
    await saveLedger(store, sample());
    await new Promise((r) => setTimeout(r, 20));
    const report = await saveLedger(store, { ...sample(), relations: [] });
    expect(report.stale.relations).toBe(1);
    expect((await loadLedger(store, "test-series"))!.relations).toEqual([]);
  });

  it("hạt nhân không còn trong nguồn được báo stale và vẫn nằm trong database", async () => {
    await saveLedger(store, sample());
    await new Promise((r) => setTimeout(r, 20));
    const smaller = sample();
    smaller.nuclei = smaller.nuclei.filter((n) => n.key === "a");
    smaller.placements = smaller.placements.filter((p) => p.nucleusKey === "a");
    const report = await saveLedger(store, smaller);
    expect(report.stale).toEqual({ groups: 0, nuclei: 1, placements: 1, relations: 0 });
    expect((await rows()).nuclei).toBe(2);
  });

  it("nhập vài nghìn hạt nhân trong một lần vẫn xong trong thời gian hợp lý", async () => {
    const big = sample();
    big.nuclei = Array.from({ length: 5000 }, (_, i) => ({ key: `n${i}`, kind: "vocab" as const, label: `n${i}`, data: { i } }));
    big.placements = big.nuclei.map((n, i) => ({ lessonCode: "l1", nucleusKey: n.key, position: i + 1 }));
    const started = Date.now();
    await saveLedger(store, big);
    expect(Date.now() - started).toBeLessThan(60_000);
    expect((await rows()).nuclei).toBe(5000);
  }, 120_000);
});
