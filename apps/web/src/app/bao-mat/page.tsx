import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { AI_NOTICE, MIN_SELF_REGISTER_AGE } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Chính sách bảo mật",
  description: "Limio thu thập, dùng và bảo vệ dữ liệu cá nhân của học viên thế nào; quyền của bạn và quy định với học viên dưới 16 tuổi.",
  path: "/bao-mat",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Chính sách bảo mật">
      <p>
        Chính sách này giải thích Limio thu thập và sử dụng dữ liệu cá nhân của bạn ra sao, theo pháp luật Việt Nam về bảo vệ dữ liệu cá nhân.
      </p>

      <h2>1. Dữ liệu chúng tôi thu thập</h2>
      <ul>
        <li><strong>Tài khoản:</strong> tên hiển thị, email, ảnh đại diện (nếu có), phương thức đăng nhập (email hoặc Google).</li>
        <li><strong>Hoạt động học:</strong> bài đã xem, câu trả lời, điểm, thời gian học, điểm kinh nghiệm, huy hiệu.</li>
        <li>
          <strong>Hồ sơ năng lực học:</strong> mức thành thạo từng kỹ năng và các lỗi hiểu sai hệ thống nhận ra từ bài làm của bạn. Đây là dữ liệu
          chúng tôi coi là nhạy cảm và chỉ dùng để cá nhân hoá việc học.
        </li>
        <li><strong>Thanh toán:</strong> thông tin giao dịch do cổng thanh toán xử lý; Limio không lưu số thẻ.</li>
        <li><strong>Kỹ thuật:</strong> loại thiết bị, trình duyệt, lỗi và thống kê sử dụng (ẩn danh khi có thể).</li>
      </ul>

      <h2>2. Mục đích sử dụng</h2>
      <ul>
        <li>Cung cấp khoá học, ghi nhận tiến độ, chấm bài và đưa ra nhận xét, gợi ý học phù hợp.</li>
        <li>Xử lý thanh toán, hỗ trợ, thông báo về tài khoản và khoá học.</li>
        <li>Giữ an toàn hệ thống, chống gian lận; cải thiện chất lượng nội dung.</li>
      </ul>
      <p>Chúng tôi không bán dữ liệu cá nhân của bạn.</p>

      <h2>3. Chia sẻ dữ liệu</h2>
      <p>
        Chúng tôi chỉ chia sẻ với bên xử lý cần thiết để vận hành dịch vụ (lưu trữ và máy chủ, gửi email, thanh toán, theo dõi lỗi và thống kê sử dụng)
        hoặc khi pháp luật yêu cầu. Nhận xét cá nhân hoá có thể được tạo với sự hỗ trợ của dịch vụ AI; khi đó chỉ gửi phần dữ liệu cần thiết cho việc đó.
      </p>
      <p>{AI_NOTICE}</p>

      <h2>4. Bảng xếp hạng và hiển thị</h2>
      <p>
        Tên hiển thị không bắt buộc là tên thật. Bạn có thể ẩn mình khỏi bảng xếp hạng trong phần cài đặt tài khoản.
      </p>

      <h2>5. Thời gian lưu trữ</h2>
      <p>
        Chúng tôi lưu dữ liệu trong thời gian tài khoản còn hoạt động và thêm khoảng thời gian cần thiết theo quy định (ví dụ chứng từ thanh toán).
        Khi bạn yêu cầu xoá tài khoản, dữ liệu cá nhân được xoá hoặc ẩn danh, trừ phần pháp luật yêu cầu giữ lại.
      </p>

      <h2>6. Quyền của bạn</h2>
      <p>
        Bạn có quyền được biết, truy cập, chỉnh sửa, xuất, hạn chế, phản đối xử lý, rút lại sự đồng ý và yêu cầu xoá dữ liệu cá nhân của mình.
        Hãy liên hệ qua mục Liên hệ bên dưới; chúng tôi phản hồi trong thời hạn pháp luật quy định.
      </p>

      <h2>7. Học viên dưới {MIN_SELF_REGISTER_AGE} tuổi</h2>
      <ul>
        <li>
          Người dưới {MIN_SELF_REGISTER_AGE} tuổi chỉ nên dùng Limio khi có cha mẹ hoặc người giám hộ đăng ký hoặc đồng ý rõ ràng cho việc thu thập,
          xử lý dữ liệu của em.
        </li>
        <li>Chúng tôi không dùng dữ liệu của trẻ em cho quảng cáo theo hồ sơ và không bán dữ liệu đó.</li>
        <li>Cha mẹ hoặc người giám hộ có thể yêu cầu xem, xuất hoặc xoá dữ liệu của em bất cứ lúc nào.</li>
      </ul>

      <h2>8. Bảo mật</h2>
      <p>
        Dữ liệu được mã hoá khi truyền, phân quyền truy cập và ghi nhật ký thay đổi vai trò. Không hệ thống nào an toàn tuyệt đối;
        nếu xảy ra sự cố ảnh hưởng đến bạn, chúng tôi sẽ thông báo theo quy định.
      </p>

      <h2>9. Cookie và thống kê</h2>
      <p>
        Chúng tôi dùng cookie cần thiết cho đăng nhập và phiên làm việc, cùng công cụ thống kê sử dụng để cải thiện sản phẩm.
        Điều khoản chung xem tại <Link href="/dieu-khoan" className="link">Điều khoản sử dụng</Link>.
      </p>

      <h2>10. Thay đổi</h2>
      <p>Khi chính sách thay đổi đáng kể, chúng tôi sẽ thông báo trên nền tảng trước khi áp dụng.</p>
    </LegalPage>
  );
}
