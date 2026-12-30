# Khoá A2 Listening Practice: thiết kế

> 29/12/2026. Bản chờ duyệt, chưa viết mã. Nguồn: thư mục `~/Documents/Claude/Projects/A2 Listening Practice` (bài giảng giai đoạn 1, checklist Pre, phiếu phản ánh Post, 60 tệp âm thanh cho Bài 1–10).
> Ký hiệu: **[Thầy/cô chốt]** là điều người yêu cầu đã nói; **[Đề xuất]** là lựa chọn của người viết, sửa được.

## 1. Mục đích

Khoá nghe tiếng Anh đưa sinh viên từ A1 lên A2 theo chu trình siêu nhận thức: chuẩn bị, nghe, nhìn lại, rồi điều chỉnh cách nghe ở bài sau. Giá trị riêng của khoá là mỗi sinh viên nhận **chiến lược nghe hợp với mình** sau từng bài, không chỉ biết đúng hay sai.

**[Thầy/cô chốt]**
- 48 bài, mỗi bài 50 phút: Pre 5, While 35, Post 10. Tệp hiện có là giai đoạn 1 (Bài 1–12).
- Mỗi bài đủ ba giai đoạn; sinh viên điền checklist Pre và phiếu Post; hệ thống dựa vào hai phiếu để phản hồi và gợi ý chiến lược.
- Phản hồi theo cách **quy tắc kết hợp AI**.

**Mục tiêu đợt 1**
- Bài 1 chạy trọn vẹn trên máy phát triển để duyệt, sau đó Bài 2–10 (các bài đã có đủ nội dung và âm thanh).
- Khối checklist và bộ gợi ý dùng lại được cho cả 48 bài mà không phải viết thêm mã.

**Không làm ở đợt 1**
- Soạn nội dung hay thu âm cho Bài 11–48 (Bài 11–12 trong tài liệu mới có khung).
- Chấm phát âm phần shadowing.
- Trang tổng hợp phiếu cho giảng viên: **đã bổ sung 30/12/2026**, xem mục 9.
- Đưa lên máy chủ thật: chỉ làm khi người yêu cầu nói rõ.

**Thất bại dù chạy đúng kỹ thuật, nếu:** gợi ý chung chung đến mức ai cũng nhận như nhau; phiếu dài làm sinh viên tick cho xong; sinh viên mở lời thoại trước khi nghe.

## 2. Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| A. Chỉ quy tắc | Ổn định, không tốn phí AI | Lời lặp lại qua 48 bài |
| **B. Quy tắc chọn chiến lược, AI viết lời (đã chọn)** | Chiến lược luôn nằm trong danh sách đã duyệt; lời bám vào phiếu từng người | Phải giữ bảng quy tắc; tốn ít phí AI |
| C. AI làm toàn bộ | Làm nhanh, gần prompt trong tài liệu | Khó kiểm soát, cùng phiếu có thể ra gợi ý khác nhau |

Chọn B vì chiến lược là phần sư phạm cần giảng viên duyệt, còn câu chữ là phần AI làm tốt.

## 3. Một bài học

Mỗi bài trong tài liệu là một bài học trên Limio; mỗi giai đoạn 12 bài là một chương. Khoá là khoá ngoại ngữ (tiếng Anh), để bản Nháp. Lời hướng dẫn bài tập giữ tiếng Anh như tài liệu; checklist và phản hồi bằng tiếng Việt.

```
PRE (5')    Ảnh · từ khoá có nghe phát âm · câu hỏi gợi mở
            [Bài trước bạn định thử: … · Limio gợi ý: …]   (từ Bài 2)
            CHECKLIST PRE  → Bắt đầu nghe
WHILE (35') Hội thoại 1 … 6, mỗi hội thoại một khối:
              1 Nghe và điền form → Kiểm tra (chỉ báo ô đúng, ô sai)
                → nghe lại chỗ sai, sửa → Kiểm tra lại → hiện đáp án
                "Lần đầu 3/5 → bây giờ 5/5"
              2 Shadowing: lời thoại mở ra, ghi âm, nghe lại giọng mình
              3 Dictation: chép từng câu hỏi
POST (10')  Xem lại kết quả · PHIẾU PHẢN ÁNH → Nhận gợi ý
            GỢI Ý CHO BẠN: nhận xét + 1–2 chiến lược
```

