import { unstable_cache } from "next/cache";
import { prisma } from "@feedbackme/db";

/**
 * Khoá giới thiệu ở trang chủ và chân trang. Số liệu Search Console tháng 12/2026: trang chủ là trang mạnh nhất nhưng không dẫn tới khoá nào,
 * nên Google chưa ghé 34 trang khoá. Mỗi máy chủ (limio.vn, HUST) có bộ khoá riêng: chỉ khoá đang mở trên máy đó mới hiện.
 */
export type HomeCourse = { slug: string; href: string; title: string; desc: string; image: string | null };

/** `slug` là khoá phải đang mở thì thẻ mới hiện; `image` bỏ trống thì lấy ảnh bìa của khoá. */
export const HOME_COURSES: (Omit<HomeCourse, "image"> & { image?: string })[] = [
  {
    slug: "english-idioms",
    href: "/english-idioms",
    title: "English Idioms",
    desc: "Hơn 1.000 thành ngữ tiếng Anh: nghĩa, ví dụ, phát âm và chuyện nguồn gốc. Đọc được ngay, không cần tài khoản.",
    image: "/brand/idioms/book1-cover-v2.jpg",
  },
  {
    slug: "hsk-1-goc",
    href: "/hsk",
    title: "Tiếng Trung HSK 3.0",
    desc: "Từ cấp 1 đến cấp 9, mỗi cấp học qua một câu chuyện nối tiếp.",
  },
  {
    slug: "vietnamese-idioms",
    href: "/vietnamese-idioms",
    title: "Vietnamese Idioms",
    desc: "Thành ngữ và tục ngữ Việt Nam qua câu chuyện của một gia đình.",
    image: "/brand/vi-idioms/cover.jpg",
  },
  {
    slug: "fundamental-of-machine-learning",
    href: "/catalog/fundamental-of-machine-learning",
    title: "Fundamental of Machine Learning",
    desc: "Học máy từ cơ bản: cây quyết định, rừng ngẫu nhiên, chuẩn hoá dữ liệu. Bài giảng tiếng Anh, mở công khai.",
  },
  {
    slug: "programming-for-data-science",
    href: "/catalog/programming-for-data-science",
    title: "Programming for Data Science",
    desc: "Lập trình Python cho khoa học dữ liệu. Bài giảng tiếng Anh, mở công khai.",
  },
  {
    slug: "mathematical-foundations-for-data-science",
    href: "/catalog/mathematical-foundations-for-data-science",
    title: "Mathematical Foundations for Data Science",
    desc: "Phần toán cần có trước khi học máy. Bài giảng tiếng Anh, mở công khai.",
  },
];

const readOpenCourses = unstable_cache(
  () => prisma.course.findMany({ where: { slug: { in: HOME_COURSES.map((c) => c.slug) }, status: "published" }, select: { slug: true, coverUrl: true } }),
  ["home-courses"],
  { revalidate: 3600 },
);

/** Lỗi DB thì trả danh sách rỗng: khối này không được làm hỏng trang chủ hay chân trang của mọi trang. */
export async function getHomeCourses(): Promise<HomeCourse[]> {
  try {
    const open = new Map((await readOpenCourses()).map((c) => [c.slug, c.coverUrl]));
    return HOME_COURSES.filter((c) => open.has(c.slug)).map((c) => ({ ...c, image: c.image ?? open.get(c.slug) ?? null }));
  } catch (err) {
    console.error("[homeCourses] không đọc được khoá:", err);
    return [];
  }
}
