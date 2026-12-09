# Điểm danh bằng mã QR kèm quiz — bản thiết kế

> Ngày 2026-12-03. Mã tính năng tạm: `CENTER.C2-QR` (mở rộng C2 trong `docs/CENTER-schedule-attendance-AC.md`).
> Trạng thái: **chờ chủ dự án duyệt, chưa có dòng mã nào.**
> Những chỗ ghi *(đề xuất)* là quyết định của người viết, chủ dự án chưa nói tới; sửa được.

## 1. Ý định

Trong buổi học, giảng viên chiếu một mã QR đổi liên tục. Sinh viên quét, làm một quiz gồm một hoặc nhiều câu, và được ghi có mặt. Lý do làm: **sinh viên không gian lận được** (người không ở lớp thì khó điểm danh).

Đã chốt với chủ dự án: quiz gồm một hoặc nhiều câu; mã QR đổi theo chu kỳ (ví dụ 20 giây); dựng thành màn "Điểm danh QR" riêng ở trang lớp, ghi vào bảng điểm danh đang có; dùng được cả cho sinh viên chưa được xếp lớp; sau phiên có nút ghi vắng cho người chưa điểm danh, giảng viên xác nhận mới ghi.

## 2. Mục tiêu, không làm, thất bại

**Mục tiêu**
- Giảng viên mở một phiên điểm danh trong chưa tới 1 phút ở đầu giờ.
- Ảnh chụp mã QR gửi cho người vắng mặt hết tác dụng sau tối đa 25 giây.
- Giảng viên biết ngay ai đã điểm danh, ai chưa, và lượt nào nên gọi kiểm tra.
- Dùng được cho lớp đại học không đặt lịch dạy, cho lớp trung tâm đã có lịch, và cho khoá chưa chia lớp.

**Không làm ở bản này**
- Định vị GPS, lưu IP, nhận diện khuôn mặt.
- Mã số gõ tay thay cho QR (chuyển tiếp qua tin nhắn quá dễ). Máy hỏng camera thì giảng viên đánh dấu tay.
- Cho sinh viên xem đáp án đúng; đưa điểm quiz vào bảng điểm; XP, huy hiệu; đưa câu trả lời vào mô hình người học hay sinh phản hồi.
- Lưu bộ câu hỏi để dùng lại; thống kê theo câu hỏi.
- Tự ghi "vắng" cho người không quét. Vắng chỉ được ghi khi giảng viên bấm nút và xác nhận (5.7).

**Coi là thất bại nếu**
- Sinh viên đang ngồi trong lớp thường xuyên không điểm danh được.
- Giảng viên mất nhiều thời gian hơn gọi tên.
- Giao diện làm giảng viên tin rằng gian lận là không thể.

## 3. Ràng buộc từ hệ thống hiện có

- Điểm danh lưu ở `StudentAttendance`, một dòng cho mỗi (buổi, học viên); logic ở `packages/core-lms/src/courses/attendance.ts`. Không có dòng nghĩa là chưa đánh dấu.
- Buổi học (`ClassMeeting`) thuộc một lớp (`CourseSection`). Người ghi danh trực tiếp, mua khoá hoặc được nhập hàng loạt nằm ở lớp mặc định (`isDefault`, "Học viên chưa gán lớp"). Lớp này không đặt được lịch và không có trang lớp (`getCourseSectionDetail` từ chối).
- Bảng chuyên cần chỉ tính trên những dòng đã đánh dấu: người chưa có dòng không bị tính là vắng.
- Danh sách lớp là người có `Enrollment.sectionId` bằng lớp, trạng thái `active` hoặc `completed`.
- Quyền điểm danh một buổi: `assertCanTeachMeeting`. Quyền tạo buổi: người quản khoá.
- Phần lịch và chuyên cần ở trang lớp chỉ hiện khi `isCenterCourse` (khoá của trung tâm, hoặc đã có lớp **đặt lịch**).
- Chấm tự động: `gradeExamAnswer` (`core-lms/src/exam/grading.ts`). Bỏ đáp án trước khi gửi xuống máy: `toPublicQuestionConfig` (`exam/public-config.ts`).
- Đã có thư viện `qrcode.react`, `jsqr`; thành phần `components/ui/QrZoom.tsx`; `lib/rate-limit.ts`; `lib/callbackUrl.ts`.
- Mọi link trong QR phải kèm tiền tố đường dẫn (`NEXT_PUBLIC_BASE_PATH`); đã từng lỗi.
- Mọi thay đổi trạng thái phát `LearningEvent` trong cùng transaction.

