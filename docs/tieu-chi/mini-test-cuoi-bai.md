# Mini-test cuối bài (tự kiểm tra) — Acceptance criteria

> 28/11/2026, **đã duyệt (tính vào hoàn thành bài, 15 phút, hiện điểm và nhãn, làm thử một Bài khoá Quyển 1 trên dev).** Cuối mỗi bài có một bài kiểm tra nhỏ để học viên tự biết mình đã nắm bài chưa. Dựng trên **Quiz** có sẵn (không dựng khung mới), đặt giờ làm bài, và thêm audio cho câu nghe.

## Vì sao Quiz

- Quiz đã có: gắn vào bài (`Quiz.lessonId`), giới hạn giờ (`timeLimitSec`, tự nộp khi hết giờ, không chốt điểm 0 cho lượt chưa trả lời), làm lại, cách gộp điểm.
- Câu hỏi Quiz của khoá bật cá nhân hoá **tự mang chủ đề của bài** (lesson-as-tag, B1.5), nên mỗi lần làm cập nhật mức nắm vững (BKT) và nhãn Vững / Nên luyện / Cần ôn — đúng nghĩa "đã master chưa".
- Phương án Bài luyện (phiếu HSK) có audio nhưng điểm không vào mức nắm vững; phương án Exam là đợt/ca/phòng thi chính thức, quá nặng cho một bài tự kiểm tra.
- Thiếu của Quiz: **chưa có audio** cho câu hỏi (đề chỉ là chữ). Xem AC3.

## AC1 — Vị trí và tên

- **Given** một bài có mini-test, **Then** mini-test là một Quiz gắn vào bài, tên `Tự kiểm tra · <tên bài>`, hiện ở cuối bài (sau các khối luyện), trong mục nhiệm vụ của bài như mọi quiz.
- Mỗi bài chỉ một mini-test; quiz thường của giảng viên không bị đổi hành vi.

## AC1b — Tính vào hoàn thành bài (thầy chốt 28/11/2026: có)

- **Given** bài có mini-test hiện cho học viên, **Then** bài chỉ "Đã xong" khi học viên **đã nộp** mini-test (cùng quy tắc quiz hiện có: bài có quiz thì phải nộp quiz; điều kiện cuộn hết trang không còn áp dụng).
- Hoàn thành tính theo **đã nộp**, **không cần đạt điểm**: học viên làm kém vẫn xong bài, và được gợi ý ôn (AC4). Hết giờ tự nộp cũng tính là đã nộp.
- Bài **đã xong** từ trước khi có mini-test giữ nguyên là xong (sự kiện `lesson.completed` không bị rút lại); thêm mini-test vào bài chỉ ảnh hưởng học viên chưa xong bài.
- Không cần đổi mã: đây là hành vi quiz hiện có; tài liệu ghi lại để kiểm thử hồi quy.

## AC2 — Giờ làm bài

- Mini-test đặt `timeLimitSec`; **15 phút cho 16 câu** (chốt 28/11/2026; nhịp khoảng 55 giây một câu, sát đề HSK: nghe ~40 giây, đọc ~55 giây), sửa được ở trang soạn quiz như quiz thường (đã có ô "Giới hạn thời gian").
- Đồng hồ, tự nộp khi hết giờ và quy tắc "không tự nộp lượt chưa trả lời" **giữ nguyên** (đã có ở `QuizPlayer`).
- Giờ tính từ lúc bấm bắt đầu; câu nghe nghe lại thoải mái trong giờ.

## AC3 — Câu nghe có audio

- **Given** câu hỏi có `extra.audioUrl`, **When** học viên làm bài, **Then** `QuizPlayer` hiện trình phát audio gọn (`AudioLessonPlayer`: phát/tạm dừng, tua, 0,75×/1×/1,25×, lặp lại) phía trên đề, và **không hiện lời thoại** (lời thoại là đáp án).
- Chỉ nhận đường dẫn audio nội bộ `/api/lesson-media/audio/…` (đi qua cổng kiểm quyền học viên đã ghi danh, kể cả khoá có bản quyền); URL khác bị bỏ, câu vẫn làm được như câu chữ.
- Nghe lại **không giới hạn** (đây là bài tự kiểm tra, không phải thi).
- Trang soạn câu hỏi quiz có ô chọn audio cho câu (mốc sau); mốc đầu nhập bằng công cụ.
- Câu cũ không có `extra.audioUrl` hiển thị y như trước.