**Quy tắc**
- Phần While mở sau khi nộp checklist Pre. Đây là khoá ở giao diện, không phải chống gian lận. [Đề xuất]
- Lời thoại chỉ gửi xuống trình duyệt khi sinh viên bấm "Xem lời thoại" hoặc form đã chốt (người dùng chốt 30/12/2026; chi tiết ở §6).
- **Đáp án form hiện sau lần kiểm tra thứ hai**, hoặc khi sinh viên bấm "Xem đáp án". Lần đầu chỉ báo ô nào sai. Tài liệu ghi so với đáp án rồi mới nghe lại; đổi thứ tự như vậy để lần nghe lại là nghe thật, không phải chép. Bài luyện hiện nay trả đáp án ngay lần đầu nên đây là chế độ mới, máy chủ quyết định. [Đề xuất]
- **Ô không nghe được:** sinh viên bấm "Không nghe được" hoặc để trống; khi kiểm tra tính là sai và vẫn là bằng chứng cho gợi ý. Không ô nào chặn đường đi tiếp.
- Trình phát có tốc độ 0.75× và 1×, nghe lại không giới hạn.
- Shadowing chỉ **ghi âm và nghe lại**, không chuyển thành chữ, không chấm, không trừ ví AI. Giữ bản ghi cuối, theo đúng quy tắc riêng tư của bản ghi trả lời câu mở hiện có. Không có micro thì bấm "Tôi đã đọc theo" để đi tiếp. [Đề xuất]
- Dictation chấm bỏ qua hoa/thường, dấu câu, khoảng trắng thừa và kiểu dấu nháy; dạng rút gọn và đầy đủ (`What's`/`What is`) đều đúng.
- Form: mỗi dòng là một câu riêng để biết sai ở loại thông tin nào. Số điện thoại bỏ qua khoảng trắng và gạch nối; ngày, giờ, giá chấp nhận các cách viết thông dụng.
- **Ô trả lời bằng ý** (từ Bài 5: tính cách, lý do, cảm xúc…): máy so theo từ khoá. Không khớp thì hiện câu mẫu để sinh viên tự chọn "Ý của tôi đúng" hoặc "Tôi nghe sai", thay vì máy báo sai một câu có thể đúng. [Đề xuất]
  - Đã làm (30/12/2026): mỗi ô có câu mẫu và nhóm từ khoá (`keywords`, `need`); so theo từng từ, bỏ dấu tiếng Việt, câu có "not/no" thì không tự tính đúng. Ô đang chờ sinh viên tự so không hiện là sai, không tính vào số ô lần đầu. Ô bỏ trống tính sai. Kết luận tự báo dùng cho gợi ý, **không** đưa vào mô hình người học. Sinh viên đã thấy câu mẫu rồi mới viết lại cho đúng thì lần đầu vẫn tính là nghe sai.
  - Nút tự so ghi sự kiện `listening.answer.judged` (chỉ id và đúng/sai).
- Phiếu Post mở khi đã kiểm tra form của ít nhất một hội thoại, để sinh viên chậm không bị chặn khi hết giờ.
- **Bài "Đã xong"** khi đã nộp Pre, làm đủ form, shadowing và dictation của **cả 6 hội thoại**, và nộp Post. **[Thầy/cô chốt 29/12/2026]** Bài 1 có khoảng 31 ô form, 41 câu chép và 6 lần ghi âm nên có thể quá 35 phút: bài làm được lưu liên tục, sinh viên làm tiếp được ở lần sau, và thanh tiến độ ghi rõ còn thiếu phần nào.

## 4. Hai phiếu

Giữ nguyên câu chữ và mọi lựa chọn trong hai tệp Word. Hai phiếu giống nhau ở mọi bài nên nằm sẵn trong mã, giảng viên không phải soạn lại.

