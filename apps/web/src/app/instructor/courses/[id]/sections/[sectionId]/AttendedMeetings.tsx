import Link from "next/link";
import type { QrAttendedMeeting } from "@feedbackme/core-lms";
import { formatTime, formatVN } from "@/lib/datetime";

/** Các buổi đã có điểm danh (hoặc buổi tự tạo cho điểm danh QR), mới nhất trước. */
export default function AttendedMeetings({ courseId, sectionId, meetings }: { courseId: string; sectionId: string; meetings: QrAttendedMeeting[] }) {
  if (meetings.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="buoi-diem-danh-heading">
      <h2 id="buoi-diem-danh-heading" className="text-h3">
        Buổi đã điểm danh
      </h2>
      <ul className="mt-3 divide-y divide-token overflow-hidden rounded-2xl border border-token bg-[rgb(var(--surface))]">
        {meetings.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
            <span className="font-semibold">{m.adhoc || !m.seq ? "Buổi điểm danh" : `Buổi ${m.seq}`}</span>
            <span>
              {formatVN(m.startsAt, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })} · {formatTime(m.startsAt)}
            </span>
            <span className="text-muted">{m.marked} người đã ghi</span>
            <span className="ml-auto flex gap-2">
              <Link href={`/instructor/courses/${courseId}/sections/${sectionId}/meetings/${m.id}`} className="btn-secondary btn-sm">
                Điểm danh
              </Link>
              {m.lastQrSessionId && (
                <Link href={`/instructor/qr-attendance/${m.lastQrSessionId}`} className="btn-secondary btn-sm">
                  Xem phiên QR
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
