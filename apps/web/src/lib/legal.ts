/**
 * Hằng số cho trang pháp lý (điều khoản, bảo mật, hoàn tiền) và dòng chân trang.
 *
 * Các trang này là BẢN NHÁP do Claude soạn, chưa qua luật sư. `LEGAL_DRAFT = true` hiện
 * dải "đang chờ rà soát" ở đầu mỗi trang; đổi thành false chỉ sau khi luật sư xem xong.
 * Tên pháp nhân và email liên hệ chưa chốt (còn chờ quyết định pháp nhân bán), nên đọc từ env,
 * không bịa: thiếu thì trang chỉ dẫn người dùng về mục Góp ý trong ứng dụng.
 */
export const LEGAL_DRAFT = true;
export const LEGAL_UPDATED = "24/11/2026";
export const LEGAL_OPERATOR = process.env.NEXT_PUBLIC_LEGAL_OPERATOR?.trim() || "Limio";
export const LEGAL_EMAIL = process.env.NEXT_PUBLIC_LEGAL_EMAIL?.trim() || "";

/** Chính sách hoàn tiền đề xuất — số liệu là quyết định kinh doanh, chủ sản phẩm chỉnh tại đây. */
export const REFUND_WINDOW_DAYS = 7;
export const REFUND_MAX_PROGRESS_PCT = 20;

/** Tuổi tối thiểu tự đăng ký; dưới mức này cần cha mẹ/người giám hộ đồng ý (chọn mức bảo thủ). */
export const MIN_SELF_REGISTER_AGE = 16;

export const AI_NOTICE =
  "Một số hình minh hoạ, video và giọng đọc trong các khoá học của Limio được tạo bằng trí tuệ nhân tạo (AI). Nhân vật trong đó là nhân vật hư cấu.";

export const HSK_DISCLAIMER =
  "Limio là đơn vị độc lập, không liên kết với, không được tài trợ hay chứng nhận bởi CLEC/CTI. HSK là nhãn hiệu của chủ sở hữu tương ứng; Limio không cấp chứng chỉ HSK.";
