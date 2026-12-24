# Giao diện Giáng sinh

Theme theo mùa cho Limio: quả chanh đội mũ ông già Noel, tuyết rơi, tuyết đọng, cây thông. Chỉ là trang trí: không ghi dữ liệu học, không đổi bố cục hay chức năng.

## Tiêu chí

1. **Thời gian.** Khi cài đặt là "Tự động" (mặc định), theme bật từ 00:00 ngày 15/12 đến hết ngày 01/01 theo giờ Việt Nam, năm nào cũng vậy. Admin nền tảng đổi được ở `/admin/settings`, tab Chung: Tự động / Luôn bật / Tắt.
2. **Mũ.** Khi theme bật, mọi biểu tượng quả chanh (`LimeSliceIcon`) đội mũ, trừ biểu tượng đang xoay báo chờ. Theme tắt thì logo y như cũ. Chứng nhận và favicon không đổi.
3. **Tuyết và cây thông** chỉ hiện ở trang chủ, đăng nhập, đăng ký, danh mục, Đấu trường và các trang tổng quan (`isFestivePath`). Trang bài học, bài thi, trình chiếu, soạn bài không có.
4. **Màu.** Tông chủ đạo là đỏ. Thanh đầu trang màu đỏ rượu, chữ trắng, nút "Đăng nhập" và số thông báo vàng, ở mọi trang có thanh này; tuyết đọng thành ụ trắng ở chân thanh. Trong nội dung, nút chính đỏ thắm, liên kết và nhãn xanh thông; báo lỗi và nút xoá màu cam cháy để không lẫn với nút chính. Bảng màu trong nội dung chỉ áp cho các trang ở mục 3, vì trang bài học có màu nhấn riêng của khoá. Bảng thả xuống (chuông, lịch, tài khoản) giữ màu thường.
5. **Không cản thao tác.** Lớp tuyết không nhận chuột, nằm dưới menu của thanh đầu trang, không có trong bản in.
6. **Tắt được.** Bấm cây thông cạnh logo thì tuyết ngừng rơi, lựa chọn nhớ trên máy đó. Máy bật "giảm chuyển động" thì không có tuyết rơi và đèn không nháy. Tuyết tự ngừng rơi sau 15 giây (điện thoại 7 giây), đèn cây thông ngừng nháy sau 24 giây, để trang không phải vẽ lại mãi.
7. **Trang của space** (trường, dự án có thương hiệu riêng) không đổi giao diện.

## Mã nguồn

`lib/season.ts` (luật ngày và trang, có test), `components/xmas/*`, `app/xmas.css`, khoá `SiteSetting` `theme.xmas`.
