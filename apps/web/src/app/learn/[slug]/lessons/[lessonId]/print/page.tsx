import type { Metadata } from "next";
import Link from "next/link";
import { blockToPlainLines } from "@/lib/langBlocks";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { getT, getUiLang } from "@/lib/i18n/server";
import { canEditCourse, isUserEnrolled } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getActiveRole } from "@/lib/active-role";
import SafeHtml from "@/components/SafeHtml";
import { plainToRichHtml } from "@/lib/richText";
import PrintTrigger from "@/components/lesson/PrintTrigger";

/**
 * Bản in của một bài học — để người học lưu thành PDF mang về.
 *
 * Không dựng PDF ở máy chủ: làm vậy phải nhét Chromium vào image (~300MB) và
 * bản PDF sẽ trôi khỏi nội dung mỗi lần giảng viên sửa bài. Trang này render
 * đúng nội dung đang có rồi để trình duyệt lo phần xuất file, nên bản tải về
 * luôn khớp với bản đang học.
 *
 * Quy tắc truy cập giống hệt trang học (`../page.tsx`): đã ghi danh, hoặc bài
 * cho xem thử, hoặc khoá công khai VÀ đã publish. Một trang in mở hơn trang
 * học là một đường vòng để lấy nội dung — nên hai nơi phải cùng một luật.
 */
/**
 * Tên tài liệu quyết định TÊN FILE mà trình duyệt gợi ý khi người dùng chọn
 * "Lưu thành PDF" — Chrome, Edge và Safari đều lấy từ <title>. Trước đây nó là
 * tên mặc định của ứng dụng, nên mọi bài tải về đều trùng tên và người học có
 * một thư mục toàn file giống hệt nhau.
 *
 * Bỏ ký tự "/" và ":" — macOS và Windows đều không cho chúng nằm trong tên file,
 * và trình duyệt sẽ tự thay bằng thứ gì đó xấu hơn nhiều.
 */
