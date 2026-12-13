import { NextResponse } from "next/server";
import { findVisibleItemIdByTerm } from "@feedbackme/core-feedback";
import { prisma } from "@feedbackme/db";
import { findBook } from "@/lib/books";
import { readJson } from "@/lib/apiHelpers";
import { requireUserId } from "@/lib/session";
import { getUiLang } from "@/lib/i18n/server";
import { postOwnSentence } from "@/lib/ownSentenceApi";
import { GET as cardGet } from "../../../courses/[id]/flashcards/sentence/[itemId]/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Rosie trong sách lật (ô «Your own sentence»): sách chỉ biết tên thành ngữ, nên ở đây đổi tên → thẻ của khoá rồi đi đúng
 * đường «Câu của tôi» (docs/tieu-chi/cau-cua-toi.md): kiểm câu, sửa, lưu, phát `flashcard.sentence.checked` có toạ độ phản hồi,
 * trừ ví AI. Mọi điều kiện (ghi danh, nhóm đối chứng, độ dài câu, hạn mức) giữ nguyên như đường thẻ.
 */
const HEADERS = { "cache-control": "private, no-store" };
const TERM_MAX = 80;

type Params = { params: Promise<{ slug: string }> };

async function resolve(slug: string, term: unknown) {
  const userId = await requireUserId();
  if (!userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS }) };
  const book = findBook(slug);
  if (!book || typeof term !== "string" || !term.trim() || term.length > TERM_MAX) {
    return { error: NextResponse.json({ error: "validation_failed" }, { status: 400, headers: HEADERS }) };
  }
  const course = await prisma.course.findUnique({ where: { slug: book.courseSlug }, select: { id: true } });
  const itemId = course ? await findVisibleItemIdByTerm(userId, course.id, term, new Date()) : null;
  if (!course || !itemId) return { error: NextResponse.json({ error: "card_not_in_deck" }, { status: 404, headers: HEADERS }) };
  return { userId, courseId: course.id, itemId, feedbackLanguage: book.feedbackLanguage };
}

/** Câu đã gửi trước cho thành ngữ `?term=` (Rosie nhắc lại lời nhận xét khi mở lại trang). */
export async function GET(req: Request, props: Params) {
  const params = await props.params;
  const found = await resolve(params.slug, new URL(req.url).searchParams.get("term"));
  if (found.error) return found.error;
  return cardGet(req, { params: Promise.resolve({ id: found.courseId, itemId: found.itemId }) });
}

/** Gửi `{ term, sentence }` để Rosie đọc và nhận xét. */
export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const body = (await readJson(req)) as { term?: unknown; sentence?: unknown } | null;
  const found = await resolve(params.slug, body?.term);
  if (found.error) return found.error;
  // Sách có tiếng riêng (English Idioms: luôn tiếng Anh) thì không theo tiếng giao diện limio.vn.
  const feedbackLanguage = found.feedbackLanguage ?? ((await getUiLang()) === "vi" ? "vi" : "en");
  return postOwnSentence({ userId: found.userId, courseId: found.courseId, itemId: found.itemId, sentence: body?.sentence, feedbackLanguage });
}
