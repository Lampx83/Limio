# Vietnamese Idioms · Chủ đề tránh, chi tiết cần kiểm chứng, nguyên tắc kiểm duyệt

Bản nháp 06/12/2026. Đây là **hướng dẫn nội bộ của người soạn**, không phải ý kiến pháp lý. Em không phải luật sư; các dẫn chiếu pháp luật bên dưới lấy từ kết quả tìm kiếm ngày 06/12/2026, **em chưa đọc văn bản gốc**; trước khi in sách hay phát hành phim, người có chuyên môn (và nhà xuất bản đối tác) phải soát.

## A. Nguyên tắc kiểm duyệt cho cả bộ

1. **Mặc định tránh.** Nghi ngờ chủ đề nào là nhạy cảm thì không viết, không vẽ. Không cố «khéo léo vòng qua».
2. **Mọi thứ đi qua bốn cổng**, mỗi cổng ghi ai đã soát và ngày:
   1. soạn (Qwen/em): đối chiếu danh sách tránh bên dưới;
   2. soát tự động: bảng từ khoá cấm trong chữ, soát đầu người và chữ trong hình (`soat.py` của English Idioms đã đếm đầu người; thêm bảng từ khoá, xem [04](04-ke-hoach-tai-dung-cong-cu.md));
   3. **người bản ngữ** (không phải Qwen, không phải em) đọc toàn bộ chữ trước khi đưa lên prod;
   4. trước khi **in sách giấy**: nhà xuất bản đối tác thẩm định (xem phần D).
3. **Hồ sơ nguồn:** mỗi chi tiết văn hoá, lịch sử trong sách có một dòng ghi nguồn đã đọc và ngày; chi tiết không có nguồn thì không viết hoặc ghi «chưa xác minh». Em không bịa và Qwen **không được** viết nguồn gốc thành ngữ; ô nguồn gốc chỉ lấy từ tệp đã xác minh.
4. **Phản hồi:** có đường để người dùng báo sai (Feedback Hub đã có trên limio.vn), người nhận xử lý theo quy trình.

## B. Chủ đề, chi tiết **cần tránh** (không đưa vào truyện, cảnh, ví dụ, ảnh, bài hát)

