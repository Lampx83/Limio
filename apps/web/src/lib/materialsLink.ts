/** Lối vào học liệu của một khoá, hiện ở từng dòng trang «Khoá học». Hàm thuần, dùng được ở trình duyệt. */
export type MaterialProfile = { key: string; courses: string };

export function materialsHref(course: { id: string; slug: string }, profiles: MaterialProfile[], producing: string[]): string | null {
  if (producing.includes(course.id)) return `/admin/tao-khoa/${course.id}`;
  const profile = profiles.find((p) => {
    try {
      return new RegExp(p.courses).test(course.slug);
    } catch {
      return false; // mẫu khai trong database viết sai thì bỏ qua giáo trình đó
    }
  });
  return profile ? `/admin/tien-do-hoc-lieu?khoa=${profile.key}&xem=muc` : null;
}