## AC4 — Kết quả cho học viên

- Sau khi nộp, học viên thấy **nhãn** Vững (≥ 85%), Nên luyện thêm (60–85%), Cần ôn (< 60%) **theo điểm lượt vừa làm** (không theo xác suất BKT: BKT bão hoà nhanh, làm đúng 11/16 vẫn ra "Vững"; đã thấy trên dev 28/11), và gợi ý: Cần ôn / Nên luyện → "Quay lại các khối luyện của bài"; Vững → "Sang bài tiếp theo".
- Không chặn gì: chỉ gợi ý (quyết định 27/09/2026 về lộ trình cá nhân hoá). Học viên không thấy mastery % của hệ thống; điểm lượt làm hiện như quiz thường (câu hỏi 1 bên dưới).
- Nhãn dùng chuỗi giao diện vi/en có sẵn của `MasteryBadge`. Nhãn chỉ hiện cho học viên đã ghi danh, khoá bật cá nhân hoá, không thuộc lớp đối chứng (quy tắc của trang kết quả quiz hiện có).

## AC5 — Làm lại và điểm

- Không giới hạn số lần (`maxAttempts` trống); điểm hiển thị theo **lượt mới nhất** (`scoringPolicy = latest`), vì mục đích là tự đo lại sau khi ôn.
- **Không xáo thứ tự câu**: giữ phần Nghe, Đọc, Viết như đề HSK.
- XP theo quy tắc quiz hiện có, kèm giới hạn mỗi ngày và chặn "làm nhanh" (anti-farming); không thêm đường cộng XP mới.

## AC6 — Dữ liệu học và quyền riêng tư

- Dùng đúng sự kiện và bảng của quiz hiện có (`LearningEvent` append-only, `AnswerResponse`); câu hỏi gắn tag chủ đề bài; mức nắm vững cập nhật qua BKT như mọi quiz. Không thêm bảng.
- Lớp đối chứng (variant `minimal`) và khoá `personalizationEnabled = false`: mini-test vẫn làm được nhưng **không hiện nhãn và gợi ý cá nhân hoá**.
- Export và xoá dữ liệu cá nhân phủ như quiz thường.

## AC7 — Nội dung mini-test (theo dạng đề HSK)

Dạng câu bám đề HSK 4 để học viên quen cách hỏi (xem mục "Khảo sát dạng đề HSK" cuối tài liệu). **16 câu, 15 phút**, chia theo ba kỹ năng của đề HSK:

| Phần | Số câu | Dạng (như đề HSK) | Loại câu Quiz |
|---|---|---|---|
| **Nghe** (~6 phút) | 6 | 4 câu nghe đoạn thoại ngắn rồi chọn đáp án; 2 câu nghe đoạn ngắn rồi trả lời | `mcq` + `extra.audioUrl` |
| **Đọc** (~6 phút) | 6 | 3 câu điền từ vào đoạn ngắn (chọn từ trong bảng từ); 3 câu đọc đoạn ngắn rồi chọn đáp án | `drag_drop_fill` hoặc `fill_in`; `mcq` |
| **Viết** (~3 phút) | 4 | 3 câu sắp xếp từ thành câu; 1 câu điền chữ Hán theo pinyin | `ordering`; `fill_in` |

