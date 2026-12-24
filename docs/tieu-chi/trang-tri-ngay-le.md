# Trang trí các ngày lễ trong năm

Tết Nguyên đán, 8/3, Quốc khánh, Trung thu, 20/11. Noel có giao diện riêng, xem `giao-dien-giang-sinh.md`. Chỉ là trang trí: không ghi dữ liệu học, không đổi bố cục hay chức năng.

| Dịp | Bật | Hết ngày |
|---|---|---|
| Tết Nguyên đán | 7 ngày trước mùng 1 | mùng 7 |
| 8/3 | 04/03 | 08/03 |
| Quốc khánh | 29/08 | 02/09 |
| Trung thu | 7 ngày trước rằm tháng Tám | đúng rằm |
| 20/11 | 14/11 | 20/11 |

Cách bày riêng của Limio: chiếc xe đạp có hai bánh là lát chanh lăn ngang chân màn hình một lượt, mỗi dịp chở một thứ (cành đào và bánh chưng, hoa hồng, cờ Tổ quốc và hoa sen, đèn ông sao, sách và hoa cúc). Logo cài một bông hoa hoặc món nhỏ cùng dịp. Lát chanh treo ở góc trái mở tấm thiệp. Không treo dải ngang phía trên, không có hạt rơi.

## Tiêu chí

1. **Tự bật, tự tắt** theo ngày Việt Nam. Lịch âm có sẵn đến năm 2036; sau đó phải thêm vào bảng trong `le-hoi.js`.
2. **Trang được trang trí** đúng bằng danh sách `isFestivePath` của Noel. Trang học, thi, soạn bài, trình chiếu không tải tệp; đang ở trang chủ mà bấm sang trang học thì mọi thứ được gỡ. Trang của space không có.
3. **Không chồng với Noel:** `noel` không nằm trong `HOLIDAY_EVENTS`.
4. **Tắt được:** người xem bấm vật treo ở góc, chọn «Tắt trang trí»; máy đó nhớ đến hết dịp.
5. **Không che menu:** ngăn kéo menu, hộp thoại và menu thả xuống của thanh đầu trang luôn nằm trên hình trang trí.
6. **Giảm chuyển động:** máy bật tuỳ chọn này thì xe không chạy, chỉ còn vật treo và món trên logo.

Cài đặt «Giao diện Giáng sinh» ở `/admin/settings` chỉ điều khiển Noel, không tắt các dịp này.

## Mã nguồn

- `public/le-hoi.js`: tệp dùng chung cho nhiều hệ thống của Khoa, chép nguyên. Không sửa ở repo này; có lỗi thì sửa ở bản gốc rồi chép lại.
- `public/le-hoi-rieng.js`: hình và lời chúc của Limio. Sửa hình thì sửa ở đây.
- `components/holiday/HolidayDecor.tsx`, `lib/season.ts` (danh sách dịp và trang, có test), một luật CSS ở cuối `globals.css`.

Xem thử: thêm `?le=tet`, `?le=8-3`, `?le=2-9`, `?le=trung-thu` hoặc `?le=20-11` vào địa chỉ trang chủ.
