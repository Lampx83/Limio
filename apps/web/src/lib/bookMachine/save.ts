import type { GroupTier, Ledger, LedgerGroup, LedgerNucleus, LedgerPlacement, LedgerRelation } from "./types";
import { assertValid } from "./validate";

/** Một lần ghi sổ cái, trong một transaction. Mỗi hàm là upsert theo khoá tự nhiên, không bao giờ xoá. */
export interface LedgerTx {
  ensureSeries(key: string, title: string, gaps: string[]): Promise<string>;
  /** hàng có trong `groups` được tạo hoặc cập nhật và đặt `seenAt` */
  syncGroups(seriesId: string, groups: LedgerGroup[], seenAt: Date): Promise<void>;
  syncNuclei(seriesId: string, nuclei: LedgerNucleus[], seenAt: Date): Promise<void>;
  syncPlacements(seriesId: string, placements: LedgerPlacement[]): Promise<void>;
  syncRelations(seriesId: string, relations: LedgerRelation[]): Promise<void>;
  /** số nhóm và hạt nhân của giáo trình có `seenAt` cũ hơn lần nhập này, tức là không còn trong nguồn */
  countStale(seriesId: string, seenAt: Date): Promise<{ groups: number; nuclei: number }>;
}

export interface LedgerStore {
  transaction<T>(fn: (tx: LedgerTx) => Promise<T>): Promise<T>;
  /** sổ cái đã lưu, dạng chuẩn (xem `canonical`); null khi giáo trình chưa được nhập */
  read(seriesKey: string): Promise<Ledger | null>;
}

export interface SaveReport {
  series: string;
  groups: number;
  nuclei: number;
  placements: number;
  relations: number;
  stale: { groups: number; nuclei: number };
}

const TIER_RANK: Record<GroupTier, number> = { collection: 0, book: 1, lesson: 2 };

/** Sắp sổ cái theo một thứ tự cố định để so sánh và hiển thị không phụ thuộc thứ tự nhập. */
export function canonical(ledger: Ledger): Ledger {
  const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return {
    ...ledger,
    groups: [...ledger.groups].sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || a.orderIndex - b.orderIndex || byText(a.code, b.code)),
    nuclei: [...ledger.nuclei].sort((a, b) => byText(a.key, b.key)),
    placements: [...ledger.placements].sort((a, b) => byText(a.lessonCode, b.lessonCode) || a.position - b.position),
    relations: [...ledger.relations].sort((a, b) => byText(a.kind, b.kind) || byText(a.fromCode, b.fromCode) || byText(a.toCode, b.toCode)),
  };
}

export async function saveLedger(store: LedgerStore, ledger: Ledger): Promise<SaveReport> {
  assertValid(ledger);
  const seenAt = new Date();
  return store.transaction(async (tx) => {
    const seriesId = await tx.ensureSeries(ledger.seriesKey, ledger.title, ledger.gaps);
    await tx.syncGroups(seriesId, ledger.groups, seenAt);
    await tx.syncNuclei(seriesId, ledger.nuclei, seenAt);
    await tx.syncPlacements(seriesId, ledger.placements);
    await tx.syncRelations(seriesId, ledger.relations);
    return {
      series: ledger.seriesKey,
      groups: ledger.groups.length,
      nuclei: ledger.nuclei.length,
      placements: ledger.placements.length,
      relations: ledger.relations.length,
      stale: await tx.countStale(seriesId, seenAt),
    };
  });
}

export async function loadLedger(store: LedgerStore, seriesKey: string): Promise<Ledger | null> {
  return store.read(seriesKey);
}