| Nhóm | Không viết / không vẽ | Lý do |
|---|---|---|
| Chính trị, nhà nước | Đảng, nhà nước, chính quyền, lãnh tụ, anh hùng dân tộc, quân đội, công an, chiến tranh, lịch sử cách mạng, biểu tượng quốc gia (cờ, quốc huy, bản đồ), chủ quyền biển, đảo, biên giới | Dễ sai, dễ vi phạm; sách về lãnh tụ, lịch sử, chủ quyền phải qua thẩm định thêm theo bản tin tháng 8/2026 ([Tiền Phong](https://tienphong.vn/sach-ve-lanh-tu-lich-su-chu-quyen-se-qua-3-vong-kiem-soat-post1870506.html), **chưa đối chiếu luật gốc**) |
| Tên «Biển Đông» trong thành ngữ | Bản đầy đủ của «Dã tràng xe cát», «Thuận vợ thuận chồng, tát Biển Đông cũng cạn» | Tên biển gắn tranh chấp; dùng bản rút gọn hoặc bỏ cả thành ngữ |
| Tôn giáo, tín ngưỡng, mê tín | Cảnh cúng bái dạy như nghi lễ đúng; vàng mã; bói toán; tử vi; «thầy bói» | Phong tục Tết tả **trung tính, như thói quen gia đình**, không dạy, không khuyến khích; bàn thờ không xuất hiện trong cảnh chính |
| Dân tộc, vùng miền | Kỳ thị, chế giễu; mẫu «người Bắc/Nam thế nào»; từ gán như «Bắc kỳ», «Nam kỳ» | Khác biệt Bắc–Nam chỉ tả bằng từ vựng và món ăn, thái độ trìu mến, không ai «thắng» |
| Giới, tuổi, khuyết tật | Trọng nam khinh nữ; «chuột sa chĩnh gạo»; thành ngữ về người mù, điếc, câm, thọt | Tránh định kiến; xem bảng thành ngữ đã loại ở [02](02-ung-vien-30-thanh-ngu-book1.md) |
| Bạo lực, vũ khí, rượu, thuốc, cờ bạc, tình dục, tục tĩu | Mọi cảnh, lời, ví dụ | Sách và phim cho gia đình, có trẻ em |
| Động vật | Thịt chó, thành ngữ có cảnh giết con vật; cảnh hành hạ động vật | Nhạy cảm; Cốm là thành viên gia đình |
| Trẻ em | Cảnh nguy hiểm, trẻ ở một mình, trẻ làm việc nặng, quảng cáo đồ cho trẻ | Có quy định bảo vệ trẻ em; **chưa xác minh điều khoản** |
| Thương hiệu, người thật | Logo, tên quán nổi tiếng, tên ứng dụng giao hàng, người nổi tiếng, nhân vật hoạt hình có bản quyền | Nhãn hiệu, bản quyền; xem soát bản quyền ở `idiom-film-mau/ban-quyen-phong-cach-va-nhan-vat.md` |
| Phở | Nguồn gốc món phở, «phở nơi nào đúng chuẩn», «phở nào là chính gốc» | Nguồn gốc còn tranh luận, em chưa xác minh; cũng tránh tranh cãi vùng miền |
| Sức khỏe, tiền | Lời khuyên y tế, lãi suất, đầu tư | Ngoài phạm vi, dễ sai; các ví dụ về tiền chỉ ở mức đời thường (chi tiêu vừa phải) |
| Chữ trong hình | Mọi chữ giả, chữ sinh bằng mô hình ảnh | Mô hình hay sai dấu tiếng Việt; chữ chỉ chèn bằng lớp riêng và có người soát |

### Lưu ý riêng cho từng thành ngữ trong Book 1

- **Uống nước nhớ nguồn:** chỉ dùng ở bối cảnh gia đình, thầy cô, hàng xóm. Câu này hay đi với nội dung lịch sử, nhớ ơn (trong những bối cảnh chính trị, tưởng niệm). Book không dùng bối cảnh đó.
- **Một điều nhịn, chín điều lành:** thêm lưu ý «chuyện nhỏ giữa hai người ngang hàng»; không dùng khuyên người bị bắt nạt hay bị xâm hại im lặng; ví dụ của Qwen phải kiểm.
- **Gần mực thì đen, gần đèn thì rạng:** không dùng để kỳ thị một nhóm người, một vùng; chỉ dùng cho chọn bạn, thói quen.
- **Bán anh em xa, mua láng giềng gần:** «bán, mua» là cách nói ẩn dụ; cảnh nghĩa đen phải làm nhẹ (đồ vật, không hình ảnh buôn người).
- **Ăn cháo đá bát:** giọng chê nặng; ví dụ chỉ nói về hành vi, không gắn cho người thật.
- **Ăn không ngồi rồi, há miệng chờ sung:** chê nhẹ; chú Út là người tốt, không biếm họa thành lười biếng thường trực.

## C. Chi tiết văn hoá và lịch sử **cần kiểm chứng** trước khi viết hoặc in

Cột «Trạng thái» ghi mức em tự tin, **chưa tra tài liệu in**. «Cần người bản ngữ vùng ấy soát» nghĩa là một người sống ở nơi đó đọc và xác nhận.

| Chi tiết | Trạng thái | Việc cần làm |
|---|---|---|
| Từ Bắc–Nam: thìa/muỗng, bát/chén, lợn/heo, quả/trái, ngô/bắp, mẹ/má, vâng/dạ | Em chắc các cặp này là khác biệt từ vựng phổ biến | Người miền Nam soát; không viết «chỉ người miền X nói thế»; ghi là «thường gặp» |
| Bánh chưng (thường thấy ở miền Bắc) và bánh tét (thường thấy ở miền Nam, Trung) trong dịp Tết | Chắc mức chung; **cách phân bố chi tiết chưa xác minh** | Soát; dùng cách nói «nhiều nhà thường», không «luật» |
| Hoa đào (thường thấy ở miền Bắc), hoa mai vàng (miền Nam) ngày Tết; quất | Chắc mức chung | Như trên |
| Đào ở vùng ven Hà Nội và quất ở nơi khác (vùng cụ thể) | **Chưa xác minh** | Tra trước khi nhắc địa danh nào; mặc định chỉ viết «chợ hoa» |
| Phở có hay không rau sống, giá, tương, quẩy theo miền | **Chưa xác minh**; thói quen khác nhau theo quán, theo nhà | Không viết khái quát; chỉ để ông và bà Tư «thích khác nhau» |
| Ngày 23 tháng Chạp (cúng ông Công ông Táo, cá chép) | Em biết phong tục; chưa soát chi tiết | Nếu dùng chỉ như phong tục, một câu, không dạy nghi lễ |
| «Mừng tuổi» (nói ở miền Bắc) và «lì xì» (nói ở miền Nam) | Chắc mức chung | Người bản ngữ soát |
| Chợ hoa ở Hà Nội (tên chợ cụ thể, ngày họp) | **Chưa xác minh** | Không nêu tên chợ cho tới khi có nguồn |
| Hà Nội tháng Chạp lạnh, khoảng bao nhiêu độ | Biết là lạnh; **số cụ thể chưa xác minh** | Không viết con số |
| Tên ngõ, tên quán, tên người trong bible | Hư cấu | Tra trùng nhãn hiệu, tên thật gần giống (câu hỏi 6) |
| Cần Thơ, miền Tây: sông nước, chợ nổi, món | **Chưa xác minh, chưa dùng ở Book 1** (chỉ nhắc quê bà) | Làm Book 3 thì phải tra kỹ, người bản ngữ soát |
| Truyện Lý Bạch với bà cụ mài sắt | Là truyền thuyết; xem [02](02-ung-vien-30-thanh-ngu-book1.md) ghi chú 1 | Nếu dùng ghi rõ «truyền thuyết» |
| Thành ngữ «ếch ngồi đáy giếng» và Trang Tử | Mức chắc trung bình | Chỉ dùng câu «ý tương tự có trong sách Trang Tử» |

## D. Pháp lý cần biết trước khi phát hành (em chưa xác minh văn bản gốc)

| Việc | Điều em đọc được | Việc cần làm |
|---|---|---|
| **In sách giấy bán ra** | Hoạt động xuất bản ở Việt Nam đi qua nhà xuất bản được cấp phép; nhà xuất bản chịu trách nhiệm về nội dung và không được chuyển giao quyền quyết định nội dung cho đối tác liên kết; tác phẩm về lịch sử cách mạng, chủ quyền, an ninh, lãnh tụ phải thẩm định thêm. Theo kết quả tìm kiếm, luật sửa đổi được Quốc hội thông qua 24/08/2026 và có hiệu lực từ 01/03/2027 ([thuvienphapluat.vn](https://thuvienphapluat.vn/van-ban/EN/Thuong-mai/Law-17-2026-QH16-Amendments-to-Law-on-Publication/727809/tieng-anh.aspx), [znews](https://znews.vn/nhung-diem-moi-cua-luat-xuat-ban-sua-doi-post1678850.html)). **Số hiệu, ngày, điều khoản em chưa đối chiếu văn bản gốc** | Hỏi nhà xuất bản đối tác trước khi in (câu hỏi 9). Điều này ảnh hưởng cả tiến độ lẫn giá |
| **Phim, video trực tuyến** | Luật Điện ảnh 2022 hiệu lực từ 01/01/2023, danh mục nội dung cấm ở Điều 9 ([thuvienphapluat.vn](https://thuvienphapluat.vn/van-ban/van-hoa-xa-hoi/luat-dien-anh-2022-486445.aspx)); phim phổ biến trên không gian mạng có quy định riêng (phân loại, giấy phép). **Em chưa đọc điều khoản; chưa biết video ngắn minh hoạ bài học có thuộc diện «phim» phải phân loại không** | Hỏi chuyên môn; giữ phim ở mức minh hoạ bài học và quảng bá, không làm phim «phát hành» cho tới khi rõ |
| **Mạng xã hội, đăng nội dung** | Nghị định 147/2024/NĐ-CP, hiệu lực 25/12/2024: tài khoản xác thực số điện thoại; nhà cung cấp phải gỡ nội dung vi phạm theo khiếu nại ([KPMG](https://kpmg.com/vn/vi/home/phan-tich-chuyen-sau/2025/02/understanding-vietnam-new-internet-regulations.html)) | Kênh đăng phải do người có tài khoản hợp lệ ở Việt Nam quản lý |
| **Nội dung do AI tạo** | Một bài báo ([Viettimes](https://viettimes.vn/noi-dung-do-ai-tao-se-phai-gan-nhan-post204933.html)) nói nội dung do AI tạo sẽ phải gắn nhãn. **Em chưa đọc luật; chưa biết đối tượng, thời điểm, mức gắn nhãn** | Quy tắc hiện hành «**trong sách không chỗ nào nói là AI tạo**» có thể mâu thuẫn; thầy quyết (câu hỏi 8) |
| **Bản quyền, nhãn hiệu của bộ nhân vật** | Nhân vật hoạt hình được bảo hộ tự động; phần thuần AI sinh ở Mỹ không được bảo hộ (ghi chú tra 03/12/2026 ở `idiom-film-mau/ban-quyen-phong-cach-va-nhan-vat.md` trong checkout chính, không nằm trong git); nhãn hiệu cho tên và hình nhân vật phải đăng ký riêng. **Chưa xác minh quy định Việt Nam về tác phẩm có AI tham gia** | Tra nhãn hiệu trước khi bán quà lưu niệm; hỏi chuyên viên sở hữu trí tuệ |

## E. Danh sách soát cho mỗi bài (dùng khi duyệt)

- [ ] Không có từ trong bảng B (chính trị, tôn giáo, giới, bạo lực, thương hiệu…).
- [ ] Mỗi chi tiết văn hoá có nguồn hoặc nhãn «chưa xác minh» (bảng C).
- [ ] Không chữ trong hình; không logo.
- [ ] Nhân vật đúng tuổi, trang phục (hồ sơ ở [06](06-ho-so-nhan-vat.md)); tối đa 8 nhân vật có mặt.
- [ ] Không bịa nguồn gốc thành ngữ; ô nguồn gốc lấy từ tệp đã xác minh.
- [ ] Người bản ngữ đã đọc, ghi tên và ngày.
