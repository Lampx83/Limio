import { auth } from "@/lib/auth";
import { BOOK_FALLBACK, bookLinkTarget } from "@/lib/bookLinks";

/**
 * Mã QR trong sách giấy. Chuyển hướng tạm thời (307) để đổi đích được về sau; Location để tương đối vì sau reverse
 * proxy `request.url` mang host nội bộ.
 *
 * Bài học cần đăng nhập. Phải dẫn qua trang đăng nhập NGAY TỪ ĐÂY: để trang bài tự đá về đăng nhập thì mất `?tab`,
 * và phần `#mục` không bao giờ tới được máy chủ.
 */
export async function GET(_request: Request, props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  const target = bookLinkTarget(params.code) ?? BOOK_FALLBACK;
  const needsSignIn = target.startsWith("/learn/") && !(await auth())?.user?.id;
  return new Response(null, {
    status: 307,
    headers: {
      Location: needsSignIn ? `/signin?callbackUrl=${encodeURIComponent(target)}` : target,
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
    },
  });
}