- **Pre bắt buộc:** ít nhất một mục tiêu, mức dự đoán, ít nhất một chiến lược. Ba ô "Tôi đã…"/"Tôi sẽ…" không bắt buộc.
- **Post bắt buộc:** câu 1–5 (câu 5 chọn 1–2), ít nhất một ô ở câu 6 và câu 8. Câu 7 thêm ô "Hôm nay tôi không gặp lỗi nào" để không ép chọn bừa. [Đề xuất]
- Câu 9 (so với buổi trước) ẩn khi sinh viên chưa có phiếu Post nào trước đó.
- Ô "Khác" tối đa 200 ký tự.
- Sửa phiếu Post được đến khi nộp Pre của bài sau; sửa thì gợi ý tạo lại, tối đa 3 lần mỗi bài.

## 5. Bộ gợi ý chiến lược

### 5.1. Bằng chứng

1. **Phiếu Pre:** mục tiêu, mức dự đoán, chiến lược định dùng.
2. **Phiếu Post:** mọi câu, gồm điểm khó, lỗi, chiến lược hiệu quả, điều định điều chỉnh.
3. **Kết quả form ở lần kiểm tra đầu tiên**, tách theo sáu loại: số (điện thoại, tuổi, giá); đánh vần (tên, email, địa chỉ); ngày/giờ/tần suất; người và quan hệ; đồ vật, màu, vị trí, nơi chốn; ý (hoạt động, lý do, tính cách, cảm xúc). Lần đầu phản ánh đúng sức nghe nhất. [Đề xuất]

### 5.2. Danh sách chiến lược (cần duyệt)

| Mã | Chiến lược | Việc cụ thể ở bài sau |
|---|---|---|
| CL1 | Ghi số theo cụm | Viết số điện thoại thành cụm 3–4 chữ số, nghe hết cụm mới viết |
| CL2 | Nghe đánh vần từng chữ | Viết ngay từng chữ cái; ôn trước các chữ dễ nhầm A/E/I, G/J, B/P/V |
| CL3 | Nghe lần 1 chỉ lấy ý chính | Lần 1 không viết, chỉ trả lời: ai, ở đâu, cần gì |
| CL4 | Đoán loại thông tin trước khi nghe | Đọc form trước, ghi cạnh mỗi ô: tên, số hay ngày |
| CL5 | Giảm tốc độ rồi trở lại | Lần 1 nghe 0.75×, lần 2 nghe 1× |
| CL6 | Tạm dừng, nghe lại đúng đoạn sai | Chỉ nghe lại câu chứa ô sai, tối đa 3 lần |
| CL7 | Shadowing để quen nối âm | Đọc theo từng câu, chú ý chỗ hai từ dính vào nhau |
| CL8 | Nghe âm cuối và cặp âm gần giống | Khi xem lời thoại, gạch chân âm cuối và nghe lại riêng từ đó |
| CL9 | Bám vào từ được nhấn | Chỉ ghi những từ người nói nhấn mạnh |
| CL10 | Học từ khoá trước | Nghe và đọc to từng từ khoá hai lần ở Pre |
| CL11 | Đoán nghĩa, bỏ qua từ lạ | Gặp từ lạ thì nghe tiếp, đoán nghĩa từ câu sau |
| CL12 | Ghi từ khoá, viết tắt | Mỗi ô ghi không quá 3 từ, dùng ký hiệu riêng |
| CL13 | Shadowing không nhìn chữ trước | Lượt đầu chỉ đọc theo bằng tai, lượt hai mới nhìn lời thoại |
| CL14 | Nghe từng phần ngắn | Nghỉ 30 giây sau mỗi hội thoại; đặt một câu hỏi trước khi nghe tiếp |
| CL15 | Nghe một lượt để làm quen giọng | Lượt đầu không làm bài, chỉ làm quen giọng và tốc độ |
| CL16 | Nghe ngữ điệu và từ chỉ cảm xúc | Đánh dấu chỗ giọng lên, xuống và các từ như *great, sorry* |

### 5.3. Quy tắc chọn (cần duyệt)

Mỗi dấu hiệu cộng điểm cho một chiến lược.

