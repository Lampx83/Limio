# Khung phòng thi cho Thi thử và Luyện đề (LANG G5a.13) — thiết kế

> 30/11/2026, **đã duyệt và đã làm.** Thầy yêu cầu "làm giống" giao diện của một trang luyện thi HSK bên ngoài (AZHSK), cho **Thi thử** và **Luyện đề**; chốt làm **phương án A** (chỉ khung phòng thi) trước. Chỉ lấy **bố cục và thao tác**, không lấy logo, tên, màu nhận diện hay nội dung (đúng điều đã ghi ở G5a.13 trong `docs/LANG-languages-AC.md`).

## Vì sao

Học viên luyện HSK quen một phòng thi có cột số câu theo phần, đồng hồ từng phần, đánh dấu câu cần xem lại và chỉnh cỡ chữ. Phòng thi của Limio hiện chỉ có thanh số câu nằm ngang dưới thanh đầu, không đánh dấu, không chỉnh cỡ chữ; học viên phải làm quen lại cách thao tác khi vào thi thật.

## Hiện trạng (đã đọc mã 30/11)

- **Thi thử** chạy bằng `ExamPlayer` (cùng trình với thi thật, khảo sát, bản thử của giáo viên). Khi có `mock` thì dùng `MockHeader` (tên phần, đồng hồ phần và cả bài, "Nộp phần này"). Số câu ở `QuestionPalette` (dải chip ngang, nhóm theo bài đọc/đoạn nghe), nút Trước/Sau ở `StepNav`.
- **Luyện đề** chạy bằng `PracticePlayer`, thanh đầu riêng, không có thanh số câu dùng chung.
- Bài đọc/đoạn nghe là một "bước" (`step`); câu độc lập là một bước. Đánh số liên tục qua cả các phần của đề thi thử (`numberOffset`).
- Không có dữ liệu "câu ví dụ" (例) trong mô hình đề, và không có khái niệm "phần nhỏ" (第一部分) ngoài đoạn/bài đọc.

## Mục tiêu

Thi thử và Luyện đề có cùng một **khung phòng thi** kiểu phòng thi HSK:
1. Cột trái liệt kê số câu, **nhóm theo đoạn/bài đọc** của phần đang làm; câu đang làm, đã làm, đã đánh dấu có trạng thái khác nhau; bấm số để nhảy tới câu.
2. Thanh đầu: tên phần, đồng hồ phần (và cả bài nếu có), nút "Nộp phần này" / "Nộp bài" (thi thử); Luyện đề giữ công tắc bấm giờ hiện có.
3. **Đánh dấu ★** từng câu để xem lại; câu đánh dấu hiện ở cột trái và trong hộp xác nhận nộp.
4. **Cỡ chữ** ba mức (Lớn / Vừa / Nhỏ) cho phần nội dung câu hỏi và đoạn; nhớ theo máy của học viên.
5. Màn hẹp (dưới `lg`): cột trái thu thành ngăn kéo mở bằng một nút, theo quy ước giao diện chung (§4.6 CLAUDE.md).

## Không làm (non-goal)

- **Không đổi luồng vào** (chọn phần thi → mã đề → cách thi) và không gộp Thi thử/Luyện đề — đó là phương án B.
- **Không thêm dạng câu mới** (bảng từ A–F dùng chung, bấm mảnh từ viết câu) — phương án C.
- **Không có ô ví dụ 例** và **không gộp câu 36–37 thành một ô**: mô hình đề chưa có dữ liệu cho hai thứ này; mỗi câu một số.
- **Không đổi máy chủ**: không đổi cách chấm, đồng hồ, khoá phần, nghe một lần, đếm lượt phát.
- **Không đổi thi thật, khảo sát, bản thử của giáo viên**: chỉ áp khung mới khi đề đang ở chế độ thi thử hoặc luyện đề.
- Không sao chép màu, logo, hoa văn, chữ của trang tham khảo; dùng token giao diện của Limio.

## Hướng làm (đã chọn A)

Cân nhắc hai cách:
- **Viết khung riêng cho từng trình** (ExamPlayer, PracticePlayer): nhanh nhưng hai nơi lệch nhau, đúng cái đã làm họ khác nhau từ trước.
- **Một khung dùng chung** `ExamRoomFrame` + `QuestionRail`, hai trình truyền dữ liệu vào: **chọn cách này** (dòng nhỏ: phần trạng thái ★ và cỡ chữ cũng nằm một chỗ).

Chi tiết:
- `QuestionRail` (thuần trình bày): nhận danh sách mục `{questionId, displayNumber, group, groupLabel, answered, active, flagged}` (mở rộng `QuestionPalette` hiện có thêm `flagged`), nhóm theo `group`, mỗi nhóm có tiêu đề gập được.
- `ExamRoomFrame`: bố cục hai cột (rail + nội dung) và ngăn kéo ở màn hẹp, thanh đầu, vùng cỡ chữ. Nội dung thật (`renderStep`, `StepNav`, hộp xác nhận, đồng hồ, lưu bài) **giữ nguyên chỗ cũ**, chỉ được bọc.
- Đánh dấu ★ và cỡ chữ là **trạng thái phía trình duyệt** (`localStorage`, khoá theo lượt thi cho ★ và theo người dùng cho cỡ chữ), **không gửi máy chủ**, không phát event. Mất dữ liệu trình duyệt thì mất dấu, không ảnh hưởng bài làm.
- Điều kiện bật: ExamPlayer khi `props.mock` có giá trị; PracticePlayer luôn. Các trường hợp khác giữ khung cũ nguyên văn.
- Cỡ chữ áp bằng một lớp CSS ở vùng nội dung (không đổi `PassageView`).