## 4. Các hướng đã cân nhắc

| Hướng | Được | Mất | Kết quả |
|---|---|---|---|
| 1. Màn "Điểm danh QR" riêng ở trang lớp | Giảng viên bấm vài nút; chống gian lận thiết kế đúng cho điểm danh; ghi thẳng vào bảng điểm danh | Phải viết hai màn mới và nơi lưu phiên | **Chủ dự án chọn** |
| 2. Dựng trên Limio-Live | Có sẵn màn chiếu, QR, slide câu hỏi | Phải soạn bài trình chiếu; phiên mặc định ẩn danh | Bỏ |
| 3. Dựng trên Đề thi, ca mở bằng QR | Có sẵn trộn câu, chấm, cảnh báo rời tab | Quy trình đề, ca, phòng quá nặng cho vài phút mỗi buổi | Bỏ |

## 5. Thiết kế

### 5.1. Mở phiên (giảng viên)

Nút **"Điểm danh QR"** ở trang lớp, ở trang điểm danh của một buổi, và cho nhóm chưa xếp lớp (dưới đây).

**Nhóm chưa xếp lớp** (lớp mặc định):
- Lối vào ở mục "Lớp học" của khoá. Khoá chưa chia lớp nào: nút dùng cho cả khoá. Khoá đã chia lớp: nút nằm cạnh thông báo "n học viên chưa được xếp lớp".
- Nút dẫn tới một trang riêng của nhóm *(đề xuất)*: nút "Điểm danh QR", bảng "Chuyên cần", danh sách buổi đã điểm danh. Trang điểm danh của buổi quay về trang này. Lối vào còn giữ khi nhóm đã có dữ liệu, kể cả lúc không còn ai chưa xếp lớp.
- Chỉ người quản khoá mở được *(đề xuất)*, vì nhóm này không có giảng viên phụ trách. Buổi luôn là buổi tự tạo (mục 2 dưới đây).
- Chuyển một sinh viên sang lớp khác: các dòng điểm danh cũ ở lại với buổi của nhóm, vẫn xem được ở trang từng buổi, nhưng không cộng vào tỉ lệ chuyên cần của lớp mới *(đề xuất, giống chuyển giữa hai lớp hiện nay)*.

Chọn buổi học *(đề xuất)*:
1. Lớp có buổi không bị huỷ mà thời điểm hiện tại nằm từ 30 phút trước giờ bắt đầu đến giờ kết thúc → dùng buổi đó (nhiều buổi thì cho chọn).
2. Không có, lớp **chưa đặt lịch**, người bấm là người quản khoá → tự tạo một buổi bắt đầu lúc này, dài 150 phút (sửa được trước khi mở).
3. Không có, lớp **đã đặt lịch** → *(đổi 05/12/2026, chủ dự án bỏ chặn)* cũng tự tạo theo mục 2, kèm cảnh báo trên màn mở phiên rằng giờ này không trùng buổi nào trong lịch và lối tới lịch dạy để thêm buổi dạy bù. Buổi tự tạo không mang số thứ tự nên không làm lệch số buổi hay giáo trình; đổi lại nó không vào bảng đối chiếu giáo viên, và nếu thật ra là buổi trong lịch dạy lệch giờ thì buổi đó vẫn trống điểm danh.
4. Người chỉ dạy (không quản khoá) mở được ở buổi đã xếp cho mình. Nếu là **giảng viên phụ trách lớp** (`CourseSection.instructorId`) thì cũng tự tạo được buổi theo mục 2 *(đề xuất)*.

Buổi tự tạo được đánh dấu riêng (`ClassMeeting.adhoc`) *(đề xuất)*: không mang số thứ tự, không tính vào tổng số buổi khi đặt lịch về sau, không cản việc sinh buổi theo kế hoạch, không vào giáo trình và không vào bảng đối chiếu giáo viên. `renumber` và `setClassSchedule` phải bỏ qua loại buổi này.

Cài đặt phiên:

| Mục | Mặc định *(đề xuất)* | Giới hạn |
|---|---|---|
| Câu hỏi | bắt buộc chọn | 1–20 câu |
| Mỗi sinh viên làm | tất cả câu đã chọn | 1 đến số câu đã chọn, rút ngẫu nhiên |
| Thời gian làm bài | 30 giây × số câu mỗi người làm; mọi câu từ một quiz có đặt giờ thì giờ quiz chia theo số câu của quiz, nhân số câu mỗi người làm | 0,25 – 15 phút (nhập bằng phút, máy chủ nhận giây) |
| Thời gian nhận người vào | 5 phút | 1–30 phút, có nút "+2 phút" |
| Số câu đúng tối thiểu | 0 (nộp kịp giờ là có mặt) | 0 đến số câu mỗi người làm |
| Quét lại mã khi nộp | tắt | bật / tắt |

Câu hỏi lấy từ:
- **Ngân hàng câu hỏi** mà giảng viên dùng được (của khoá hoặc của mình), chỉ các dạng chấm tự động: `mcq`, `multi`, `true_false_notgiven`, `gap_fill`, `ordering`, `matching`, `numerical`, `drag_drop_fill`.
- **Gõ nhanh** *(đề xuất)*: một đáp án đúng hoặc nhiều đáp án đúng; chỉ lưu trong phiên, không vào ngân hàng.

Câu hỏi được **chụp lại** vào phiên lúc mở; sửa ngân hàng sau đó không đổi phiên.

Mỗi buổi chỉ có một phiên đang chạy. Mở phiên mới sau khi phiên trước kết thúc thì được (ví dụ cho người đến muộn); người đã có mặt không phải làm lại.

### 5.2. Màn chiếu

```
┌──────────────────────────────────────────┐
│ Điểm danh · Lớp K65A · Buổi 07/12        │
│            [      mã QR      ]           │
│              đổi sau 14 giây             │
│  Đã có mặt 37/52 · Đang làm 6            │
│  Nên kiểm tra 2          còn nhận 3:12   │
│            [+2 phút]   [Kết thúc]        │
└──────────────────────────────────────────┘
```

Màn chiếu chỉ hiện **con số**, không hiện tên người bị đánh dấu đáng ngờ. Danh sách tên nằm ở màn theo dõi riêng mà giảng viên mở trên máy mình.

Phiên đi qua ba chặng *(đề xuất)*: **Đang mở** (nhận người mới) → **Chỉ nhận bài nộp** (hết giờ nhận người; QR vẫn chạy để quét lại khi nộp; không nhận lần quét mới, nhưng người đã quét lúc còn mở vẫn bắt đầu được trong thời hạn vé) → **Đã kết thúc** (khi không còn vé còn hạn hay lượt làm dở). "Kết thúc" bấm tay thì dừng ngay và huỷ mọi vé; hộp xác nhận nêu số người đang làm dở.

### 5.3. Mã QR đổi theo chu kỳ

- Chu kỳ **20 giây**, là một hằng số.
- Mã là chữ ký của (phiên, số thứ tự chu kỳ) bằng khoá bí mật riêng của phiên; tính theo giờ máy chủ. Khoá bí mật không bao giờ xuống trình duyệt; màn chiếu chỉ xin mã hiện hành.
- Máy chủ nhận mã của chu kỳ hiện tại, và mã vừa hết trong **5 giây** đầu chu kỳ mới *(đề xuất, cho mạng chậm)*.

### 5.4. Luồng sinh viên

1. Quét mã bằng camera điện thoại.
2. Máy chủ kiểm mã còn hạn ngay lúc đó, rồi cấp **vé vào** sống 3 phút, gắn với phiên và trình duyệt đó (cookie, không nằm trên URL nên không chuyển tiếp được). Nhờ vậy sinh viên chưa đăng nhập vẫn kịp đăng nhập.
3. Đăng nhập nếu chưa. Không thuộc lớp thì báo rõ và dừng.
4. Bấm "Bắt đầu". Đồng hồ chạy theo giờ máy chủ.
5. Làm các câu; mỗi lựa chọn được lưu ngay. Tải lại trang thì tiếp tục đúng lượt cũ, đồng hồ không đặt lại.
6. Nộp. Nếu phiên bật "Quét lại mã khi nộp": bấm "Quét mã để nộp" (camera trong trang), hoặc quét bằng camera điện thoại nếu mở cùng trình duyệt.
7. Kết quả: "Đã ghi có mặt", hoặc "Chưa đạt: đúng x/y câu, báo giảng viên". Không hiện đáp án.