| Dấu hiệu | Chiến lược | Điểm |
|---|---|---|
| Form sai từ 2 ô và từ 40% số ô loại số | CL1 | 3 |
| Như trên, loại đánh vần | CL2 | 3 |
| Như trên, loại ngày/giờ/tần suất, hoặc người và quan hệ | CL4 | 3 |
| Như trên, loại đồ vật, màu, vị trí, nơi chốn | CL9 | 3 |
| Như trên, loại ý | CL12 | 3 |
| Lỗi: âm gần giống; không nghe được âm cuối | CL8 | 2 |
| Lỗi: không nhận ra từ khi nói nhanh/nối âm | CL7 | 2 |
| Lỗi: không nghe được trọng âm | CL9 | 2 |
| Lỗi: không biết từ mới | CL10 | 2 |
| Lỗi: nghe đúng từ nhưng không hiểu nghĩa | CL11 | 2 |
| Lỗi: cố hiểu từng từ; không phân biệt ý chính và chi tiết | CL3 | 2 |
| Lỗi: mất tập trung giữa chừng | CL14 | 2 |
| Lỗi: phụ thuộc phụ đề | CL13 | 2 |
| Lỗi: không kịp ghi chú | CL12 | 2 |
| Lỗi: mất bình tĩnh với giọng lạ, tốc độ nhanh | CL15 | 2 |
| Lỗi: không nghe được thái độ/mục đích | CL16 | 2 |
| Khó nhất: âm thanh / tốc độ / từ mới / mất tập trung / ý chính–chi tiết / thái độ | CL8 / CL5 / CL10 / CL14 / CL3 / CL16 | 1 |
| Không hiểu ý chính, hoặc không tóm tắt được bằng tiếng Anh | CL3 | 1 |
| Đặt mục tiêu "Nhận diện thái độ" mà Post chọn "Chưa rõ" | CL16 | 1 |
| Đặt mục tiêu "Nghe chi tiết cụ thể" mà form lần đầu dưới 50% | CL4 | 1 |
| Sinh viên định điều chỉnh: giảm tốc độ / chép lời thoại / nghe lại nhiều lần / xem từ trước / giảm phụ đề / tập trung ghi chú | CL5 / CL8 / CL6 / CL10 / CL13 / CL12 | 1 |

1. Lấy chiến lược cao điểm nhất. Lấy thêm chiến lược thứ hai nếu được từ 2 điểm. Bằng điểm thì ưu tiên lần lượt: có bằng chứng từ form; trùng điều sinh viên định điều chỉnh; lâu chưa được gợi ý nhất; cuối cùng mới theo thứ tự mã.
2. **Không lặp suông:** chiến lược đã gợi ý ở hai bài liền trước mà vẫn đứng đầu thì ghép với CL6 thay cho chiến lược thứ hai, và lời nhận xét nói rõ khó khăn này còn kéo dài.
3. **Giữ điều đang tốt:** chiến lược sinh viên báo hiệu quả ở câu 6 được nhắc là nên giữ, không tính vào 1–2 chiến lược mới. Chiến lược đã chọn ở Pre mà không được tick hiệu quả ở Post thì AI được biết để nhắc tới khi phù hợp.
4. **Không có dấu hiệu nào:** kết quả form lần đầu trên 70% thì khuyên giữ cách đang dùng và nghe 1× ngay từ đầu; còn lại dùng CL4.
5. **So dự đoán với thực tế:** đổi kết quả form lần đầu ra ba mức dưới 50%, 50–70%, trên 70%. Lệch với mức dự đoán ở Pre thì thêm một câu nhận xét trung tính; khớp thì ghi nhận là đã ước lượng sát. Chỉ so khi đã kiểm tra form của ít nhất 3 hội thoại. Mức "đạt mục tiêu" ở Post chỉ gửi AI làm ngữ cảnh, không tạo thêm một câu so sánh thứ hai.

### 5.4. Phần AI viết

- **Nhận vào:** chiến lược đã chọn, các dấu hiệu dẫn đến lựa chọn, mức dự đoán và mức thực tế, chiến lược hiệu quả, mục tiêu đã đặt, điều định điều chỉnh, chủ đề bài. Không gửi tên hay email. Chữ ở ô "Khác" là dữ liệu, không phải chỉ dẫn.
- **Trả ra:** 2–3 câu nhận xét và một câu hướng dẫn cho mỗi chiến lược, tổng cộng dưới 120 từ, tiếng Việt đơn giản, xưng "bạn".
- **Kiểm trước khi hiện:** đúng các mã đã chọn, không thêm chiến lược, không có con số không nằm trong dữ liệu gửi đi, không khen chung chung về con người.
- **Dự phòng:** AI lỗi, quá 20 giây, hết hạn mức hoặc không qua bước kiểm thì dùng câu soạn sẵn trong bảng 5.2. Sinh viên luôn nhận được gợi ý.
- Phiếu và kết quả form không đổi thì dùng lại gợi ý cũ. Làm thêm hội thoại sau khi đã nộp Post thì hiện nút "Cập nhật gợi ý", tính vào 3 lần tạo lại của bài. Phí AI trừ vào ví của sinh viên như các góp ý AI khác.