## Tiêu chí nghiệm thu (Given–When–Then)

**AC1 — Cột số câu.** Given phòng thi thử/luyện đề, When vào, Then thấy cột trái (từ `lg` trở lên) liệt kê mọi câu của phần đang làm, nhóm theo đoạn/bài đọc, đánh số khớp số trên câu hỏi; bấm số thì nhảy tới câu đó.
**AC2 — Trạng thái.** Câu đang làm, đã trả lời, chưa trả lời, đã đánh dấu có kiểu khác nhau và đọc được bằng chữ (không chỉ màu): `aria-label` nói rõ.
**AC3 — Đánh dấu ★.** Bấm ★ ở một câu thì bật/tắt dấu; dấu hiện ở cột trái và liệt kê trong hộp xác nhận nộp ("n câu đã đánh dấu"). Tải lại trang giữ dấu (cùng lượt thi, cùng trình duyệt). Không có request nào tới máy chủ.
**AC4 — Cỡ chữ.** Ba mức; đổi thì nội dung câu hỏi và đoạn đổi ngay; lần sau vào lại giữ mức đã chọn. Mức mặc định là Vừa.
**AC5 — Thanh đầu.** Thi thử: tên phần + đồng hồ phần (cả bài nếu đề có) + "Nộp phần này"/"Nộp bài" như hiện có; Luyện đề: tên đề + công tắc bấm giờ hiện có. Hành vi nộp, hết giờ, tự chuyển phần **không đổi**.
**AC6 — Màn hẹp.** Dưới `lg`, cột trái ẩn; một nút "Số câu" mở ngăn kéo chứa đúng nội dung đó; chọn số xong thì đóng. Không có cuộn ngang.
**AC7 — Hồi quy.** Đề thi thật, phiếu khảo sát, bản thử của giáo viên: giao diện và hành vi **như cũ** (test render xác nhận không có rail mới).
**AC8 — Không đổi máy chủ.** Bộ test hiện có của `core-lms` và `ExamPlayer` vẫn xanh; không đổi API, schema, event.
**AC9 — Truy cập.** Dùng được bằng bàn phím (Tab tới số câu, Enter nhảy); ★ có nhãn "Đánh dấu câu n".

## Kiểm thử

- Hàm thuần nhóm câu cho rail (nhóm theo đoạn, đánh số liên tục, `flagged`), có test.
- Test render `QuestionRail`: nhóm, trạng thái, nhãn truy cập, bấm nhảy câu.
- Test hook ★ và cỡ chữ (đọc/ghi `localStorage`, hỏng/chặn thì vẫn chạy).
- Test hồi quy: `ExamPlayer` không có `mock` → không render rail mới.
- Chạy thử trên dev với đề mẫu thi thử và một lượt luyện đề, chụp 1280 px và 400 px, kèm ảnh khung cũ để so.

## Việc để người dựng quyết (đã chọn, thầy sửa được)

- Rail gập từng nhóm: mặc định mở hết.
- Vị trí ★: ở góc phải đầu mỗi câu, cùng hàng với số câu.
- Nhãn cỡ chữ tiếng Việt "Lớn / Vừa / Nhỏ" (ảnh gốc dùng 大 / 中 / 小).

## Rủi ro

- `ExamPlayer` dài (1.343 dòng) và dùng chung nhiều chế độ: chỉ **bọc**, không di chuyển logic, để diff nhỏ và dễ đảo.
- Bài đọc/đoạn nghe của đề HSK 2.0 đã nhập là **một đoạn mang cả phần** (ghi chú nhập đề), nên rail của đề đó chỉ có một nhóm lớn, chưa chia 第一部分/第二部分/第三部分 như ảnh. Muốn chia đúng cần thêm "nhóm nhỏ" vào dữ liệu đề — ghi ở phương án B/C.

## Kết quả (30/11/2026)

- Mã: `lib/examRoomPrefs.ts`, `lib/examRoomFrame.ts`, `components/exam/{QuestionRail,FlagButton,ExamRoomFrame,useExamRoomPrefs}`; gắn vào `ExamPlayer` (chỉ khi `shouldUseRoomFrame`) và `PracticePlayer`; `SubmitReviewModal` nhận `flaggedIds`. Test mới 20 (prefs 5, frame 7, rail/flag/frame 5, modal 3); toàn bộ test web 3.848 xanh, `tsc` sạch.
- Chạy thật trên dev (đề HSK 2.0 số 1, lượt thi thử và lượt luyện đề Đọc): rail theo nhóm, bấm số nhảy tới câu và tô đúng một câu, ★ và cỡ chữ giữ sau tải lại, ngăn kéo ở 375 px đóng sau khi chọn, không cuộn ngang (375/375).
- **Khác thiết kế:** cỡ chữ dùng CSS `zoom` (câu hỏi có lớp cỡ chữ riêng nên chỉ kế thừa thì không đổi); nút "Số câu" ở màn hẹp là nút nổi góc dưới trái và dòng cỡ chữ nằm ngoài thanh dính, để thanh đầu không chiếm quá nhiều màn hình; cột số câu chỉ tô **một** câu đang làm (câu thí sinh vừa bấm hoặc vừa trả lời), vì một bước đoạn nghe có thể mang cả chục câu.
- **Chưa xem:** thi thật (đề không phải thi thử) — chỉ kiểm bằng test hàm `shouldUseRoomFrame`; Firefox cũ (`zoom` cần Firefox 126 trở lên).
