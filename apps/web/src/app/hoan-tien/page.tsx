import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { REFUND_MAX_PROGRESS_PCT, REFUND_WINDOW_DAYS } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Chính sách hoàn tiền",
  description: `Điều kiện hoàn tiền khoá học Limio: trong ${REFUND_WINDOW_DAYS} ngày và học chưa quá ${REFUND_MAX_PROGRESS_PCT}% nội dung.`,
  path: "/hoan-tien",
});

export default function RefundPage() {
  return (
    <LegalPage title="Chính sách hoàn tiền">
      <p>Chúng tôi muốn bạn học thử rồi mới yên tâm trả tiền. Với khoá học trả phí, bạn được hoàn tiền khi đủ cả hai điều kiện sau:</p>
      <ul>
        <li>Yêu cầu gửi trong vòng <strong>{REFUND_WINDOW_DAYS} ngày</strong> kể từ ngày thanh toán thành công.</li>
        <li>Bạn đã hoàn thành <strong>không quá {REFUND_MAX_PROGRESS_PCT}%</strong> bài học của khoá đó.</li>
      </ul>

      <h2>Cách yêu cầu</h2>
      <p>
        Gửi yêu cầu qua mục “Góp ý” trong menu của ứng dụng hoặc email ở phần Liên hệ, nêu email tài khoản, tên khoá học và thời điểm thanh toán.
        Chúng tôi phản hồi trong vòng 3 ngày làm việc.
      </p>

      <h2>Hoàn bằng cách nào</h2>
      <p>
        Tiền được hoàn về đúng phương thức bạn đã dùng để thanh toán; thời gian tiền về tuỳ ngân hàng hoặc cổng thanh toán (thường 5–15 ngày làm việc).
        Sau khi hoàn tiền, quyền truy cập khoá học đó sẽ được thu hồi.
      </p>

      <h2>Trường hợp không hoàn</h2>
      <ul>
        <li>Quá thời hạn hoặc đã học vượt mức nêu trên, trừ khi lỗi kỹ thuật của Limio khiến bạn không học được.</li>
        <li>Tài khoản bị khoá do vi phạm <Link href="/dieu-khoan" className="link">Điều khoản sử dụng</Link> (như chia sẻ tài khoản, sao chép nội dung hàng loạt).</li>
      </ul>

      <h2>Khoá học bị lỗi hoặc ngừng cung cấp</h2>
      <p>Nếu Limio ngừng cung cấp một khoá bạn đã mua trong thời gian truy cập đã cam kết, chúng tôi hoàn lại phần chưa sử dụng.</p>
      <p>Quyền lợi theo pháp luật về bảo vệ người tiêu dùng của bạn không bị ảnh hưởng bởi chính sách này.</p>
    </LegalPage>
  );
}