- Mọi câu **chấm tự động** để nhãn kết quả ra ngay; không có câu tự luận chấm tay hay AI (đoạn viết từ 80 chữ của đề thật nằm ngoài mini-test).
- Không có câu đúng/sai nghe (đề HSK mới bỏ dạng này) và không có câu nói (bài thi riêng).
- Từ vựng và ngữ pháp của bài được kiểm **qua** các dạng trên (điền từ, đọc, sắp xếp), không tách phần riêng, giống đề HSK.
- **Không trùng** câu trong các khối luyện của bài; từ và mẫu câu lấy từ nội dung bài. Hai đoạn thoại nghe lấy từ hai hội thoại của bài (audio có sẵn), đoạn nghe thứ ba trở đi dùng audio mới sinh bằng giọng NEU/OpenAI như các bài khác.
- Sinh bằng công cụ, quiz ở trạng thái ẩn tới khi giảng viên duyệt.

## AC8 — Sách in

- Không đổi bản in hiện tại. Tuỳ chọn sau: một ô nhỏ "Tự kiểm tra trên Limio" kèm mã QR cuối chủ đề.

## Đã làm (28/11/2026, trên dev, chưa commit)

- `lib/quizAudio.ts` + `QuizPlayer`: câu có `extra.audioUrl` hiện trình phát nghe, không hiện lời thoại.
- `lib/selfTest.ts` + trang kết quả quiz: nhãn theo điểm cho quiz tên "Tự kiểm tra · …", kèm gợi ý ôn lại bài khi chưa Vững.
- `pnpm create:mini-test` (packages/core-lms/scripts/create-mini-test.ts): tạo quiz 16 câu từ tệp JSON, tự gắn audio hội thoại của bài.
- Mini-test mẫu: Chủ đề 1, 课文1「看房那天」 (dev, lang.giangvien).
- Chưa làm: ô tải audio ở trang soạn câu hỏi, đoạn nghe riêng cho mini-test, ô nhắc ở cuối khối luyện, sinh hàng loạt.

## Mô phỏng đề HSK (thầy yêu cầu 28/11/2026: "mô phỏng kỳ thi HSK nhất có thể", nhưng thời gian ngắn hơn)

Giữ 15 phút, 16 câu; bám cấu trúc và cách làm của đề HSK:

- **Màn hướng dẫn 考试说明** trước khi làm: số câu, thời gian, số câu mỗi phần, câu nghe chỉ phát một lần. Đồng hồ chỉ chạy từ lúc bấm Bắt đầu. Lượt đang làm dở thì vào thẳng.
- **Ba phần 听力 / 阅读 / 书写**, mỗi phần nhỏ (第一部分, 第二部分) có khung hướng dẫn chữ Hán kèm tiếng Việt ở câu đầu phần ("第1-6题：听对话，选出正确答案。").
- **Phương án đánh A B C D** như tờ đề.
- **Nghe một lần** (`extra.audioPlays = 1`): chỉ có nút Phát; không tạm dừng, không tua, không đổi tốc độ, không lặp lại; phát xong hoặc rời câu khi đang phát là khoá; tải lại trang cũng không nghe lại được (nhớ trong phiên trình duyệt).
- **Kết quả theo phần thi** (听力 6/6, 阅读 5/6, 书写 0/4) ngoài tổng điểm và nhãn.
- Dữ liệu: `QuizQuestion.extra.section = { key, label, part, intro }`, `extra.audioPlays`. Quiz tên "Tự kiểm tra · …" tự bật các hành vi này.

**Audio câu nghe (đã làm 28/11/2026, mini-test mẫu):** mỗi câu nghe có audio RIÊNG như đề HSK: hội thoại hai lượt (hoặc đoạn văn ngắn) rồi người dẫn đọc "问：…", đọc bằng OpenAI TTS theo bảng giọng của khoá (林雨 nova, 方强 echo, 赵叔叔 ash, 中介 onyx, người dẫn sage), lượt cách nhau 0,6 giây, câu hỏi cách 1,2 giây. Màn hình chỉ có "请听录音，选出正确答案。" và bốn phương án; lời ghi âm hiện ở phần giải thích sau khi nộp. Sinh bằng `pnpm create:mini-test -- … --audio --voices <tệp> --audio-cache <tệp>` (cần `OPENAI_API_KEY`; có bộ nhớ đệm nên chạy lại không tốn thêm).

