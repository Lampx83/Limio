import Link from "next/link";

export interface UnassignedAttendance {
  sectionId: string;
  unassigned: number;
  hasData: boolean;
  hasOtherSections: boolean;
}

/**
 * Học viên chưa được xếp lớp ở mục "Lớp học". Lớp mặc định bị ẩn khỏi danh sách có chủ ý, nhưng người nằm trong đó
 * phải nhìn thấy được: họ ghi danh qua link khoá chứ không qua link lớp. Đây cũng là lối vào điểm danh QR của họ,
 * và của cả khoá khi khoá chưa chia lớp.
 */
export default function UnassignedAttendanceNotice({
  courseId,
  unassigned,
  entry,
}: {
  courseId: string;
  unassigned: number;
  entry: UnassignedAttendance | null;
}) {
  const viewHref = `/instructor/courses/${courseId}/diem-danh-chua-xep-lop`;
  if (unassigned === 0) {
    if (!entry?.hasData) return null;
    return (
      <p className="mb-4 text-sm text-muted">
        {entry.hasOtherSections ? "Nhóm chưa xếp lớp" : "Cả khoá"} đã có điểm danh.{" "}
        <Link href={viewHref} className="font-medium text-brand-600 hover:underline">
          Xem điểm danh
        </Link>
      </p>
    );
  }
  const wholeCourse = entry !== null && !entry.hasOtherSections;
  return (
    <div className="banner-info mb-4 block rounded-xl px-4 py-3 text-sm">
      <p className="font-medium">{wholeCourse ? `Khoá chưa chia lớp · ${unassigned} học viên` : `${unassigned} học viên chưa được xếp lớp`}</p>
      <p className="mt-0.5 text-xs">
        {wholeCourse
          ? "Điểm danh cho cả khoá bằng mã QR, hoặc tạo lớp bên dưới."
          : "Họ ghi danh bằng link giới thiệu khoá học thay vì link lớp. Mở một lớp bất kỳ bên dưới rồi dùng nút chuyển lớp để xếp họ vào — hoặc gửi lại link lớp cho họ tự chuyển."}
      </p>
      {entry && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href={`/instructor/courses/${courseId}/sections/${entry.sectionId}/qr`} className="btn-primary btn-sm">
            Điểm danh QR
          </Link>
          {entry.hasData && (
            <Link href={viewHref} className="btn-secondary btn-sm">
              Xem điểm danh
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