export async function generateMetadata(
  props: {
    params: Promise<{ slug: string; lessonId: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const tx = await getT();
  const lesson = await prisma.lesson.findUnique({
    where: { id: params.lessonId },
    select: { title: true, module: { select: { course: { select: { title: true, protectedMedia: true } } } } },
  });
  // Khoá bản quyền: không đưa tên bài vào <title> của trang bị chặn.
  if (!lesson || lesson.module.course.protectedMedia) return { title: tx("learn.print.metaTitle") };
  const clean = (v: string) => v.replace(/[/:\\?%*|"<>]/g, "-").trim();
  return { title: `${clean(lesson.title)} — ${clean(lesson.module.course.title)}` };
}

export const dynamic = "force-dynamic";

export default async function LessonPrintPage(
  props: {
    params: Promise<{ slug: string; lessonId: string }>;
    /** `gv=1`: bản in kèm ghi chú giảng viên, chỉ dựng cho người có quyền sửa khoá. */
    searchParams?: Promise<{ gv?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const tx = await getT();
  const lang = await getUiLang();
  const session = await auth();
  const userId = session?.user?.id ?? null;

  const lesson = await prisma.lesson.findUnique({
    where: { id: params.lessonId },
    include: {
      module: {
        include: {
          course: {
            select: {
              id: true,
              slug: true,
              title: true,
              status: true,
              publicAccess: true,
              priceCents: true,
              protectedMedia: true,
            },
          },
        },
      },
      // Cùng bộ lọc với trang bài học: khối bị ẩn là khối giảng viên CỐ Ý giấu
      // (đáp án, ghi chú riêng). Trang in trước đây lấy hết, nên bấm
      // "In / Lưu PDF" là thấy đúng những thứ vừa giấu.
      //
      // Ghi chú giảng viên lấy về hết ở đây rồi lọc bên dưới theo quyền: bản in
      // của giảng viên (?gv=1) có ghi chú để cầm lên bục, bản của học viên thì
      // không.
      contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" } },
    },
  });

  if (!lesson || lesson.module.course.slug !== params.slug) notFound();
  if (lesson.isHidden) notFound();

  const course = lesson.module.course;
  const publiclyReadable = course.publicAccess && course.status === "published";
  const enrolled = userId ? await isUserEnrolled(userId, course.id) : false;
  const printUrl = `/learn/${params.slug}/lessons/${params.lessonId}/print`;

  if (!enrolled) {
    if (!userId) {
      if (!publiclyReadable) redirect(`/signin?callbackUrl=${printUrl}`);
    } else if (!lesson.previewable && !publiclyReadable) {
      const paid = course.priceCents !== null && course.priceCents > 0;
      redirect(`/catalog/${params.slug}${paid ? "?paywall=1" : ""}`);
    }
  }

  // Khoá bật "Học liệu có bản quyền": không dựng bản in cho BẤT KỲ AI (kể cả người dạy, bài xem thử, ?gv=1)
  // và không tự gọi hộp thoại in. Đây là chỗ chặn chắc; chỉ ẩn nút thì vẫn gõ được địa chỉ.
  // docs/tieu-chi/chan-in-hoc-lieu-ban-quyen.md, AC1.
  if (course.protectedMedia) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="banner-warning">
          <h1 className="text-h3 font-semibold">{tx("learn.print.blockedTitle")}</h1>
          <p className="mt-2 text-body">{tx("learn.print.blockedBody")}</p>
        </div>
        <Link href={`/learn/${params.slug}/lessons/${params.lessonId}`} className="btn btn-primary btn-sm mt-6 inline-flex">
          {tx("learn.print.back")}
        </Link>
      </main>
    );
  }

  // Ghi chú chỉ đi vào bản in khi CẢ HAI đúng: người xem có quyền sửa khoá, và
  // họ chủ động xin bản có ghi chú. Thiếu một trong hai thì lọc sạch.
  const canEdit =
    userId && await getActiveRole(session?.user?.roles ?? []) !== "learner" ? await canEditCourse(userId, course.id) : false;
  const withNotes = canEdit && searchParams?.gv === "1";
  const printItems = lesson.contentItems.filter(
    // Bài nghe có đáp án và lời thoại trong payload: không bao giờ vào bản in.
    (c) => c.type !== "listening_lesson" && (c.type !== "teacher_note" || withNotes),
  );

  const printedAt = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "vi-VN", {
    dateStyle: "long",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 print:max-w-none print:px-0 print:py-0">
      <PrintTrigger backHref={`/learn/${params.slug}/lessons/${params.lessonId}`} />

      <header className="border-b border-token pb-4">
        <p className="text-meta text-muted">
          {course.title} · {lesson.module.title}
        </p>
        <h1 className="mt-2 text-h1 font-bold">{lesson.title}</h1>
        {lesson.description && (
          <SafeHtml
            html={plainToRichHtml(lesson.description)}
            className="prose prose-sm mt-2 max-w-none text-muted dark:prose-invert"
          />
        )}
      </header>

      {printItems.map((item) => {
        const payload = (item.payload ?? {}) as Record<string, unknown>;
        const html = typeof payload.html === "string" ? payload.html : null;
        if (html && item.type === "teacher_note") {
          // Trên giấy không có màu nền để phân biệt, nên ghi chú phải tự nói ra
          // nó là ghi chú — cầm nhầm tờ rồi đọc to lên lớp thì không rút lại được.
          return (
            <aside
              key={item.id}
              className="mt-6 border-l-4 border-accent-400 pl-4"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-accent-700">
                {tx("learn.print.teacherNote")}
              </p>
              <SafeHtml
                html={html}
                className="prose prose-sm mt-1 max-w-none dark:prose-invert"
              />
            </aside>
          );
        }
        if (html) {
          return (
            <SafeHtml
              key={item.id}
              html={html}
              className="prose prose-sm mt-6 max-w-none dark:prose-invert"
            />
          );
        }
        // Từ vựng và hội thoại in thành chữ (không nút nghe, không đường dẫn audio).
        const blockLines = blockToPlainLines(item.type, item.payload);
        if (blockLines.length > 0) {
          return (
            <div key={item.id} className="mt-6 space-y-1 text-body">
              {blockLines.map((line, i) => (
                <p key={i} className="whitespace-pre-wrap">
                  {line}
                </p>
              ))}
            </div>
          );
        }
        // Nội dung không in ra giấy được (video, nhúng, tệp): ghi lại đường dẫn
        // thay vì lặng lẽ bỏ qua, để bản in không thiếu mà người đọc không biết.
        const url =
          typeof payload.url === "string"
            ? payload.url
            : typeof payload.src === "string"
              ? payload.src
              : null;
        return (
          <p key={item.id} className="mt-6 text-body text-muted">
            [{item.type}] {typeof payload.title === "string" ? `${payload.title} — ` : ""}
            {url ?? tx("learn.print.systemOnly")}
          </p>
        );
      })}

      <footer className="mt-10 border-t border-token pt-4 text-meta text-muted">
        {tx("learn.print.footer", { course: course.title, lesson: lesson.title, date: printedAt })}
      </footer>
    </main>
  );
}
