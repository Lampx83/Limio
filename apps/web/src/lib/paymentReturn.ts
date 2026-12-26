/**
 * Đích sau khi mua trọn bộ thành công: "Khoá học của tôi", nơi hiện đủ các khoá vừa mở. MỘT nơi cho mọi cổng — trước đây
 * ba chỗ tự ghi `/me?paid=1`, một trang không tồn tại, nên người vừa trả tiền gặp 404.
 */
export const BUNDLE_PAID_PATH = "/me/enrollments?paid=1";
