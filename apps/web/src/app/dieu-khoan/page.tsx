import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { AI_NOTICE, HSK_DISCLAIMER, LEGAL_OPERATOR, MIN_SELF_REGISTER_AGE } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Điều khoản sử dụng",
  description: "Điều khoản sử dụng nền tảng học trực tuyến Limio: tài khoản, nội dung, nội dung do AI tạo, thanh toán và trách nhiệm.",
  path: "/dieu-khoan",
});

export default function TermsPage() {
  return (
    <LegalPage title="Điều khoản sử dụng">
      <p>
        Khi tạo tài khoản hoặc dùng Limio, bạn đồng ý với các điều khoản dưới đây. {LEGAL_OPERATOR} (“Limio”) là đơn vị vận hành nền
        tảng học trực tuyến Limio.
      </p>

      <h2>1. Tài khoản</h2>
      <ul>
        <li>Bạn cung cấp thông tin đúng và tự giữ bí mật mật khẩu; hoạt động dưới tài khoản của bạn do bạn chịu trách nhiệm.</li>
        <li>
          Người từ {MIN_SELF_REGISTER_AGE} tuổi trở lên được tự đăng ký. Người dưới {MIN_SELF_REGISTER_AGE} tuổi cần cha mẹ hoặc người giám hộ
          đăng ký, hoặc đồng ý rõ ràng, thay mặt mình (xem <Link href="/bao-mat" className="link">Chính sách bảo mật</Link>).
        </li>
        <li>Mỗi tài khoản dành cho một người. Không chia sẻ, bán lại hay cho thuê quyền truy cập khoá học đã mua.</li>
      </ul>

      <h2>2. Nội dung học và quyền sở hữu</h2>
      <ul>
        <li>Bài giảng, bài tập, hình ảnh, video, âm thanh và tài liệu trên Limio thuộc quyền của Limio hoặc bên cấp phép cho Limio.</li>
        <li>Bạn được học cá nhân, không thương mại. Không sao chép, tải hàng loạt, phát tán lại hay dùng nội dung để huấn luyện mô hình AI khi chưa có sự đồng ý bằng văn bản.</li>
        <li>Bài làm, câu trả lời bạn gửi vẫn là của bạn; bạn cho phép Limio dùng để chấm, đưa ra nhận xét và cải thiện chất lượng học.</li>
      </ul>

      <h2>3. Nội dung do AI tạo</h2>
      <p>{AI_NOTICE}</p>
      <p>
        Nhận xét cá nhân hoá và gợi ý học có thể do hệ thống tự động (gồm cả AI) tạo ra. Chúng hỗ trợ việc học và không thay thế giáo viên;
        hãy đối chiếu khi có nghi ngờ và báo cho chúng tôi nếu thấy nội dung sai.
      </p>

      <h2>4. Về HSK và kết quả học</h2>
      <p>{HSK_DISCLAIMER}</p>
      <p>
        Các khoá luyện HSK của Limio chỉ là học liệu tham khảo bám theo đại cương công bố. Chúng tôi không cam kết kết quả thi hay điểm số.
        Muốn thi HSK chính thức, bạn cần đăng ký tại điểm thi được uỷ quyền.
      </p>

      <h2>5. Thanh toán và hoàn tiền</h2>
      <p>
        Giá và quyền truy cập được ghi trên trang khoá học tại thời điểm mua. Điều kiện hoàn tiền xem tại{" "}
        <Link href="/hoan-tien" className="link">Chính sách hoàn tiền</Link>.
      </p>

      <h2>6. Hành vi không được phép</h2>
      <ul>
        <li>Gian lận điểm thưởng, thi hộ, dùng công cụ tự động để học hoặc làm bài thay.</li>
        <li>Đăng nội dung vi phạm pháp luật, xúc phạm người khác, quấy rối hoặc lộ thông tin cá nhân của người khác.</li>
        <li>Dò quét, tấn công hoặc cản trở hoạt động của hệ thống.</li>
      </ul>
      <p>Vi phạm có thể dẫn tới cảnh báo, khoá hoặc xoá tài khoản; trường hợp nghiêm trọng, chúng tôi có thể không hoàn tiền.</p>

      <h2>7. Giới hạn trách nhiệm</h2>
      <p>
        Limio được cung cấp “như hiện có”. Chúng tôi cố gắng vận hành ổn định nhưng không bảo đảm không gián đoạn hay không có sai sót.
        Trong phạm vi pháp luật cho phép, trách nhiệm của Limio với một học viên không vượt quá số tiền học viên đã trả cho khoá học liên quan.
      </p>

      <h2>8. Thay đổi và luật áp dụng</h2>
      <p>
        Chúng tôi có thể cập nhật điều khoản; thay đổi quan trọng sẽ được thông báo trên nền tảng. Điều khoản này tuân theo pháp luật Việt Nam;
        tranh chấp được ưu tiên thương lượng, nếu không được sẽ do toà án có thẩm quyền tại Việt Nam giải quyết.
      </p>
    </LegalPage>
  );
}