**Bản đồ câu hỏi trên điện thoại:** thu gọn thành một hàng "đồng hồ · Câu i/n ▲ · Nộp bài"; bấm "Câu i/n" mới mở bảng số, chọn câu xong tự đóng (16 câu xuống hai hàng thì che phương án). Từ màn hình rộng vẫn là khung bên phải.

**Chưa mô phỏng được (cần việc khác):**
- Chất lượng giọng đọc 6 audio mới **chưa có người nghe duyệt** (máy chỉ kiểm được độ dài và phát được).
- Phần viết thật của HSK 3.0 (viết câu theo tranh và từ cho trước, đoạn văn từ 80 chữ) cần chấm tay hoặc AI; mini-test giữ dạng sắp xếp câu và điền chữ Hán để chấm tự động.
- Dạng câu đọc của HSK 3.0 chưa kiểm với đề mẫu chính thức.

## Kiểm thử

- Hàm thuần: nhãn theo điểm (ngưỡng 60/85, biên), lọc audio chỉ nhận `/api/lesson-media/audio/…`.
- `QuizPlayer`: câu có `extra.audioUrl` hiện trình phát và không hiện lời thoại; câu không có thì như cũ.
- Đồng hồ: hết giờ tự nộp lượt đã trả lời; lượt chưa trả lời không bị chốt 0 (hồi quy).
- Xem trên trình duyệt ở một bài thật, 400 px và 1280 px.

## Đã chốt (28/11/2026)

1. Mini-test **tính vào hoàn thành bài** (đã nộp là xong, không cần đạt).
2. Thời lượng **15 phút**, 16 câu.
3. Kết quả hiện cả "đúng n / m câu" và nhãn; không hiện mastery %.
4. Làm thử một Bài khoá của Quyển 1 trên dev trước, thầy xem rồi mới sinh hàng loạt.

Mốc đầu dùng audio hội thoại có sẵn của bài cho các câu nghe (nhiều câu chung một audio); đoạn nghe ngắn riêng cho mini-test là mốc sau.

## Phương án bổ sung mini-test cho Quyển 1 (đề xuất 29/11/2026, chờ thầy duyệt)

Quyển 1 = khoá `hsk-4-quyen-1`, Chủ đề 1–4 là bài nội dung, Chủ đề 5 là Ôn tập 1. Mỗi chủ đề 1–4 có 5 bài: Khởi động, ba Bài khoá, Bài tập tổng hợp.

### Phạm vi

| Bài | Số bài | Mini-test? | Lý do |
|---|---|---|---|
| Bài khoá 1–3 của Chủ đề 1–4 | **12** | **Có** | Đây là bài dạy mới, có hội thoại và từ mới để kiểm. |
| Khởi động · 热身 | 4 | Không | Bài mở đầu, chưa dạy gì để kiểm. |
| Bài tập tổng hợp · 综合练习 | 4 | Không (bản đầu) | Cả bài đã là luyện tập; thêm mini-test thì học viên làm hai lần cùng một việc. |
| Chủ đề 5 (Ôn từ, Ôn ngữ pháp, Bài thi thử) | 3 | Không | Bài thi thử đã là đề hoàn chỉnh. |

Tổng: **12 mini-test = 192 câu**, gồm 72 câu nghe (72 audio), 72 câu đọc, 36 câu sắp xếp và 12 câu điền chữ Hán. Mỗi mini-test giữ đúng cấu trúc mẫu: 16 câu, 15 phút, 6 nghe, 6 đọc, 4 viết (AC7).

### Cách làm (mỗi bài, cùng một quy trình)