Hết giờ làm bài, hoặc giảng viên bấm "Kết thúc": khi **tắt** quét lại, **máy chủ** tự chốt lượt bằng các câu trả lời đã lưu, kể cả khi điện thoại đã khoá màn hình hay mất mạng *(đề xuất)*. Khi **bật** quét lại, lượt chưa nộp thành "Chưa nộp". Mỗi người **một lượt** mỗi phiên.

Khi bật quét lại, mã dùng để nộp phải thuộc **chu kỳ sau** chu kỳ đã dùng để vào *(đề xuất)*. Người làm xong quá nhanh phải chờ mã đổi, tối đa 20 giây; nhờ vậy một lần chuyển tiếp không đủ cho cả vào lẫn nộp.

Thứ tự câu và thứ tự đáp án đảo theo từng sinh viên; chấm theo định danh đáp án, không theo vị trí.

### 5.5. Chống gian lận

| Chặn được | Cách |
|---|---|
| Ảnh chụp QR gửi đi sau đó | Mã đổi 20 giây |
| Người ngoài lớp | Phải đăng nhập và thuộc lớp |
| Một trình duyệt điểm danh cho nhiều người | Mỗi trình duyệt chỉ thuộc về một người trong **cả buổi**, qua mọi phiên (cửa sổ ẩn danh vẫn lách được, xem giới hạn) |
| Nhìn đáp án của bạn | Rút câu ngẫu nhiên, đảo thứ tự, giới hạn giờ, không lộ đáp án |

Định danh máy là một mã ngẫu nhiên đặt trong cookie lâu dài; máy chủ chỉ lưu bản băm.

| Đánh dấu "nên kiểm tra" (không tự phạt) *(đề xuất)* | Nghĩa |
|---|---|
| Thử dùng chung máy | Trình duyệt này đã thử vào bằng tài khoản thứ hai trong buổi; đánh dấu cả hai người |
| Máy của người khác | Trình duyệt này từng được một sinh viên khác dùng để điểm danh |
| Máy lạ | Sinh viên đã từng điểm danh QR, nhưng chưa bao giờ bằng trình duyệt này |

**Giới hạn, phải nói rõ trên màn theo dõi:**
- Bạn trong lớp gọi video cho người vắng quét trong 20 giây vẫn lọt. Bật "Quét lại mã khi nộp" làm việc này khó hơn vì phải chuyển tiếp hai lần.
- Bạn trong lớp biết mật khẩu người vắng, mở cửa sổ ẩn danh, vẫn lọt; chỉ bị đánh dấu "máy lạ" nếu người vắng đã có lịch sử.
- Đổi trình duyệt (ví dụ quét bằng Zalo) có thể làm sinh viên thật bị đánh dấu "máy lạ".
- Đối chiếu số người có mặt với số người đếm được trong phòng vẫn là chốt chặn cuối.

### 5.6. Ghi vào điểm danh

- Lượt được chốt trong hạn và đủ số câu đúng tối thiểu → tạo dòng `StudentAttendance`: **Có mặt**, hoặc **Muộn** nếu bắt đầu làm sau mốc hơn 15 phút. Mốc là thời điểm muộn hơn giữa giờ bắt đầu buổi và lúc mở phiên QR đầu tiên của buổi, để giảng viên mở mã trễ không làm cả lớp bị muộn *(đề xuất)*.
- Dòng ghi `method = qr`, người đánh dấu là giảng viên mở phiên.
- Buổi đã có dòng của người đó (giảng viên đánh dấu trước) → **không ghi đè** (ngoại lệ: dòng ghi bằng nút ghi vắng, xem 5.7); màn theo dõi hiện "đã quét QR, đang ghi là Vắng" để giảng viên quyết.
- Không đạt, chưa nộp (khi bật quét lại) hoặc chưa quét → không ghi gì (chờ nút ghi vắng ở 5.7).
- Giảng viên sửa hoặc bác kết quả bằng trang điểm danh hiện có.

### 5.7. Theo dõi và xem lại

