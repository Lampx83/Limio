import models from "./models3d.json";
import { termKey, type ArCard } from "./cards";

/** Một nhân vật 3D của thành ngữ, dựng sẵn thành `frames` khung hình quay một vòng trong `base` (public/ar/<khoá>/3d/…). */
export interface Model3d {
  id: string;
  term: string;
  meaning: string;
  base: string;
  frames: number;
  ext?: "webp" | "png";
}

/** Các nhân vật 3D đã dựng cho một khoá (công cụ dựng: scripts/content/english-idioms/ar3d/). */
export const models3dOf = (slug: string): Model3d[] => (Object.hasOwn(models, slug) ? (models as Record<string, Model3d[]>)[slug]! : []);

/** Một nhân vật 3D theo mã (`couch-potato`…), để mỗi nhân vật có link riêng `/3d/<khoá>/<mã>`; không có thì `null`. */
export const model3dById = (slug: string, id: string): Model3d | null => models3dOf(slug).find((m) => m.id === id) ?? null;

/** Gắn nhân vật 3D vào thẻ có cùng tên thành ngữ (so khớp như tranh–thẻ); `base` là tiền tố đường dẫn (NEXT_PUBLIC_BASE_PATH). Không đổi thẻ gốc. */
export function withSpin(cards: (ArCard | null)[], found: Model3d[], base = ""): (ArCard | null)[] {
  const byTerm = new Map(found.map((m) => [termKey(m.term), m]));
  return cards.map((card) => {
    const m = card && byTerm.get(termKey(card.term));
    return card && m ? { ...card, spin: { base: `${base}${m.base}`, frames: m.frames, ...(m.ext ? { ext: m.ext } : {}) } } : card;
  });
}