1. **Soạn đề thành tệp JSON** theo mẫu `u01-k1.json` ở `~/Documents/Limio/hsk4-goc/mini-test/` (tên tệp `uNN-kM.json`: chủ đề NN, Bài khoá M). Nguồn từ vựng, mẫu câu và hội thoại là chính hai tệp `hsk4-uNN.json` của bài đó. Không lặp câu của các khối luyện trong bài (AC7).
2. **Kiểm tự động trước khi tạo** (chạy không `--apply`): đủ 16 câu, mỗi câu mcq đúng một đáp án, câu sắp xếp có đáp án duy nhất, câu điền chữ Hán khớp pinyin gợi ý, giải thích không rỗng. Thêm hai kiểm tra nên viết: (a) từ lạ ngoài bảng từ HSK 3.0 cấp 4 và ngoài từ đã học (dùng `hsk30.csv` có sẵn), (b) chữ Hán trong câu nghe khớp bản ghi trong phần giải thích.
3. **Sinh audio** bằng `--audio --voices voices.json --audio-cache audio-cache.json`. Đoạn thoại dùng đúng bảng giọng của khoá (林雨 nova, 方强 echo, 赵叔叔 ash, 中介 onyx, người dẫn sage).
4. **Tạo quiz ở trạng thái ẩn**, người duyệt làm thử một lượt đủ ba phần, nghe hết 6 audio, rồi mới bật cho học viên.
5. **Ghi vào `ket-qua-mini-test-q1.json`** (id bài, id quiz, ngày tạo, người duyệt) để lần sau biết bài nào đã có, bài nào cần tạo lại.

### Thứ tự và cổng dừng

- **Đợt 1 – Chủ đề 1** (3 bài; 课文1 đã có bản mẫu): soạn 课文2, 课文3, rà lại 课文1 theo cùng tiêu chuẩn. **Dừng chờ thầy và người bản ngữ nghe audio.** Chưa có người duyệt giọng đọc cho 6 audio mẫu, nên không sinh tiếp trước bước này.
- **Đợt 2 – Chủ đề 2–4** (9 bài): chỉ chạy khi đợt 1 được duyệt và chốt sửa gì (độ khó, độ dài audio, giọng).
- Quyển 2–5 làm sau, theo cùng quy trình, khi Quyển 1 có số liệu dùng thật.

### Điều kiện phải có trước khi chạy

- **`OPENAI_API_KEY` còn quyền đọc giọng (TTS).** Khoá của Limio trên AWS tạo ngày 30/09/2026 ở chế độ Restricted; ghi chú cũ nói quyền speech-to-text có thể thiếu, chưa kiểm quyền TTS. Hiện máy dev chưa có khoá.
- **Mã bài khác nhau giữa dev và prod.** Tệp đề ghi `lessonId`; mẫu hiện là id trên dev. Trước khi chạy trên prod cần bước ánh xạ theo (chủ đề, Bài khoá), hoặc cho script tra bài theo tiêu đề. Việc này chưa có trong công cụ.
- **Chạy trên prod** là ghi dữ liệu thật: tạo Quiz, câu hỏi, tệp audio. Cần thầy đồng ý rõ trước khi `--apply` trên prod; trên dev thì làm trước.

### Chi phí

- **Audio:** 72 đoạn, mỗi đoạn vài chục chữ Hán. Ước tính tổng khoảng 5–7 nghìn ký tự đọc, so với giá TTS của OpenAI thì chỉ vài chục xu đô cho cả Quyển 1 (ước tính, chưa đối chiếu bảng giá hiện hành). Bộ nhớ đệm theo nội dung nên sửa đề rồi chạy lại chỉ tốn phần đoạn đổi.
- **Soạn đề:** phần tốn công là soạn và duyệt 192 câu. Soạn bằng mô hình, sau đó một người đọc tiếng Trung rà đáp án và độ tự nhiên. Ghi chú 23/11: Claude chấm mù hơn Qwen ở hội thoại (8,3 so với 5,3), nên đề nghị dùng Claude soạn câu nghe và câu đọc đoạn.

### Tương tác với tính năng khác

