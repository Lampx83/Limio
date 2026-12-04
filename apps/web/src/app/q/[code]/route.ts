import { BOOK_FALLBACK, bookLinkTarget } from "@/lib/bookLinks";

/**
 * Mã QR trong sách giấy. Chuyển hướng tạm thời (307) để đổi đích được về sau; Location để tương đối vì sau reverse
 * proxy `request.url` mang host nội bộ.
 */
export function GET(_request: Request, { params }: { params: { code: string } }) {
  return new Response(null, {
    status: 307,
    headers: { Location: bookLinkTarget(params.code) ?? BOOK_FALLBACK, "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" },
  });
}
