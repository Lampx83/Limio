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
