import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@feedbackme/db";
import { canonical, type LedgerStore, type LedgerTx } from "./save";
import type { GroupTier, Ledger, NucleusKindKey, RelationKind } from "./types";

const CHUNK = 1000;

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

/** Chuỗi hoá JSON với khoá sắp xếp, để so «dữ liệu có đổi không» không phụ thuộc thứ tự khoá mà jsonb trả về. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function makeTx(p: Prisma.TransactionClient): LedgerTx {
  return {
    async ensureSeries(key, title, gaps, importedAt) {
      const row = await p.bmSeries.upsert({ where: { key }, create: { key, title, gaps, importedAt }, update: { title, gaps, importedAt }, select: { id: true } });
      return row.id;
    },

    async syncGroups(seriesId, groups, seenAt) {
      const existing = await p.bmGroup.findMany({ where: { seriesId } });
      const byCode = new Map(existing.map((g) => [g.code, g]));
      const idOf = new Map(groups.map((g) => [g.code, byCode.get(g.code)?.id ?? randomUUID()]));
      const parentId = (code: string | null) => (code === null ? null : (idOf.get(code) ?? null));

      const fresh = groups.filter((g) => !byCode.has(g.code));
      for (const part of chunks(fresh)) {
        await p.bmGroup.createMany({
          data: part.map((g) => ({ id: idOf.get(g.code)!, seriesId, code: g.code, tier: g.tier, title: g.title, orderIndex: g.orderIndex, parentId: parentId(g.parentCode), seenAt })),
        });
      }
      for (const g of groups) {
        const old = byCode.get(g.code);
        if (!old) continue;
        if (old.title !== g.title || old.tier !== g.tier || old.orderIndex !== g.orderIndex || old.parentId !== parentId(g.parentCode)) {
          await p.bmGroup.update({ where: { id: old.id }, data: { title: g.title, tier: g.tier, orderIndex: g.orderIndex, parentId: parentId(g.parentCode) } });
        }
      }
      const known = groups.filter((g) => byCode.has(g.code)).map((g) => g.code);
      for (const part of chunks(known)) await p.bmGroup.updateMany({ where: { seriesId, code: { in: part } }, data: { seenAt } });
    },

    async syncNuclei(seriesId, nuclei, seenAt) {
      const existing = await p.bmNucleus.findMany({ where: { seriesId }, select: { id: true, key: true, kind: true, label: true, data: true } });
      const byKey = new Map(existing.map((n) => [n.key, n]));

      const fresh = nuclei.filter((n) => !byKey.has(n.key));
      for (const part of chunks(fresh)) {
        await p.bmNucleus.createMany({ data: part.map((n) => ({ seriesId, kind: n.kind, key: n.key, label: n.label, data: n.data as Prisma.InputJsonValue, seenAt })) });
      }
      for (const n of nuclei) {
        const old = byKey.get(n.key);
        if (old && (old.kind !== n.kind || old.label !== n.label || stable(old.data) !== stable(n.data))) {
          await p.bmNucleus.update({ where: { id: old.id }, data: { kind: n.kind, label: n.label, data: n.data as Prisma.InputJsonValue } });
        }
      }
      const known = nuclei.filter((n) => byKey.has(n.key)).map((n) => n.key);
      for (const part of chunks(known)) await p.bmNucleus.updateMany({ where: { seriesId, key: { in: part } }, data: { seenAt } });
    },

    async syncPlacements(seriesId, placements, seenAt) {
      const groups = await p.bmGroup.findMany({ where: { seriesId }, select: { id: true, code: true } });
      const nuclei = await p.bmNucleus.findMany({ where: { seriesId }, select: { id: true, key: true } });
      const lessonId = new Map(groups.map((g) => [g.code, g.id]));
      const nucleusId = new Map(nuclei.map((n) => [n.key, n.id]));
      const existing = await p.bmPlacement.findMany({ where: { lesson: { seriesId } } });
      const byPair = new Map(existing.map((e) => [`${e.lessonId}|${e.nucleusId}`, e]));

      const fresh: { lessonId: string; nucleusId: string; position: number; seenAt: Date }[] = [];
      const known: string[] = [];
      for (const pl of placements) {
        const l = lessonId.get(pl.lessonCode);
        const n = nucleusId.get(pl.nucleusKey);
        if (!l || !n) throw new Error(`Placement ${pl.lessonCode}/${pl.nucleusKey} chưa có nhóm hoặc hạt nhân trong database`);
        const old = byPair.get(`${l}|${n}`);
        if (!old) fresh.push({ lessonId: l, nucleusId: n, position: pl.position, seenAt });
        else {
          known.push(old.id);
          if (old.position !== pl.position) await p.bmPlacement.update({ where: { id: old.id }, data: { position: pl.position } });
        }
      }
      for (const part of chunks(fresh)) await p.bmPlacement.createMany({ data: part });
      for (const part of chunks(known)) await p.bmPlacement.updateMany({ where: { id: { in: part } }, data: { seenAt } });
    },

    async syncRelations(seriesId, relations, seenAt) {
      const existing = await p.bmRelation.findMany({ where: { seriesId } });
      const id = (r: { kind: string; fromType: string; fromCode: string; toType: string; toCode: string }) => [r.kind, r.fromType, r.fromCode, r.toType, r.toCode].join("|");
      const have = new Map(existing.map((r) => [id(r), r]));
      const fresh = relations.filter((r) => !have.has(id(r)));
      for (const part of chunks(fresh)) await p.bmRelation.createMany({ data: part.map((r) => ({ seriesId, ...r, seenAt })) });
      for (const r of relations) {
        const old = have.get(id(r));
        if (old && old.source !== r.source) await p.bmRelation.update({ where: { id: old.id }, data: { source: r.source } });
      }
      const known = relations.map((r) => have.get(id(r))?.id).filter((x): x is string => !!x);
      for (const part of chunks(known)) await p.bmRelation.updateMany({ where: { id: { in: part } }, data: { seenAt } });
    },

    async countStale(seriesId, seenAt) {
      const [groups, nuclei, placements, relations] = await Promise.all([
        p.bmGroup.count({ where: { seriesId, seenAt: { lt: seenAt } } }),
        p.bmNucleus.count({ where: { seriesId, seenAt: { lt: seenAt } } }),
        p.bmPlacement.count({ where: { lesson: { seriesId }, seenAt: { lt: seenAt } } }),
        p.bmRelation.count({ where: { seriesId, seenAt: { lt: seenAt } } }),
      ]);
      return { groups, nuclei, placements, relations };
    },
  };
}

/** Kho sổ cái trên PostgreSQL. Cả lần ghi là một transaction; vài nghìn hạt nhân cần quá 5 giây mặc định của Prisma. */
export function prismaLedgerStore(prisma: PrismaClient): LedgerStore {
  return {
    transaction: (fn) => prisma.$transaction((p) => fn(makeTx(p)), { timeout: 120_000, maxWait: 10_000 }),

    async read(seriesKey): Promise<Ledger | null> {
      const series = await prisma.bmSeries.findUnique({ where: { key: seriesKey } });
      if (!series) return null;
      // sổ cái hiện hành: chỉ hàng có trong lần nhập gần nhất; hàng cũ vẫn nằm trong database nhưng không hiện
      const current = { gte: series.importedAt };
      const [groups, nuclei, placements, relations] = await Promise.all([
        prisma.bmGroup.findMany({ where: { seriesId: series.id, seenAt: current }, include: { parent: { select: { code: true } } } }),
        prisma.bmNucleus.findMany({ where: { seriesId: series.id, seenAt: current } }),
        prisma.bmPlacement.findMany({ where: { lesson: { seriesId: series.id }, seenAt: current }, include: { lesson: { select: { code: true } }, nucleus: { select: { key: true } } } }),
        prisma.bmRelation.findMany({ where: { seriesId: series.id, seenAt: current } }),
      ]);
      return canonical({
        seriesKey: series.key,
        title: series.title,
        gaps: series.gaps as string[],
        groups: groups.map((g) => ({ code: g.code, tier: g.tier as GroupTier, title: g.title, orderIndex: g.orderIndex, parentCode: g.parent?.code ?? null })),
        nuclei: nuclei.map((n) => ({ key: n.key, kind: n.kind as NucleusKindKey, label: n.label, data: n.data as Record<string, unknown> })),
        placements: placements.map((pl) => ({ lessonCode: pl.lesson.code, nucleusKey: pl.nucleus.key, position: pl.position })),
        relations: relations.map((r) => ({ kind: r.kind as RelationKind, fromType: r.fromType as "group" | "nucleus", fromCode: r.fromCode, toType: r.toType as "group" | "nucleus", toCode: r.toCode, source: r.source })),
      });
    },
  };
}