- Màn theo dõi: bốn nhóm **Đã có mặt · Đang làm · Chưa đạt / chưa nộp · Chưa quét**, số câu đúng từng người, nhãn "nên kiểm tra". Cập nhật vài giây một lần.
- Khi buổi không còn phiên nào đang chạy, màn theo dõi có nút **"Ghi vắng cho n người chưa điểm danh"**. Bấm thì hiện danh sách tên, xác nhận mới ghi:
  - n là người trong lớp chưa có dòng điểm danh ở buổi này, gồm cả người làm chưa đạt hoặc chưa nộp. Người ghi danh sau khi phiên kết thúc không tính *(đề xuất)*.
  - Không ghi đè dòng đã có. Ai có lý do thì giảng viên sửa thành "Có phép" hoặc "Có mặt" ở trang điểm danh.
  - Theo đúng hạn sửa điểm danh hiện có (7 ngày).
  - Dòng ghi bằng nút này mang `method = bulk_absent`. Nếu giảng viên mở thêm phiên và người đó làm đạt, dòng được đổi thành Có mặt hoặc Muộn. Dòng giảng viên đã tự sửa thì không bị đổi *(đề xuất, cho người đến muộn)*.
- Lớp nào có dữ liệu điểm danh thì trang lớp hiện bảng "Chuyên cần", danh sách buổi đã điểm danh và liên kết tới trang điểm danh của buổi, **kể cả lớp đại học** không thuộc trung tâm. Không bật thêm các khối trung tâm khác: đặt lịch, giáo trình, mục tiêu ở trang lớp, và **thẻ kết thúc buổi (gửi email tổng kết), thẻ giáo viên bắt đầu buổi** ở trang điểm danh của khoá không thuộc trung tâm *(đề xuất)*.
- Hệ quả chấp nhận được: học viên của lớp có buổi tự tạo sẽ thấy mục "Lịch học" (mục này hiện theo dữ liệu buổi học).

### 5.8. Dữ liệu

- `QrAttendanceSession`: buổi, người mở, khoá bí mật, cài đặt ở 5.1, bản chụp câu hỏi, thời điểm hết nhận người, thời điểm kết thúc.
- `QrAttendanceAttempt`: phiên, sinh viên, bản băm máy, câu được rút, câu trả lời, lúc bắt đầu, hạn, lúc nộp, số câu đúng, đạt hay không. Duy nhất theo (phiên, sinh viên).
- `QrAttendanceDevice`: (buổi, bản băm máy) thuộc về sinh viên nào; duy nhất theo (buổi, máy).
- `ClassMeeting.adhoc`: buổi tự tạo cho điểm danh QR.
- `QrAttendanceDeviceBlock`: lần bị chặn vì dùng chung máy (phiên, người bị chặn, bản băm máy, lúc nào).
- `StudentAttendance.method`: `manual` (mặc định), `qr` hoặc `bulk_absent`. Giảng viên đổi trạng thái bằng tay thì về `manual`.

Câu đúng nghĩa là được trọn điểm; đúng một phần tính là sai.

### 5.9. Sự kiện

- `attendance.qr.opened`, `attendance.qr.ended` (chủ thể giảng viên; id và số đếm).
- `attendance.qr.attempt_submitted` (chủ thể sinh viên; id, số câu đúng, đạt hay không).
- `attendance.qr.device_blocked` (chủ thể người bị chặn; chỉ id).
- `attendance.student.marked` như hiện có, thêm trường `method`.
- `class.meeting.adhoc_added` khi tự tạo buổi.

Payload không mang chữ câu hỏi, câu trả lời hay mã máy. Cả hai tiền tố `attendance.` và `class.` đã được loại khỏi "hoạt động học".

### 5.10. Quyền và dữ liệu cá nhân

- Mọi thao tác phía giảng viên kiểm `assertCanTeachMeeting`; sinh viên chỉ đọc được lượt của mình.
- Giới hạn tần suất cho việc kiểm mã và nộp bài.
- Lượt làm và lần bị chặn có trong bản xuất dữ liệu cá nhân; `deleteUser` xoá hẳn chúng.
- Trang sinh viên nói ngắn gọn rằng hệ thống ghi nhận trình duyệt dùng để điểm danh.

### 5.11. Tình huống lỗi

