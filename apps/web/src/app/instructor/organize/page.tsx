import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { CalendarCheck, FlaskConical, Zap } from "lucide-react";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Trang chọn hình thức tổ chức.
 *
 * Chỉ ba thẻ, không danh sách: mỗi hình thức có trang riêng để TẠO MỚI / cấu
 * hình. Các lần đã tổ chức không hiện ở đây mà ở Lịch sử thi (chia tab theo
 * hình thức) — một việc, một chỗ.
 *
 * Ba hình thức khác nhau trên HAI trục độc lập, không phải một:
 *   mục đích (đo học sinh / đo câu hỏi) × quy mô (một buổi / nhiều ca)
 * Nên chúng nằm ở hai cột riêng — ExamPurpose và ExamSessionScale — thay vì
 * nhồi chung một enum.
 */
export default async function OrganizePage(
  props: {
    searchParams: Promise<{ examId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/signin?callbackUrl=/instructor/organize");

  const courseCount = await prisma.course.count({
    where: { instructors: { some: { userId: session.user.id } } },
  });

  // Đi từ một đề sang đây (nút "Tổ chức thi" ở danh sách đề) thì mang đề đó theo:
  // hiện tên đề, và các trang con chọn sẵn nó — giảng viên khỏi phải tìm lại.
  // Chỉ nhận đề thuộc khoá mình dạy; id lạ thì bỏ qua như không có.
  const examId = typeof searchParams.examId === "string" ? searchParams.examId : null;
  const exam = examId
    ? await prisma.exam.findFirst({
        where: { ownerContentItemId: null,
          id: examId,
          kind: "written",
          course: { instructors: { some: { userId: session.user.id } } },
        },
        select: { id: true, title: true, status: true, courseId: true },
      })
    : null;
  const q = exam ? `?examId=${exam.id}` : "";

  return (
    <main>
      <h1 className="text-2xl font-bold">Tổ chức thi</h1>
      <p className="mt-1 text-body text-faint">
        Vui lòng chọn hình thức tổ chức phù hợp với mục đích đánh giá. Hệ thống sẽ hướng dẫn các bước
        tiếp theo tương ứng với từng hình thức.
      </p>

      {exam && (
        <div className="mt-4 banner-info px-4 py-3 text-sm" data-testid="organize-exam-context">
          Đang tổ chức cho đề: <strong>{exam.title}</strong>.{" "}
          {exam.status === "published" ? (
            "Chọn hình thức bên dưới — đề này sẽ được chọn sẵn."
          ) : (
            <>
              Đề thi chưa được publish nên chưa thể mở thi.{" "}
              <Link
                href={`/instructor/courses/${exam.courseId}/exams/${exam.id}`}
                className="font-semibold underline"
              >
                Publish đề thi →
              </Link>
            </>
          )}
        </div>
      )}

      {courseCount === 0 ? (
        <div className="mt-6 banner-info px-4 py-3 text-sm">
          Cần là giảng viên của ít nhất một khoá học để tổ chức thi.{" "}
          <Link href="/instructor/courses/new" className="underline">
            Tạo khoá đầu tiên
          </Link>
          .
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <OptionCard
            href={`/instructor/organize/quick${q}`}
            icon={<Zap className="h-5 w-5" aria-hidden />}
            title="Link thi nhanh"
            blurb="Khảo sát, điểm danh, kiểm tra nhanh trên lớp."
            detail="Chọn đề thi, đặt thời lượng. Mở ngay, đóng khi bạn bấm."
            lead
          />
          <OptionCard
            href={`/instructor/organize/field-test${q}`}
            icon={<FlaskConical className="h-5 w-5" aria-hidden />}
            title="Thử nghiệm câu hỏi"
            blurb="Đo chất lượng câu trước khi kết nạp vào ngân hàng."
            detail="Có thể dùng câu hỏi chưa đưa vào ngân hàng. Đáp án không được hiển thị để giữ bí mật câu hỏi."
          />
          <OptionCard
            href={`/instructor/organize/formal${q}`}
            icon={<CalendarCheck className="h-5 w-5" aria-hidden />}
            title="Kỳ thi chính thức"
            blurb="Nhiều ca, nhiều phòng, có giám thị."
            detail="Chia ca, xếp phòng, cấp mã từng thí sinh, in phiếu."
          />
        </div>
      )}

      <p className="mt-4 text-caption text-faint">
        Nội dung câu hỏi soạn ở mục{" "}
        <Link href="/instructor/exams" className="underline">
          Đề thi
        </Link>
        ; trang này dùng để thiết lập thời gian, thời lượng và đối tượng dự thi.
      </p>
    </main>
  );
}

/**
 * Cả thẻ LÀ cái nút, không có nút con bên trong.
 *
 * Trước đây mỗi thẻ có thêm một <span> giả dạng nút ("Mở buổi thi", "Bắt
 * đầu"…). Nhưng cả thẻ vốn đã là <Link> tới cùng đường dẫn, nên cái nút đó
 * không đi đâu khác — nó chỉ làm người dùng tưởng phải nhắm trúng nó, trong
 * khi bấm chỗ nào trong thẻ cũng được. Ba lựa chọn giờ là ba nút to.
 */
function OptionCard({
  href,
  icon,
  title,
  blurb,
  detail,
  lead,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  blurb: string;
  detail: string;
  lead?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col rounded-xl border bg-white p-4 shadow-sm transition hover:shadow-md ${
        lead ? "border-brand-400" : "border-default"
      }`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
        {icon}
      </span>
      <h2 className="mt-3 flex items-center gap-1.5 text-base font-semibold">
        {title}
        {/* Mũi tên là dấu hiệu duy nhất còn lại rằng thẻ bấm được. Nó nhích
            khi rê chuột nên không cần viền nút để trông "bấm được". */}
        <span
          aria-hidden="true"
          className="text-faint transition-transform group-hover:translate-x-0.5"
        >
          →
        </span>
      </h2>
      <p className="mt-1 text-sm text-ink-2">{blurb}</p>
      <p className="mt-2 text-caption text-faint">{detail}</p>
    </Link>
  );
}
