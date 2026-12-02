# Mua token AI qua cổng SePay — tiêu chí nghiệm thu (29/11/2026)

Liên quan: `docs/tieu-chi/thanh-toan-sepay-pg.md` (cổng SePay PG, IPN, trang quay về), `docs/tieu-chi/goi-tai-khoan.md` (token hằng tháng theo gói). Trước đây mua token là **chuyển khoản + admin đối soát tay** (`/me/ai-tokens`, `/admin/ai-tokens`, bảng `AiTokenOrder`). Lần này thêm đường **cổng SePay**: trả xong là token tự cộng, không cần admin.

## Quyết định

- **Cổng SePay là đường chính** khi cổng đã cấu hình (`getSepayPgConfig() !== null`). Cổng chưa cấu hình mà thông tin chuyển khoản (`ai.bank.*`) có ⇒ giữ đường chuyển khoản cũ. Không có cả hai ⇒ cảnh báo như hiện nay.
- Đơn token vẫn ở bảng **`AiTokenOrder`** (không dùng `Order`: cấp token là việc của core-feedback, core-lms không được gọi sang). Thêm cột `provider` (`bank_transfer` mặc định | `sepay_pg`) và `gatewayTxnRef`.
- **Mã hoá đơn gửi SePay = `AiTokenOrder.code`** (`LM` + 6 ký tự, duy nhất). Đơn khoá học/gói dùng `LM` + 10 ký tự nên hai bảng không bao giờ trùng mã.
- Trang `/me/ai-tokens` vẫn do admin mở/khoá như cũ (`ai.tokens_page.locked`).
- Đơn qua cổng bị bỏ dở **không** tính vào giới hạn 3 đơn chờ (giới hạn đó chỉ để admin khỏi phải đối soát đơn rác chuyển khoản).

## AC1 — Tạo thanh toán

- **Given** người dùng đăng nhập, gói token đang bán, cổng đã cấu hình, **When** bấm "Thanh toán qua SePay (QR, thẻ)", **Then** tạo `AiTokenOrder` `pending`, `provider = sepay_pg`, chốt `tokens` và `priceVnd`, và trả `{ checkout: { orderId, url, fields } }` theo đúng khuôn ký của `buildSepayPgCheckout` (mã hoá đơn = `code`, số tiền = `priceVnd`, mô tả không dấu `Thanh toan token AI <số token>`). Trình duyệt POST form sang SePay.
- Gói không có/đã ẩn ⇒ 400 `package_not_found`/`package_inactive`; cổng chưa cấu hình ⇒ 503; chưa đăng nhập ⇒ 401; trang token đang khoá ⇒ 404.

## AC2 — IPN (đường duy nhất cộng token tự động)

- IPN `/api/webhooks/sepaypg` tìm mã hoá đơn ở `Order` trước; không thấy thì tìm `AiTokenOrder` `provider = sepay_pg`. Cách tin IPN giữ nguyên (khoá IPN khớp ⇒ tin thân; không thì hỏi lại API SePay, chỉ cộng khi `CAPTURED` và lấy số tiền từ API).
- **Given** số tiền bằng `priceVnd`, đơn `pending` (hoặc `cancelled` — tiền đã về thì vẫn cộng), **Then** trong một giao dịch: lật đơn sang `paid` (điều kiện trạng thái là chốt chống đua), `confirmedAt = now`, `gatewayTxnRef`, rồi `creditPurchasedTokens(userId, tokens, orderId)` (vốn idempotent theo orderId). Trả 200.
- Số tiền lệch, đơn lạ, đơn đã `paid` ⇒ không đổi gì, 200. IPN gửi lại ⇒ cộng một lần. Lỗi tạm thời ⇒ 500 để SePay gửi lại.

## AC3 — Trang quay về

- `success_url`/`error_url`/`cancel_url` ⇒ `/api/payments/sepaypg/return?tokenOrder=<id>&status=…` ⇒ chuyển `/me/ai-tokens?paid=1` hoặc `?cancelled=1`. Chỉ chuyển hướng, không đổi dữ liệu.
- `/me/ai-tokens?paid=1` ⇒ `.banner-success` "Limio đã nhận thanh toán. Token sẽ được cộng vào ví sau vài giây; nếu chưa thấy, bạn tải lại trang."; `?cancelled=1` ⇒ `.banner-info` "Thanh toán chưa hoàn tất. Bạn có thể thử lại bất cứ lúc nào." (trang này dùng cho cả học viên nên xưng "bạn" như chữ hiện có).

## AC4 — Admin và lịch sử

- `/admin/ai-tokens` hiện cột/nhãn hình thức ("Chuyển khoản" / "SePay"). Admin vẫn xác nhận tay được đơn SePay còn `pending` (khi tiền về mà IPN lỗi) — cộng vẫn một lần.
- Lịch sử đơn của người dùng ở `/me/ai-tokens` ghi hình thức.

## Ngoài phạm vi

Hoàn tiền qua API, email xác nhận mua token, giá khác VND.
