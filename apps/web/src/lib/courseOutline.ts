/** Mục lục khoá cho trang công khai: bỏ chương ẩn và bài ẩn. */
export function visibleOutline<L extends { isHidden: boolean }, M extends { isHidden: boolean; lessons: L[] }>(modules: M[]): M[] {
  return modules.filter((m) => !m.isHidden).map((m) => ({ ...m, lessons: m.lessons.filter((l) => !l.isHidden) }));
}
