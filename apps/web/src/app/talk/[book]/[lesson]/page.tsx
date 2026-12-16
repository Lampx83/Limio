import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { findVisibleCardsByTerms } from "@feedbackme/core-feedback";
import { canAccessProtectedMedia, enrollInCourse } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import TalkRoom from "@/components/talk/TalkRoom";
import { auth } from "@/lib/auth";
import { findBook } from "@/lib/books";
import { getPaymentEnabled } from "@/lib/site-settings";
import { findTalkRoom, talkRoomPath } from "@/lib/talkRooms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Speak with Rosie", robots: { index: false, follow: false } };

/**
 * Phòng nói với Rosie của một Lesson. Mã QR in trên sách giấy dẫn thẳng tới đây. Chưa đăng nhập: về trang đăng nhập rồi quay lại
 * đúng phòng. Đã đăng nhập mà chưa ghi danh khoá miễn phí: ghi danh luôn (như đọc sách lật); khoá thu phí/link mời: về trang khoá.
 */
export default async function TalkPage(props: { params: Promise<{ book: string; lesson: string }> }) {
  const params = await props.params;
  const def = findTalkRoom(params.book, params.lesson);
  const book = findBook(params.book);
  if (!def || !book) notFound();
  const course = await prisma.course.findUnique({ where: { slug: book.courseSlug }, select: { id: true, title: true } });
  if (!course) notFound();

  const here = talkRoomPath(def.book, def.lesson);
  const userId = (await auth())?.user?.id ?? null;
  if (!userId) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);
  if (!(await canAccessProtectedMedia(userId, [course.id]))) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    try {
      await enrollInCourse(userId, course.id, undefined, { skipPaymentCheck: !(await getPaymentEnabled()), baseUrl: host ? `${h.get("x-forwarded-proto") ?? "http"}://${host}` : "" });
    } catch (err) {
      if ((err as { code?: string })?.code !== "P2002") redirect(`/catalog/${book.courseSlug}`);
    }
    if (!(await canAccessProtectedMedia(userId, [course.id]))) redirect(`/catalog/${book.courseSlug}`);
  }

  const { cards } = await findVisibleCardsByTerms(userId, course.id, def.terms, new Date());
  const idioms = def.terms.map((term, i) => ({ term, meaning: cards[i]?.meaning ?? "" }));
  return <TalkRoom book={def.book} lesson={def.lesson} theme={def.theme} idioms={idioms} />;
}