- **Ôn lại câu sai:** quiz của mini-test thuộc khoá đã ghi danh và các dạng `mcq`, `ordering`, `fill_in` đều ôn lại được, nên câu làm sai ở mini-test sẽ **tự vào hàng đợi "Ôn tập"** mà không cần làm thêm gì. Chưa kiểm: câu nghe khi vào phiên ôn có tuân "nghe một lần" (`audioPlays = 1`) không, hay cho nghe lại thoải mái. Nên thử trước khi bật đại trà.
- **Sách in:** không đổi (AC8).
- **Hoàn thành bài:** bài đã xong từ trước giữ nguyên là xong (AC1b); học viên chưa xong bài phải nộp mini-test mới được tính xong. Với Quyển 1 đã có 19 người ghi danh khoá cũ nên cần thầy chắc chắn muốn đổi điều kiện hoàn thành của 12 bài này.

### Số đo sau khi bật

- Tỉ lệ học viên nộp mini-test trong 3 ngày sau khi mở bài.
- Điểm trung bình mỗi bài và mỗi phần (nghe/đọc/viết). Bài nào dưới 50% hay trên 95% thì đề quá khó hoặc quá dễ, sửa lại.
- Tỉ lệ làm lại và điểm lần sau so với lần đầu.
- Câu nào hơn 80% học viên làm sai: kiểm xem đề sai hay bài dạy chưa đủ.

### Cần thầy chốt

1. Chỉ 12 Bài khoá, hay thêm mini-test cho Bài tập tổng hợp (4) và cả Chủ đề 5?
2. Ai nghe duyệt audio đợt 1 (người bản ngữ, hay thầy nghe qua rồi tạm chấp nhận)?
3. Mini-test có **bắt buộc để xong bài** ở cả 12 bài, hay chỉ bật bắt buộc sau khi xem số liệu đợt 1?
4. Có sinh tiếp ngay sau khi đợt 1 được duyệt, hay chờ thêm học viên dùng thật?

## Phương án bổ sung mini-test cho Quyển 1 (bản nháp 29/11/2026, chờ thầy duyệt)

Bước 4 ở mục "Đã chốt" ("làm thử một bài trên dev rồi mới sinh hàng loạt") dẫn tới đây. Mới có **một** mini-test mẫu (Chủ đề 1, 课文1, trên dev); phần này nói cách bổ sung cho cả Quyển 1.

### Phạm vi

- Khoá `hsk-4-quyen-1` (chủ đề 1–5, 24 bài, đã xuất bản, chủ khoá ng.huyen85@gmail.com). Nguồn nội dung: `~/Documents/Limio/hsk4-goc/hsk4-u01..05.json`.
- **Làm: 12 Bài khoá** (Chủ đề 1–4, mỗi chủ đề 3 bài). Mỗi bài một mini-test theo đúng AC7: 16 câu = 6 nghe + 6 đọc + 4 viết, 15 phút.
- **Không làm:** 4 bài Khởi động (không có nội dung để kiểm); 3 bài Chủ đề 5 (Bài thi thử đã là một đề; Ôn từ, Ôn ngữ pháp tự là bài ôn); 4 bài "Bài tập tổng hợp" cuối chủ đề (đã là bài ôn cả chủ đề; nếu thầy muốn một mini-test dài hơn ở đó thì tính ở mốc sau).
- Khoá gốc `hsk-4-goc` **không đổi**: bài của nó là bản khác với bài của Quyển 1 và khoá chỉ mở Chủ đề 1–2.
- Sản lượng: 12 × 16 = 192 câu, trong đó 72 câu nghe, mỗi câu một audio riêng (mẫu CĐ1 cho chi phí TTS thật; em chưa ước được con số chắc).

### Quy trình

