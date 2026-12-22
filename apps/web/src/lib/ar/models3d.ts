import models from "./models3d.json";
import { termKey, type ArCard } from "./cards";
import { frameUrls } from "./turntable";

/** Mô hình 3D thật, dựng bằng mã trong idiomModels.js (không có tệp lưới). */
export type ModelKey = "couch-potato" | "piece-of-cake" | "hit-the-nail" | "spilled-milk";

/** Một vòng quay dựng sẵn: `frames` khung hình trong `base` (public/ar/<khoá>/3d/…). */
export interface Turntable {
  base: string;
  frames: number;
  ext?: "webp" | "png";
}

/**
 * Một hình 3D của khoá. Có `model` thì vẽ 3D thật trên máy người xem; máy không vẽ được thì dùng vòng quay dựng sẵn, không có
 * nữa thì `poster` (ảnh chụp mô hình). Hình chỉ có vòng quay thì không có `model`.
 */
export interface Model3d extends Partial<Turntable> {
  id: string;
  term: string;
  meaning: string;
  model?: ModelKey;
  poster?: string;
}

/** Các hình 3D đã dựng cho một khoá. */
export const models3dOf = (slug: string): Model3d[] => (Object.hasOwn(models, slug) ? (models as Record<string, Model3d[]>)[slug]! : []);

/** Một hình 3D theo mã (`couch-potato`…), để mỗi hình có link riêng `/3d/<khoá>/<mã>`; không có thì `null`. */
export const model3dById = (slug: string, id: string): Model3d | null => models3dOf(slug).find((m) => m.id === id) ?? null;

/** Vòng quay dựng sẵn của hình (đường dẫn đã thêm tiền tố), không có thì `undefined`. */
export const turntableOf = (m: Model3d, prefix = ""): Turntable | undefined =>
  m.base && m.frames ? { base: `${prefix}${m.base}`, frames: m.frames, ...(m.ext ? { ext: m.ext } : {}) } : undefined;

/** Ảnh đại diện của hình: ảnh chụp mô hình, không có thì khung đầu của vòng quay. */
export function model3dImage(m: Model3d): string | undefined {
  const spin = turntableOf(m);
  return m.poster ?? (spin && frameUrls(spin.base, 1, spin.ext ?? "webp")[0]);
}

/** Gắn hình 3D vào thẻ có cùng tên thành ngữ (so khớp như tranh–thẻ); `prefix` là NEXT_PUBLIC_BASE_PATH. Không đổi thẻ gốc. */
export function with3d(cards: (ArCard | null)[], found: Model3d[], prefix = ""): (ArCard | null)[] {
  const byTerm = new Map(found.map((m) => [termKey(m.term), m]));
  return cards.map((card) => {
    const m = card && byTerm.get(termKey(card.term));
    if (!card || !m) return card;
    const spin = turntableOf(m, prefix);
    return { ...card, ...(m.model ? { model: m.model } : {}), ...(spin ? { spin } : {}) };
  });
}
