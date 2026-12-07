import models from "./models3d.json";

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