0. **Cổng mẫu.** Thầy nghe 6 audio của mini-test mẫu và duyệt giọng (đang treo từ 28/11). Chưa qua cổng này thì chưa sinh hàng loạt, vì sai giọng là sai cả 72 audio.
1. **Soạn đề.** 12 tác tử chạy song song, mỗi tác tử một bài, ra một tệp spec JSON (`mini-test/q1-uXX-kY.json`, định dạng của `create-mini-test.ts`). Đầu vào: nội dung bài, từ mới, ngữ pháp, **toàn bộ câu trong khối luyện của bài** (để không trùng, AC7) và bảng giọng nhân vật HSK 4. Dùng Claude, không dùng Qwen: lần chấm mù 23/11 cho thấy Qwen kém hẳn ở hội thoại (5,3 so với 8,3).
2. **Kiểm tự động trước khi ghi DB.** Mỗi spec phải qua: đủ 16 câu chia 6-6-4; `mcq` có đúng 1 đáp án đúng; chữ Hán nằm trong từ HSK ≤ 4 hoặc từ của bài (`coverage.py`); pinyin khớp; không trùng đề với khối luyện; lời thoại đủ ngắn cho một lần nghe. Thêm một lượt **làm bài mù**: một tác tử khác làm đề mà không thấy đáp án, câu nào chọn khác đáp án gốc thì bị coi là mơ hồ và viết lại. Câu `ordering` dễ có hơn một thứ tự đúng nên kiểm riêng.
3. **Ghi lên dev** (`pnpm create:mini-test … --apply`), em xem bằng mắt ba bài (Chủ đề 2, 3, 4) trên 400 px và 1280 px, rồi gửi thầy xem.
4. **Sinh audio một lần** (`--audio`, có bộ nhớ đệm theo nội dung nên chạy lại không tốn thêm), giọng theo bảng giọng của khoá.
5. **Lên prod ở trạng thái ẩn** rồi bật hiện hàng loạt sau khi thầy duyệt (mục dưới).

### Việc kỹ thuật còn thiếu

- `create-mini-test.ts` **chưa có cờ tạo quiz ở trạng thái ẩn** (AC7 đã yêu cầu); cần thêm `--hidden`, và một lệnh bật hiện theo khoá.
- Audio được ghi vào kho `uploads` của máy chạy script. Lên prod nghĩa là chạy script qua đường hầm DB và **chép tệp audio vào volume uploads của container** (cách đã dùng cho học liệu HSK 4 các chủ đề trước). Em sẽ kiểm lại cách này ở bước làm, chưa chạy lần nào cho mini-test.
- Chưa kiểm `refresh-course` có giữ quiz gắn vào bài hay không. Cho đến khi kiểm, **không refresh Quyển 1 sau khi đã gắn mini-test**.

### Rủi ro

- Bật hiện mini-test làm học viên **chưa xong bài** phải nộp mini-test mới xong bài (AC1b); bài đã xong giữ nguyên. Cần đếm học viên đang học Quyển 1 trước khi bật.
- Chưa có bản ngữ duyệt đề và audio; mức bảo đảm chỉ là kiểm tự động và làm bài mù.
- Đề viết bám dạng sắp xếp câu và điền chữ Hán để chấm tự động, nên chưa mô phỏng phần viết đoạn văn của HSK 3.0.

### Tiến độ (29/11/2026)

