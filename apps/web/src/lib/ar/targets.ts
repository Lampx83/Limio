import targets from "./targets.json";
import type { ArTargetFile } from "./lessons";

/** Các tệp nhận diện đã dựng cho một khoá (dựng lại khi tranh đổi: scripts/content/english-idioms/ar/). */
export const arTargetsOf = (slug: string): ArTargetFile[] => (Object.hasOwn(targets, slug) ? (targets as Record<string, ArTargetFile[]>)[slug]! : []);