**Ví dụ:** *"Bạn dự đoán nghe được trên 70%, còn lần đầu bạn đúng khoảng một nửa; phần lớn ô sai là số điện thoại. Nghe lần 1 chỉ lấy ý chính đang hợp với bạn, hãy giữ. Bài sau, bạn thử viết số điện thoại thành từng cụm 3–4 chữ số và nghe hết cụm rồi mới viết."*

## 6. Phần kỹ thuật (đã xây 29/12/2026, khác bản duyệt ở hai dòng đầu)

- **Một khối `listening_lesson` giữ cả bài** (Pre, sáu hội thoại, Post), thay vì hai khối checklist ghép với Bài luyện `exam_practice`. Lý do: form chấm hai lần, lời thoại mở theo từng hội thoại, dictation chấm nới và shadowing chỉ ghi âm đều khác Bài luyện; ghép vào sẽ phải thêm nhiều tuỳ chọn riêng vào phần mà các khoá khác đang dùng. Cái mất: chưa có trình soạn trên giao diện, nội dung nhập bằng tệp.
- **Cả ba phần của hội thoại mở sẵn sau khi nộp Pre; lời thoại nằm sau nút "Xem lời thoại"** để sinh viên chủ động bấm (người dùng chốt 30/12/2026, thay cho cách khoá đến khi form xong). Máy chủ chỉ gửi lời thoại khi có cú bấm đó hoặc khi form đã chốt. Xem lời thoại hoặc đáp án chép câu **trước** lần kiểm tra form đầu tiên thì kết quả form của hội thoại đó không dùng cho gợi ý và mô hình người học (`seenBeforeForm`).
- Payload có đáp án và lời thoại nên chỉ máy chủ đọc. Trang bài xoá payload ngay sau khi nạp; trình duyệt chỉ nhận `getListeningView` (core-lms).
- Bảng `ListeningProgress` (phiếu và bài làm, một dòng mỗi người mỗi khối) và `ListeningAdvice` (gợi ý, mã chiến lược, toạ độ SSMMD, phiên bản bộ quy tắc).
- Bộ quy tắc, câu soạn sẵn và phần AI ở `core-feedback/src/listening`; chấm và lưu ở `core-lms/src/courses/listening`; `apps/web` nối hai bên ở `/api/listening/[contentId]`.
- Kết quả lần kiểm tra đầu của mỗi ô form và câu dictation được đưa vào mô hình người học (BKT) của bài. Bài có khối này không hiện lời mời "bỏ qua bài".
- Lớp đối chứng (`feedbackVariant = minimal`) thấy một câu chung cố định. Mỗi gợi ý ghi kèm một dòng `FeedbackDelivery`.
- Sự kiện: `listening.checklist.submitted`, `listening.sheet.checked`, `listening.shadowing.done`, `listening.advice.generated`; không mang chữ tự do, câu trả lời hay lời gợi ý.
- Người sửa khoá làm thử được và có nút "Làm lại từ đầu"; bài làm thử không sinh sự kiện.
- Nhập học liệu: `pnpm --filter @feedbackme/core-lms import:listening <tệp.json> --audio <thư mục mp3> --owner <email>`; nhập lại cập nhật đúng khối cũ nên bài làm còn nguyên.

## 7. Học liệu Bài 1–10