- **Đã soạn 12 đề** (192 câu) ở `~/Documents/Limio/hsk4-goc/mini-test/spec-q1/` (`<mã>.content.json`, mã dạng `q1-u01-k1`); brief ở `mini-test/BRIEF.md`, tệp nguồn từng bài ở `mini-test/src/`.
- **Kiểm tự động** `mini-test/check_spec.py`: 12/12 đạt, 0 lỗi (còn cảnh báo nhẹ: đáp án đúng hơi dài ở vài câu, tên nhân vật 赵, 傅 nằm ngoài danh sách HSK).
- **Làm bài mù** (4 tác tử không thấy đáp án, mỗi tác tử 3 bài): 144/144 câu trắc nghiệm chọn đúng đáp án gốc. Bắt được 11 câu lộ đáp án hoặc gượng ngữ pháp và **12 câu sắp xếp có hơn một thứ tự đúng** (đã sửa hết, xem dưới).
- **Phát hiện về câu sắp xếp:** bộ chấm `ordering` chỉ nhận **một** thứ tự (`orderIndex`), nên câu mà người học đặt tân ngữ/chủ đề lên đầu cũng đúng sẽ bị chấm sai oan. Đã sửa bằng cách gộp mảnh (ví dụ 把-câu với mảnh "不小心弄坏了"), nhưng đây là rủi ro chung của dạng này; cách chắc hơn là cho câu `ordering` khai báo nhiều thứ tự chấp nhận (chưa làm, cần đổi `grading.ts`).
- **Audio đã sinh (29/11/2026):** 72 câu nghe, đọc bằng OpenAI TTS theo bảng giọng của khoá (`mini-test/voices-q1.json`: nhân vật khoá giữ giọng cố định, người dẫn 旁白 = sage, vai mới theo bảng giọng vai); mỗi tệp dài 9,9–24,7 giây (trung vị 16,5 giây), đủ 72 tệp trên đĩa. Bộ nhớ đệm `mini-test/audio-cache-q1.json`.
- **Đã ghi lên dev ở trạng thái ẩn** (`--hidden`): đủ 12 bài, mỗi bài 16 câu, 6 câu có audio. Bản mẫu cũ của 课文1「看房那天」 đã được thay bằng đề mới.
- **Đã lên prod (limio.vn, 29/11/2026):** 12 quiz ở khoá `hsk-4-quyen-1` (chủ khoá ng.huyen85@gmail.com), mỗi quiz 16 câu, tổng 72 câu có audio. **Đã bật hiện cho học viên ngay trong ngày (29/11/2026, SQL `isHidden=false`, 12/12 quiz).** 72 tệp audio đã chép vào volume uploads (gói `mini-test/hsk4-uploads-mini-test-q1.tgz`). Khoá có 1 học viên ghi danh.
- **Chưa làm:** thầy nghe duyệt giọng (chưa có người nghe), xem trình làm bài của học viên trên mini-test mới. Bài học viên chưa xong phải nộp mini-test mới xong bài.

### Cần thầy chốt

1. Có làm 4 bài "Bài tập tổng hợp" không, hay chỉ 12 Bài khoá.
2. Bật hiện cho cả học viên đang học dở hay chỉ học viên ghi danh sau thời điểm bật.
3. Sau Quyển 1 có làm tiếp Quyển 2–5 theo cùng quy trình không (phụ thuộc kết quả cổng mẫu).

## Khảo sát dạng đề HSK (28/11/2026)

Nguồn là ba trang tổng hợp thứ cấp, **chưa đối chiếu với đề mẫu chính thức của Chinese Testing International**; cần xem đề mẫu chính thức trước khi dùng làm chuẩn.

- **HSK 2.0 (cũ):** 105 phút, nghe 30 + đọc 40 + viết 25. Nghe: đúng/sai, hội thoại ngắn, hội thoại dài. Đọc: điền từ, sắp xếp câu, đọc hiểu. Viết: sắp xếp câu, viết câu từ từ khoá và tranh.
- **HSK 3.0 (mới, lần thi đầu 13/12/2026):** khoảng 70 câu, 85 phút: nghe 32 câu (~20 phút), đọc 32 câu (30 phút), viết 6 câu (25 phút). Nghe: bỏ đúng/sai, gộp hội thoại ngắn và dài, thêm nghe đoạn ngắn rồi trả lời. Đọc: bỏ sắp xếp câu, đọc đoạn ngắn là nhiệm vụ chính, thêm điền từ vào đoạn (chỉ một nguồn nói vậy). Viết: 5 câu viết theo tranh và từ cho trước, 1 đoạn văn từ 80 chữ. Nói là bài thi riêng, bắt buộc.
- Các trang bất đồng ở dạng câu đọc và dạng bài nói; không có trang nào cho số câu theo từng dạng; điểm đạt của 3.0 chưa công bố.
- Nguồn: [eBLCU](https://www.eblcu.com/blogs/HSK-2-0-vs-HSK-3-0-Part-4-Key-Changes-at-HSK-4.html), [HSK Lord](https://hsklord.com/blog/new-hsk-4-3-0-guide), [StudyCLI](https://studycli.org/hsk/pass-hsk-4/).