| Tình huống | Hiển thị |
|---|---|
| Mã đã đổi | "Mã đã đổi. Quét lại mã đang chiếu." |
| Hết giờ nhận người, đã kết thúc | Nói rõ phiên đã đóng, báo giảng viên |
| Vé vào hết hạn khi đang đăng nhập | Yêu cầu quét lại |
| Không thuộc lớp | Nêu tên lớp, báo giảng viên |
| Máy đã dùng cho người khác | "Máy này đã điểm danh cho người khác trong buổi này." |
| Mất mạng khi nộp | Giữ câu trả lời, cho thử lại tới hết hạn |
| Camera trong trang không mở được | Hướng dẫn dùng camera điện thoại |

## 6. Tiêu chí nghiệm thu

- [ ] **Q1** Given lớp đại học chưa đặt lịch, when người quản khoá bấm "Điểm danh QR", then tạo được buổi lúc này và mở phiên mà không phải đặt lịch.
- [ ] **Q2** Given lớp đã đặt lịch và đang trong giờ một buổi, when mở phiên, then dùng buổi đó, không tạo buổi mới. Ngoài giờ thì tự tạo một buổi riêng không số thứ tự, các buổi trong lịch giữ nguyên *(đổi 05/12/2026)*.
- [ ] **Q3** Given người không dạy buổi, hoặc người chỉ dạy mở cho nhóm chưa xếp lớp, then không mở được phiên.
- [ ] **Q4** Given mã của chu kỳ hiện tại, then vào được. Given mã cũ quá 5 giây sang chu kỳ mới, then bị từ chối và không tạo lượt.
- [ ] **Q5** Given chưa đăng nhập, when quét mã còn hạn rồi đăng nhập trong 3 phút, then vẫn vào làm được.
- [ ] **Q6** Given người ngoài lớp, then bị từ chối.
- [ ] **Q7** Given trình duyệt đã có lượt của A, when B vào cùng phiên trên trình duyệt đó, then B bị chặn, ghi sự kiện, và cả hai được đánh dấu.
- [ ] **Q8** Given phiên chọn N câu, mỗi người làm k, then mỗi người nhận k câu; dữ liệu gửi xuống không chứa đáp án; tải lại giữ nguyên câu và đồng hồ.
- [ ] **Q9** Given câu trả lời gửi sau hạn quá 5 giây, then bị từ chối. Given tắt quét lại và điện thoại không gửi lệnh nộp, then máy chủ chốt bằng câu trả lời đã lưu.
- [ ] **Q10** Given số đúng tối thiểu 0, when nộp kịp giờ, then ghi có mặt. Given tối thiểu m và đúng ít hơn m, then không ghi gì.
- [ ] **Q11** Given bật quét lại, when nộp không kèm mã còn hạn, hoặc kèm mã cùng chu kỳ lúc vào, then bị từ chối và câu trả lời vẫn giữ.
- [ ] **Q12** Given giảng viên đã đánh dấu Vắng, when sinh viên đạt quiz, then trạng thái giữ nguyên và màn theo dõi nêu mâu thuẫn.
- [ ] **Q13** Given bắt đầu làm sau giờ bắt đầu buổi hơn 15 phút, then ghi Muộn.
- [ ] **Q14** Given hết giờ nhận người, then lần quét mới bị từ chối; người đã quét trước đó còn hạn vé vẫn bắt đầu được; người đang làm nộp được tới hạn của mình. Given bấm "Kết thúc", then mọi vé hết hiệu lực.
- [ ] **Q15** Given ba tình huống ở 5.5, then đúng nhãn "nên kiểm tra"; màn chiếu không hiện tên.
- [ ] **Q16** Mỗi thay đổi phát sự kiện ở 5.9 trong cùng transaction; payload không có chữ câu hỏi, câu trả lời, mã máy.
- [ ] **Q17** Lớp ngoài trung tâm có dữ liệu thì xem được chuyên cần và trang điểm danh của buổi.
- [ ] **Q21** Given lớp có buổi tự tạo, when đặt lịch sau đó, then số thứ tự và tổng số buổi theo kế hoạch không bị lệch.
- [ ] **Q22** Given khoá chưa chia lớp có sinh viên ghi danh trực tiếp, when người quản khoá bấm "Điểm danh QR" ở mục "Lớp học", then mở được phiên, sinh viên đó làm được, và trang của nhóm hiện chuyên cần.
- [ ] **Q23** Given phiên đã kết thúc và còn n người chưa có dòng, when giảng viên bấm nút ghi vắng và xác nhận, then đúng n người được ghi Vắng, dòng đã có giữ nguyên, mỗi người có một sự kiện. Không xác nhận, hoặc buổi còn phiên đang chạy, thì không ghi gì.
- [ ] **Q24** Given một người bị ghi vắng bằng nút, when làm đạt ở phiên sau, then đổi thành Có mặt hoặc Muộn. Given giảng viên đã tự đặt trạng thái, then giữ nguyên.
- [ ] **Q18** Xuất và xoá dữ liệu cá nhân bao gồm dữ liệu mới.
- [ ] **Q19** Màn sinh viên dùng được một tay trên điện thoại; màn chiếu đọc được từ cuối lớp.
- [ ] **Q20** `docs/hoc-lieu/huong-dan-limio/GIAO-DIEN.md` và hướng dẫn của Lily được cập nhật; test độ mới xanh.