- **Bài 3, hội thoại 5, Dictation bổ sung:** Can I help you? · Can I have your phone number? · And when would you like to collect it?
- **Bài 3, hội thoại 6, bổ sung đủ ba bài tập.** Form: ngày học (Wednesday), giờ học (6:00–8:00 pm), ngày khai giảng (Wednesday the 11th of June), học phí một tháng (180 pounds), họ tên (Mei Chen), số điện thoại (07700 334 556). Dictation: When does the next course start? · How much is it for one month? · How do you spell Chen? · And your phone number?
- **Ba lỗi trong lời thoại** (Bài 1 hội thoại 5: email; Bài 3 hội thoại 3: "two nights"; Bài 4 hội thoại 1: thứ của ngày 8/4) không làm sai đáp án form. Đợt 1 giữ nguyên âm thanh, ghi vào danh sách cần thu lại. [Đề xuất]
- **Ảnh Bài 1** là ảnh quảng cáo của một bên khác: thay bằng ảnh phiếu thông tin tự vẽ. Các bài khác không có ảnh trong tài liệu nên cũng tự vẽ một ảnh mỗi bài.
- Tệp âm thanh Bài 4 đánh số 7–12, ứng với hội thoại 1–6.
- Bài 5–10: soạn từ khoá chấm và câu mẫu cho các ô trả lời bằng ý, gửi duyệt cùng lúc với bài.
- Đối chiếu từng tệp âm thanh với lời thoại trước khi nhập; tệp nào khác thì báo, không tự sửa đáp án.

## 8. Thứ tự làm

1. Khối checklist, bộ quy tắc và câu soạn sẵn (chưa cần AI) → 2. Phần AI viết lời → 3. Các tuỳ chọn mới của Bài luyện → 4. Nhập Bài 1, **dừng để duyệt** → 5. Nhập Bài 2–4 → 6. Nhập Bài 5–10 cùng cách chấm ô trả lời bằng ý.

Duyệt bản thiết kế này cũng là duyệt bảng 5.2 và 5.3 ở bản đầu; sau khi thử Bài 1 vẫn chỉnh được.

**Coi là xong khi:** một tài khoản sinh viên thử đi hết Bài 1 trên điện thoại và máy tính; mười bộ phiếu mẫu khác nhau cho ra gợi ý khác nhau đúng bảng 5.3; tắt AI vẫn có gợi ý; mở Bài 2 thấy lời nhắc từ Bài 1.

## 9. Bổ sung 30/12/2026: lời nhắc sau Pre và trang kết quả cho giáo viên

**Lời nhắc sau Pre** (`core-feedback/src/listening/tip.ts`)
- Khi nộp Pre xong thì phần While mở ra với khung "Lời nhắc cho bài này": 1–3 câu nhận xét và tối đa hai việc cần làm ở chính bài này. Khung thu gọn khi sinh viên đã làm được phần đầu tiên.
- Chỉ dùng quy tắc và câu soạn sẵn, không gọi AI, để sinh viên không phải chờ. Điểm: chiến lược đã gợi ý ở bài trước 2; điều định điều chỉnh, mục tiêu, chiến lược chọn ở Pre 1; định nghe chậm hoặc dự đoán dưới 50% thì CL5 thêm 1.
- Bài trước đã kiểm tra form từ 3 hội thoại thì so mức dự đoán với kết quả đó. Sinh một lần, không đổi về sau. Lớp đối chứng nhận câu chung.
- Lỗi khi sinh lời nhắc không chặn việc nộp Pre. Sự kiện `listening.tip.generated`; mỗi lời nhắc có một `FeedbackDelivery`.

**Trang giáo viên** (`/instructor/courses/<id>/luyen-nghe`, `core-lms/src/courses/listening/report.ts`)
- Quyền theo lớp như trang tổng hợp điểm danh (`viewableSections`). Học viên và người ngoài bị chặn; giảng viên chỉ dạy không mở được sinh viên lớp khác.
- Trang từng sinh viên có biểu đồ "Tiến bộ qua từng bài": mỗi bài một điểm, phần trăm ô form đúng ở lần kiểm tra đầu; bài chưa có kết quả để trống và ngắt đường; bài đang làm là điểm rỗng.
- Kết quả tính ở lần kiểm tra đầu, cùng cách tính với bộ gợi ý. Chữ đang gõ mà chưa kiểm tra không hiện.
- Giáo viên **không** nghe được bản ghi shadowing vì màn hình sinh viên nói chỉ chính em nghe được. Phiếu Pre và Post báo cho sinh viên biết giáo viên xem được phiếu và kết quả.
