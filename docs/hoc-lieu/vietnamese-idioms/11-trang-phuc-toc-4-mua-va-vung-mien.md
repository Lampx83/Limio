# 11 · Trang phục và kiểu tóc phong phú cho cả năm (thầy Lâm 07/12/2026)

Thầy dặn: sách đi hết bốn mùa, qua nhiều vùng miền và lễ hội, nên trang phục phải phong phú; tóc cũng có vài kiểu. **Chốt sau cùng (07/12): một kiểu tóc và một bộ đồ cho cả một Book; sang Book khác thì đổi** (thay cho «một phim một kiểu»).

## Luật
1. **Một Book = một bộ đồ + một kiểu tóc** cho mỗi nhân vật, giữ nguyên mọi phim, khung và tranh của Book đó, kể cả phụ kiện. Book khác thì đổi. Book 1: Bống bím một bên + áo len mỏng vàng chanh; Bà Tư áo khoác ấm suốt Book (lên Hà Nội mùa đông).
2. **Giữ nhận diện:** cùng khuôn mặt, cùng tóc đen, mỗi người một màu chủ đạo (Bống vàng chanh, ông Bách xám xanh, bà Tư xanh ngọc, Chú Út xanh navy, bố Quân chàm, mẹ Thảo xanh rêu, bác Tám tím).
3. **Ở nhà không mặc nóng:** áo len chỉ được mỏng, nhà không có sưởi nhưng cũng không mặc phao trong nhà (thầy 07/12). Ra ngoài mới thêm khoác ngoài.
4. **Áo dài là lễ phục:** Tết, khai giảng, đám cưới, chụp ảnh gia đình; không mặc đi chợ ngày thường.
5. **Phụ kiện trơn:** không cá, không con vật trên tóc hay túi; không chữ.
6. Mục chưa có nguồn ghi **chưa xác minh** trong từ điển, chỉ dùng sau khi tra ảnh tham khảo.

## Kiểu tóc của Bống (`../vietnamese-idioms/toc.json` ở thư mục tập lệnh)
Kiểu gốc trên bản vẽ nhân vật là **bím tóc dài một bên vai**. Tám kiểu: bím một bên, đuôi ngựa thấp, đuôi ngựa cao, hai bím thấp, nửa buộc nửa xoã (kẹp trơn), xoã với băng đô kem, búi thấp (áo dài, lễ), bím vòng quanh đầu (lễ hội). Các kiểu này đều thường gặp ở nữ sinh Việt Nam theo các bài tạp chí đời sống ([FPT Shop](https://fptshop.com.vn/tin-tuc/dien-may/toc-ao-dai-162684) là một nguồn, nặng tính thương mại). `bong_theo_book` gán kiểu cho từng Book (Book 1: `bim_ben`); lệnh vẽ (`vi_media.py`, biến `BOOK`) thay đúng đoạn tóc theo Book.

## Nguồn đã tra cho trang phục (07/12/2026)
- Áo tứ thân bốn vạt gắn với miền Bắc; áo bà ba rộng, khuy trước, không cổ, gắn với nông dân Tây Nam Bộ và cả sinh hoạt hằng ngày lẫn lễ hội; áo dài phổ biến từ Đàng Trong: [Wikipedia – Áo tứ thân](https://en.wikipedia.org/wiki/%C3%81o_t%E1%BB%A9_th%C3%A2n), [Wikipedia – Áo bà ba](https://www.wikipedia.org/wiki/%C3%81o_b%C3%A0_ba), [Vietnam Tourism](https://www.vietnamtourism.com/vi/trang-phuc-truyen-thong-viet-nam-nam-va-nu-cam-nang-du-lich-).
- Áo dài miền Bắc cổ cứng hơn, chất dày hơn; áo dài trắng thành đồng phục nữ sinh nhiều nơi: Vietnam Tourism, [Giáo dục Việt Nam](https://giaoduc.net.vn/giao-duc-24h/chum-anh-ngam-ao-dai-nu-sinh-qua-thoi-gian-post85121.gd).
- Trung thu còn gọi là Tết trẻ em: [Nhân Dân](https://nhandan.vn/special/Tettrungthu_truyenthong_lich_su/index.html). Trang phục riêng của trẻ ở Trung thu: **chưa xác minh**.
- **Chưa tìm được nguồn:** khăn rằn, áo ngũ thân, trang phục lễ hội cụ thể, trang phục dân tộc thiểu số, phong tục cưới và ông Công ông Táo. Các mục này ghi `chua_xac_minh` trong từ điển.

## Từ điển
`tu-dien-trang-phuc-4-mua.json`: bộ đồ cho 4 mùa (xuân: Tết, mưa phùn nồm, hội xuân; hè: nóng ở Bắc, sông nước miền Nam, mưa chiều; thu: Trung thu, khai giảng, cưới, se lạnh; đông: ở nhà mỏng, ra ngoài lạnh, ông Công ông Táo) và ghi chú theo ba miền, khớp bảng 12 Book ở [10](10-lo-trinh-12-book.md).