## 6b. Nguồn câu hỏi: quiz trong bài học (chủ dự án duyệt 06/12/2026)

Form mở phiên có một ô "Nguồn câu hỏi" gồm quiz trong bài học và ngân hàng câu hỏi. Đề thi không phải nguồn (chủ dự án chốt chỉ làm quiz bài học). Câu được chụp vào phiên lúc mở, không đổi cơ sở dữ liệu.

- [ ] **N1** Given khoá có quiz gắn bài học, when người mở được điểm danh cho lớp (giảng viên của khoá hoặc người quản lý khoá) mở form, then thấy các quiz đó theo thứ tự bài; không thấy quiz không gắn bài, quiz trong video, quiz nhiệm vụ Đấu trường, quiz của khoá khác.
- [ ] **N2** Given chọn một quiz, then liệt kê các câu dùng được và số câu bỏ qua. Bỏ qua: tự luận, trả lời ngắn, câu có audio, sắp xếp có nhiều thứ tự đúng, câu không đổi được sang cấu hình chấm tự động.
- [ ] **N3** Đổi dạng và chấm khớp cách chấm của quiz: trắc nghiệm (nhiều đáp án đúng thì thành nhiều lựa chọn), đúng/sai, điền từ, sắp xếp, ghép cặp, điền số, kéo thả. Sinh viên không nhận đáp án.
- [ ] **N4** "Chọn tất cả" tick mọi câu đang liệt kê cho tới khi đủ 20; bấm lại thì bỏ các câu đó. Dùng cho cả quiz và ngân hàng.
- [ ] **N5** Given đã chọn câu từ quiz chưa ẩn, then form cảnh báo sinh viên có thể làm trước và xem đáp án.
- [ ] **N6** Given quiz đã ẩn, when học viên mở lượt mới bằng đường link, then bị từ chối. Người sửa được khoá vẫn xem thử; lượt đang làm dở vẫn tiếp tục; quiz trong video không bị ảnh hưởng.
- [ ] **N7** Given giảng viên để trống "Thời gian làm bài" và mọi câu đã chọn từ một quiz có đặt giờ, then form hiện số phút theo quiz (giờ quiz chia cho mọi câu của quiz, kể cả tự luận, nhân số câu mỗi người làm, kẹp 0,25–15 phút) và gửi đúng số giây đó. Given câu trộn nhiều nguồn hoặc quiz không đặt giờ, then 30 giây mỗi câu. Given giảng viên gõ số phút, then dùng đúng số đó. Ô nhập bằng phút, số lẻ được.
- [ ] **N8** Bố cục form mở phiên: nút "+ Gõ câu hỏi nhanh" nằm cạnh ô nguồn, luôn có khi chưa đủ 20 câu; "Cài đặt" gấp sẵn kèm dòng tóm tắt giá trị đang dùng và tự mở khi có ô sai (con trỏ về ô đó); thanh cố định ở đáy trang nói còn thiếu gì hoặc "Sẵn sàng"; lưu ý (quiz chưa ẩn, giờ không trùng buổi) có khung nền riêng.

## 7. Để người dựng quyết

Đường dẫn trang và API; cách làm vé vào và cookie máy; cách chia tệp trong `core-lms`; dùng lại thành phần làm câu hỏi nào ở `apps/web`; cách cập nhật gần thời gian thực (hỏi định kỳ là đủ cho một lớp).
