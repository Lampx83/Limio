import { canonical, type LedgerStore, type LedgerTx } from "./save";
import type { Ledger, LedgerGroup, LedgerNucleus, LedgerPlacement, LedgerRelation } from "./types";

interface Series {
  id: string;
  key: string;
  title: string;
  gaps: string[];
  importedAt: Date;
  groups: Map<string, LedgerGroup & { seenAt: Date }>;
  nuclei: Map<string, LedgerNucleus & { seenAt: Date }>;
  placements: Map<string, LedgerPlacement & { seenAt: Date }>;
  relations: Map<string, LedgerRelation & { seenAt: Date }>;
}

/** Kho trong bộ nhớ cho test và cho lần chạy thử không cần database; cùng hợp đồng với kho Prisma. */
export function memoryLedgerStore(): LedgerStore & { counts(): Record<string, number> } {
  const all = new Map<string, Series>();
  const byId = (id: string) => [...all.values()].find((s) => s.id === id)!;

  const tx: LedgerTx = {
    async ensureSeries(key, title, gaps, importedAt) {
      const found = all.get(key);
      if (found) {
        found.title = title;
        found.gaps = gaps;
        found.importedAt = importedAt;
        return found.id;
      }
      const id = `series-${all.size + 1}`;
      all.set(key, { id, key, title, gaps, importedAt, groups: new Map(), nuclei: new Map(), placements: new Map(), relations: new Map() });
      return id;
    },
    async syncGroups(seriesId, groups, seenAt) {
      for (const g of groups) byId(seriesId).groups.set(g.code, { ...g, seenAt });
    },
    async syncNuclei(seriesId, nuclei, seenAt) {
      for (const n of nuclei) byId(seriesId).nuclei.set(n.key, { ...n, seenAt });
    },
    async syncPlacements(seriesId, placements, seenAt) {
      for (const p of placements) byId(seriesId).placements.set(`${p.lessonCode}|${p.nucleusKey}`, { ...p, seenAt });
    },
    async syncRelations(seriesId, relations, seenAt) {
      for (const r of relations) byId(seriesId).relations.set([r.kind, r.fromType, r.fromCode, r.toType, r.toCode].join("|"), { ...r, seenAt });
    },
    async countStale(seriesId, seenAt) {
      const s = byId(seriesId);
      return {
        groups: [...s.groups.values()].filter((g) => g.seenAt < seenAt).length,
        nuclei: [...s.nuclei.values()].filter((n) => n.seenAt < seenAt).length,
        placements: [...s.placements.values()].filter((p) => p.seenAt < seenAt).length,
        relations: [...s.relations.values()].filter((r) => r.seenAt < seenAt).length,
      };
    },
  };

  return {
    async transaction(fn) {
      // bản chụp để hoàn tác khi lỗi, giống transaction thật
      const snapshot = new Map([...all].map(([k, s]) => [k, { ...s, groups: new Map(s.groups), nuclei: new Map(s.nuclei), placements: new Map(s.placements), relations: new Map(s.relations) }]));
      try {
        return await fn(tx);
      } catch (e) {
        all.clear();
        for (const [k, s] of snapshot) all.set(k, s);
        throw e;
      }
    },
    async read(seriesKey): Promise<Ledger | null> {
      const s = all.get(seriesKey);
      if (!s) return null;
      return canonical({
        seriesKey: s.key,
        title: s.title,
        gaps: s.gaps,
        groups: [...s.groups.values()].filter((g) => g.seenAt >= s.importedAt).map(({ seenAt: _s, ...g }) => g),
        nuclei: [...s.nuclei.values()].filter((n) => n.seenAt >= s.importedAt).map(({ seenAt: _s, ...n }) => n),
        placements: [...s.placements.values()].filter((p) => p.seenAt >= s.importedAt).map(({ seenAt: _s, ...p }) => p),
        relations: [...s.relations.values()].filter((r) => r.seenAt >= s.importedAt).map(({ seenAt: _s, ...r }) => r),
      });
    },
    counts() {
      const n = { series: all.size, groups: 0, nuclei: 0, placements: 0, relations: 0 };
      for (const s of all.values()) {
        n.groups += s.groups.size;
        n.nuclei += s.nuclei.size;
        n.placements += s.placements.size;
        n.relations += s.relations.size;
      }
      return n;
    },
  };
}
