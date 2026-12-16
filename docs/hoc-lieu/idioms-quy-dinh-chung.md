# Quy định chung cho mọi khoá Idioms (English, Vietnamese và các ngôn ngữ sau)

Thầy Phạm Xuân Lâm dặn ngày 07/12/2026: «tôi vừa có quy định về việc làm video, ảnh, nội dung, độ phân giải, bố cục, nhớ lưu lại và áp dụng cho các cuốn idioms sau này». Tệp này gom các quy định đó. **Mọi phiên làm Book mới, phim mới, ảnh mới hay ngôn ngữ mới phải đọc tệp này trước.** Có luật mới thì sửa tại đây, không tạo tệp trùng.

Cách đọc:
- **Phần A** áp dụng cho mọi ngôn ngữ và mọi Book.
- **Phần B** là tham số theo ngôn ngữ (số từ một câu, bối cảnh nước, nhân vật).
- **Phần C** liệt kê điều chưa chắc đã ghi đủ, để thầy bổ sung.
- Lời thầy trong ngoặc kép «…» là nguyên văn gõ trong chat. Chỗ nào ghi «ý thầy» là em tóm lại, chưa phải nguyên văn.

Tệp chi tiết hơn: `docs/hoc-lieu/english-idioms/quy-dinh-nhan-vat-phim.md` (mã và công cụ của English), `docs/hoc-lieu/vietnamese-idioms/` (bộ hồ sơ Vietnamese).

---

## Phần A. Luật dùng chung

### A1. Cấu trúc một phim (4 cảnh)
- **Cảnh 1** nói thành ngữ để người xem đoán nghĩa. Lời cảnh 1 là một câu trọn vẹn có dùng thành ngữ (nghĩa đen theo hình). Kiểm tra `hl` có trong `shots[0].en`.
- **Cảnh 2** giải thích nghĩa bằng lời thường, **không nhắc thành ngữ**. Giữa cảnh 1 và 2 là thẻ đếm ngược vài giây «Đoán nghĩa trước khi xem tiếp».
- **Cảnh 1 và cảnh 2 dùng CÙNG một cặp nhân vật.** Cảnh 3 và 4 là ví dụ thêm, được bổ sung nhân vật thứ 3, thứ 4 (không bắt buộc). Lý do: đổi cặp ngay giữa lúc đoán và giải thích làm người xem mất mạch (ý thầy, 07/12).
- Cảnh 3, 4 tiếp tục dùng thành ngữ để làm rõ.
- **Mỗi clip chỉ nói về một thành ngữ**, không nhá thành ngữ kế.
- Clip dài 8 giây: khoảng **2 giây** đầu cho người xem hiểu bối cảnh rồi mới nói; nói xong **thêm 1 giây** mới hết clip; phim không kết ngay sau câu cuối.
- Trong hình **không có chữ** (chữ hay lỗi); phụ đề để tệp riêng. Clip không để LTX vẽ phụ đề; lời thoại không đặt trong ngoặc kép trong lời nhắc.
- **Clip gốc sinh bằng LTX tuyệt đối không có phụ đề hay chữ** (lời thầy 07/12/2026: «khi sinh video bằng LTX thì đừng cho phụ đề vào nhé, phụ đề nếu cần thì đưa vào sau»; clip bai601a-c4 có chữ sai chính tả «Pracci makes peferect!»). Áp cho mọi đường sinh clip, kể cả clip bài hát:
  - Lời nhắc: câu thoại chỉ là tiếng nói, viết liền sau «saying aloud … the words:», không ngoặc kép; mọi lời nhắc clip kết bằng câu «no writing of any kind anywhere on screen» (`CLEAN` trong `film/worker.py`).
  - Đề âm (negative prompt) của clip đã có subtitles, text, letters, watermark, nhưng LTX distilled chạy CFG 1.0 nên **đề âm không có tác dụng**; đừng trông vào nó.
  - Soát: tìm phụ đề trên **cả khung hình** (không cắt dải đáy như khuôn video) ở 6 thời điểm trải đều clip (`soat.text_in_clip`); có chữ là lỗi, đổi hạt giống sinh lại. Quét lại clip cũ: `film/quet_chu.py`.
  - Phụ đề chỉ thêm ở **bước ráp** (tệp VTT, hay vẽ chữ lúc ghép khuôn), không bao giờ nằm trong clip gốc.
  - Quét 07/12: 12/17 clip Full HD sinh sáng 07/12 bằng lời nhắc cũ (câu thoại trong ngoặc kép) có chữ cháy vào hình. Lời nhắc mới **chưa đủ**: bai601a-c3 sinh 14:57 (giờ VN) 07/12 bằng lời nhắc mới vẫn có «Beattful, Rosic makes perfect.» cháy vào hình. Chặn thật hiện là soát rồi sinh lại; muốn đề âm có tác dụng phải chạy LTX với CFG > 1 (sửa ở Vidgen, chậm gấp đôi), chưa làm.
- **Mỗi người đúng hai tay, hai chân** (thầy 07/12/2026: bai601a-c3 ông bố «bị 4 tay rồi»). Áp cho khung và clip:
  - Lời nhắc clip nói theo hướng khẳng định «Every person has a normal body with exactly two arms and two hands at all times» (nằm trong `CLEAN`), không ghi chữ «extra limbs» vào lời nhắc dương.
  - Đề âm ảnh (`NEG_TOON`, `NEG` trong `film/options.py`) có extra arms, extra hands, extra fingers, extra limbs, deformed hands, fused fingers, duplicated body parts; chỉ có tác dụng với quality high/medium/max. **Khung phim bài đang chạy «fast»** (Qwen-Image-Edit-2511 + LoRA Lightning 4 bước, ~25–60 giây/khung; bật `LESSON_QUALITY=high` thì ~11 phút/khung) nên đề âm không đi kèm khung phim bài: chặn tay thừa ở khung là nhờ soát. Clip LTX: đề âm vô tác dụng như trên.
  - Soát: hỏi Qwen «mỗi người mấy tay» thì nó luôn trả 2, kể cả clip 4 tay. Phải bắt Qwen **kê từng bàn tay kèm chủ** rồi tự đếm (`soat.extra_hands`): một chủ quá 2 tay, hay tổng quá 2 × số người, là hỏng. Clip xét ở 7 thời điểm từ đầu đến cuối (`HANDS_AT`), khung xét một lần.
  - Độ tin: thử 07/12 trên 6 clip, bắt được clip 4 tay (ở 1/7 thời điểm), 5 clip tốt không báo nhầm. Mẫu nhỏ, máy vẫn có thể lọt tay thừa hay ngón thừa: người xem trước khi đăng vẫn là chốt cuối.
- Cách nối bốn cảnh dùng chung mọi phim: màn mây và tiếng «ting» ở chỗ đen sang sáng (xem đầu `film/assemble.py`).
- **Video không ghi số bài** (cả chữ trên hình lẫn lời đọc): video còn đưa đăng nơi khác. Chỉ ghi chủ đề và «4 thành ngữ».
- Bỏ nhãn chữ thừa trong khuôn video (đã bỏ «Mặt chữ», «Nghĩa thật», «Nghĩa đen:», tên khoá + số bài, ô «Đã thuộc»). Chỉ giữ thành ngữ, nghĩa, ví dụ, câu mời đoán. Bỏ ngôi sao trang trí. Hai ảnh cạnh nhau phải **cao bằng nhau**.
- Mỗi phim có **kịch bản viết trước**, kiểm thử bằng bộ test (ví dụ «cảnh 2 chứa đủ nhân vật cảnh 1»).

### A2. Nhân vật và trang phục
- **Mỗi Book, nhân vật có trang phục khác nhau (Book sau khác Book trước). Trong một Book không được đổi trang phục, kể cả phụ kiện** (mũ, kính, khăn, vòng cổ…). Ý thầy 07/12, sau khi thấy ông Arthur mất mũ lưỡi trai, đầu tóc bạc xù ở khung `bai602d-den`.
- Cách bảo đảm: dùng chân dung nhân vật làm ảnh tham chiếu, ghi trang phục vào lời nhắc, soát khung bằng máy xem ảnh (English đã có `soat.arthur_capless`; nhân vật khác chưa có kiểm tra riêng nên phải nhìn bảng khung trước khi duyệt).
- **Dàn nhân vật phải đông, nhiều tuổi, có trẻ em và con vật** (thầy 03–04/12: «hàng nghìn thành ngữ»). Thầy chỉ thấy nhân vật đã thêm khi có **chân dung**: thêm vai thì vẽ và gửi chân dung sớm.
- Trước khi dùng khung ảnh phải soát **nhân đôi nhân vật** và người thừa; lời tả ghi «exactly N people».
- Phong cách hoạt hình 3D kiểu Pixar/Disney với nhân vật tự tạo; **không nêu tên hãng** trong đề hay quảng bá; soi nhân vật không giống hàng có bản quyền (đã dính Sulley, Mickey, Superman, lâu đài Disney). Bảng soát: `idiom-film-mau/ban-quyen-phong-cach-va-nhan-vat.md`.
- Giữ nhân vật qua các Book: dàn cố định ở `series_cast.py` (English), `nhan-vat.json` (Vietnamese).
- **Mỗi nhân vật một giọng, giống nhau ở mọi clip và mọi Book** (thầy 10/12/2026: «hãy cố gắng giữ giọng các nhân vật giống nhau giữa các clip», nghe mẫu rồi «ok, hãy lưu cách làm này cho tất cả các book»). LTX tạo giọng mới cho từng clip, nên **trước khi ráp phim phải đổi giọng**:
  - Công cụ `film/giong.py` (chạy bằng `film/giong.sh` trên 232, CPU): CosyVoice2 đổi riêng đoạn có lời sang giọng mẫu của nhân vật, giữ hình, nhịp nói và tiếng động ngoài đoạn đó; không ghi đè clip gốc.
  - `video/build.py` tự gọi bước này trước khi ráp; đường ráp phim mới nào cũng phải gọi nó và lấy tiếng qua `giong.chosen()`.
  - Giọng mẫu ở `~/idiom-film/giong/mau/<nhân vật>.wav` trên 232, **chốt một lần rồi dùng cho mọi Book**; đừng xoá hay chọn lại.
  - Whisper nghe lại sau khi đổi; lệch chữ nhiều thì clip đó giữ giọng gốc.
  - Ngôn ngữ khác tiếng Anh: công cụ đang đặt Whisper tiếng Anh và so chữ theo bảng chữ cái Anh, phải thêm tham số ngôn ngữ trước khi dùng (chưa làm, chưa thử).

### A3. Độ phân giải (thầy chốt 07/12/2026)
- **Clip Full HD** (khổ `hd` của vidgen-genai, 1920×1080; clip thực tế ra 1920×1024 vì theo khung đầu). 2K và 4K hết VRAM trên máy 232 (L40 46 GB).
- **Tranh cũng phải Full HD.** Lời thầy: «tranh bạn cũng cần để ở FullHD nhé».
- **Tranh mẫu (ảnh tham chiếu) ít nhất 1024 ngang.** Lời thầy: «nếu là tranh mẫu thì cũng phải 1024 ngang nhé, chân dung thì cũng phải độ phân giải cao hơn».
- **Chân dung nhân vật phải có độ phân giải cao hơn mức cũ** (cũ: 928×1664 từ vidgen, mặt cắt ra 600×750 trong sách và 480×600 trên landing).
- Khổ ảnh vidgen-genai đã thêm 07/12: `hd` = 1920×1080 (cho tranh, ảnh mẫu, ảnh sửa) và `hd-dọc` = 1080×1920 (cho chân dung). Việc bật cho worker phim sẽ phải sinh lại khung và clip đã làm, nên cần thầy duyệt kế hoạch.
- Ảnh trên web, landing, sách in lấy từ bản gốc Full HD, không phóng to từ bản nhỏ; ảnh hiển thị trên màn hình retina cần gấp đôi kích thước hiển thị.

### A4. Hình trong sách và bài
- **Hình trong bài và trong video phải trùng với phim của dàn nhân vật** (nhân vật, bối cảnh). Khi chưa có phim, ảnh trang sách = khung cảnh 1 của đúng phim đó.
- **Tranh mực cũ không bỏ**: giữ làm minh hoạ **nhỏ**, tranh chính đổi theo khung phim. Khi thành ngữ đã có video thì tranh mực cũ ở đầu mục là thừa: thầy bảo **đưa vào hộp «How to remember» (Practice tip), thu nhỏ cạnh chữ** («nếu sau này có video thì những ảnh này thừa tôi nghĩ nên tận dụng đưa vào chỗ how to remember»). Mục chưa có video thì giữ tranh ở đầu như cũ. Tranh mực cũng dùng trong phần bài tập.
- **Tranh mực vẽ lại được dùng áo màu tươi** để mỗi người một màu (thầy 14/12: «Giữ màu tươi»).
- Ảnh mới **thử 1–2 trang cho thầy duyệt trước khi làm hàng loạt**. Chưa chốt cách vẽ lại nét mực từ khung phim hay dùng thẳng khung phim.
- **Không nhoè, không vẻ số hoá**: không nền bokeh, không ánh sáng đổ bóng bẩy. Đề tiếng Anh cụ thể (ống kính, ánh sáng, chất liệu), không dùng chữ «sketchbook» trong đề (ra viền đen). Chất lượng tranh mực: `quality: "max"` kèm `negative_prompt`; màu nước nhạt.
- Mọi ảnh, video, audio đi qua **hàng đợi Vidgen**, không gọi thẳng.
- **Không nói «AI» trong chữ hiển thị cho người học** (sách, web, landing), kể cả «AI image».

### A5. Sách lật
- **5 bài một Book = 1 module** của khoá (sách in khoảng 170 trang; thầy đã cân nhắc 10 bài một Book rồi chốt giữ 5, **đừng đề xuất đổi lại**). Tên cho người học: «Book N: tên chặng» (module = Book, phim = Episode).
- **Mỗi trang sách phải có hình minh hoạ**; trang bài tập, trang viết không để trơn, nền cũng cần hoạ tiết.
- Trang thành ngữ có **3 ví dụ** (không phải 2). Trang «story behind» cần ảnh minh hoạ, có phim thì càng tốt.
- Trang nguồn: **một trang 6 mã QR, mỗi thành ngữ một link**. Mã QR trên bản in đã in thì không đổi, chỉ đổi đích.
- Bìa: vải màu riêng từng Book, nền icon Lucide nhỏ xoay nhiều hướng và mờ, nhãn giấy kem (thầy chọn kiểu A, 06/12).
- Có test giữ từng luật (`book/layout.test.ts`); thêm kiểu trang mới thì phải kèm hình.
- **Chế bản (thầy 12/12/2026: «chú ý các nguyên tắc chế bản sách nhé, ví dụ ko có chữ rơi xuống dòng sau, ko có dòng bị rơi sang trang sau»).** Mọi trang của sách lật và bản in phải đạt:
  - **Không có dòng cuối chỉ một chữ** (chữ mồ côi rơi xuống dòng sau): đoạn nhiều dòng thì dòng cuối phải có ít nhất hai chữ. Cách xử lý: `text-wrap: pretty` (đoạn dài) hoặc `balance` (tiêu đề, dòng ngắn, đơn vị tác giả), nối cụm không được tách bằng khoảng trắng không ngắt (`\u00a0`, ví dụ «Educational Technology program»), hoặc sửa câu chữ khi cần.
  - Luật này áp cho **mọi khối chữ**, kể cả lời chú thích nhân vật (`figcaption span`), định nghĩa (`dd`), dòng đơn vị: không chỉ thẻ `p`. Thêm kiểu khối chữ mới thì kiểm dòng cuối.
  - **Không có dòng nào tràn sang trang sau hay bị cắt**: mỗi trang là khổ cố định, phần dư bị ẩn (`overflow: hidden`), nên thân trang không được cao hơn khung; `render.py` đã dừng khi `over` > 0.
  - **Không có ô trong lưới bị kéo giãn làm khoảng cách tiêu đề–đoạn lệch nhau** (sửa 12/12/2026 ở trang công nghệ giáo dục: `grid-template-rows: auto 1fr`).
  - **Đầu người trong chân dung không bị cắt** ở mép khung hay ảnh.
  - Soát bằng mắt cả bản online lẫn bản in trước khi giao thầy; việc dựng chạy trên server, không chạy trên Mac.

### A6. Bố cục web (limio.vn)
- **Thẻ từ vựng chỉ dạng thẻ lật, không có nút «List».** Lời thầy: «chỗ này tôi nghĩ ko cần list». Đã làm: cờ `view: "cards"` của khối vocab_list (PR 278).
- **Mỗi Book có bài «Start here» như Book 1**, hướng dẫn cách tự học như Book 1, **coi người dùng chưa đọc Book trước**, và **giới thiệu lại tuyến nhân vật, chỉ nhân vật của Book đó** (Book 1 cũng chỉ nhân vật Book 1). Lời thầy: «Book 2 cũng cần có Start here như book 1 trong đó hướng dẫn như book 1 vậy (coi như người dùng chưa đọc book1) và cũng giới thiệu lại tuyến nhân vật, trong đó cũng chỉ cần giới thiệu các nhân vật trong book 2 thôi, tương tự book 1 cũng chỉ cần giới thiệu các nhân vật trong book 1», rồi «tương tự với book3 và các book sau nhé». Trạng thái 07/12: đã tạo bài «Start here» cho Book 2–33 trên limio.vn (script `tao-start-here-book-sau.ts`, khuôn `start-here.ts`), **chưa có mục giới thiệu nhân vật** vì dàn nhân vật riêng của Book 2 trở đi chưa định nghĩa; có dàn nhân vật thì truyền `cast` vào `startHereHtml` rồi thay lại bài của Book đó.
- **Trang giới thiệu khoá (landing) chỉ hiện 5 Book và nút «More».** Lời thầy: «vì có nhiều book vì vậy ko cần show hết, show 5 cuốn và thêm more».
- **Landing phải đẹp, tinh tế, không đơn điệu.** Lời thầy: «thiết kế tổng thể trang này cho đẹp và tinh tế hơn nhé, tôi đã bảo rồi nhưng bạn chưa làm, hiện tại nhìn đơn điệu quá». Đã đưa lên 07/12 (PR 283): hero có bìa, tranh thật, dàn nhân vật, kệ 5 Book; bìa Book chưa mở dùng đúng kiểu bìa A của sách (`src/lib/idiomsCover.ts`, chung với `book/volume.ts`), không dùng ô màu trơn. **Thầy đã nhắc nhiều lần: việc thầy yêu cầu thì làm xong và đưa lên luôn, đừng để PR mở chờ duyệt.**
- Bài web bố cục (thầy 03–04/12): video mở bài giới thiệu bài, có đủ 4 thành ngữ, không giải nghĩa; mỗi thành ngữ một video 4 cảnh; có video rồi thì bỏ ảnh khỏi thân bài; ảnh luôn được dùng trong bài tập ôn; mục «Đoán nhanh» là nối từ tương tác hai cột có đường nối; video tải lên cần ảnh bìa (poster).
- «Tuỳ chọn đọc» ở **đầu bài**; **tiến độ ở thanh đáy**, việc chưa xong là nút bấm cuộn tới đúng chỗ; bài làm tương tác **còn sau khi tải lại trang**; không có gì để chỉnh thì không hiện nút.
- Khoá ngoại ngữ cần **công cụ học đi kèm** (từ điển, thẻ lật) trong khối «Công cụ học».

### A7. Thương mại và quyền xem
- **Học online miễn phí; chỉ khi mua sách giấy mới trả tiền** (thầy 06/12). Không đặt giá hay chặn quyền xem bài, sách lật `/read/<book>`, AR, 3D, bài hát. Thu tiền chỉ ở khâu đặt sách giấy; thầy tự bấm duyệt thanh toán.

### A8. Quy trình làm việc
- Việc nặng (sinh ảnh, clip, ráp video, dựng sách) chạy trên **server 232** (GPU) hoặc 224, **không chạy trên Mac**. GPU 232 dùng chung nhiều luồng: đừng hứa giờ xong.
- **Ảnh qua FIT1, 232 chỉ chạy clip** (thầy 07/12: «Chuyển hết sang FIT1»): khung phim bài gửi `POST /images` khổ `hd` kèm ảnh mẫu (`reference`), Vidgen xếp vào hàng ảnh của máy FIT1 (RTX 3060 12 GB) và gom theo mô hình. Worker phim bật bằng `IMAGES_VIA=vidgen` (`film/worker.py`, `pump_images`), tối đa `API_INFLIGHT` khung cùng chờ; ảnh mẫu tải lên thư viện một lần (`out/thu-vien.json`). Ảnh về là JPEG ≤ 1920 px, đổi sang PNG, **sai khổ 1920×1080 là lỗi**. Đo 07/12 trên FIT1: ~250 giây/khung (mức fast, 2 ảnh mẫu), VRAM đỉnh 11,3/12 GB. Soát vẫn chạy trên 232.
- Sinh lại phim bằng cách đổi hạt giống (cộng 1000) trong `~/idiom-film/out/seeds.json`; dịch vụ tự cất bản cũ sang `.bo<seed>`, sinh lại, soát.
- Máy soát tự động không thay mắt người: **phim nào soát đạt vẫn phải có người xem trước khi đăng**. Số chưa đo được ghi «chưa xác minh», không bịa.
- Không xoá vĩnh viễn: cất sang thư mục `ban-cu`, đổi tên, hoặc chuyển vào thùng rác.
- Thầy giao: **xong video thì đưa lên bài, rồi làm tiếp các bài sau.**
- Khi có chữ trong hình: **phải sinh lại** (bỏ quy định cũ 05/12 «không cần sinh lại vì khuôn video đã cắt đáy khung»: clip gốc còn dùng cho sách lật, bài hát, trang hàng đợi; xem A1).

---

## Phần B. Tham số theo ngôn ngữ

| Mục | English Idioms | Vietnamese Idioms | Ngôn ngữ mới |
|---|---|---|---|
| Độ dài câu thoại | **Tối đa 8 từ** (clip 8 giây chỉ chứa 2–3 giây lời; câu 9 từ đã bị cắt nửa câu) | **Tối đa 12 âm tiết** (luồng Vietnamese đặt) | Đo bằng thử: số âm tiết hoặc từ vừa 2–3 giây lời |
| Bối cảnh nước | Tốt nhất là **nước Mỹ** (nhà Rosie, tiệm bánh của Ben, công ty Claire…); chi tiết đời sống kiểu Mỹ | **Việt Nam**: nhân vật, văn hoá, lịch sử | Nước dùng ngôn ngữ đó; chi tiết văn hoá chưa tra nguồn ghi «chưa xác minh» |
| Dàn nhân vật | `film/series_cast.py`: 24 người, 4 con vật; Book 1 giới thiệu 12 | Tối đa 8 người; chính Bống (13 tuổi), phụ Chú Út (25 tuổi); `nhan-vat.json` | Tự đặt hồ sơ, báo thầy duyệt; không tự đặt tên chưa duyệt |
| Trang phục | Mỗi Book một bộ, Book 1: Arthur luôn đội mũ lưỡi trai nâu + áo len xanh lá | Mỗi Book một bộ theo mùa của Book đó (12 Book đi hết một năm, bảng ở `vietnamese-idioms/10-lo-trinh-12-book.md`; từ điển `tu-dien-trang-phuc-4-mua.json` cho các Book sau); Bống 8 kiểu tóc, **một Book một kiểu, sang Book khác đổi** (thầy chốt 07/12; Book 1 bím một bên); áo dài chỉ dịp lễ; Bà Tư Book 1 mặc áo khoác ấm suốt Book. Tranh trang sách = khung phim Full HD (thầy chốt 07/12) | Mỗi Book một bộ, không đổi trong Book |
| Giọng đọc | Vidgen: am_michael, am_adam, bm_george, af_heart, af_bella, af_nicole, af_sarah, bf_emma (Ben dùng am_adam) | Chưa chọn giọng tiếng Việt (chưa xác minh giọng nào của Vidgen đọc đúng dấu); thử trên một clip trước | Kiểm giọng Vidgen có sẵn trước |
| Lưu ý riêng | Phong cách Pixar/Disney, nhân vật phương Tây | Thông tin lịch sử phải chính xác hoặc bỏ; tránh chính trị nhạy cảm; không phụ kiện hình con vật dễ sai khi sinh ảnh; địa danh, lễ hội, di tích chỉ làm bối cảnh trong hình, **không nêu tên, không nói ở đâu** (thầy 07/12, `vietnamese-idioms/09-van-hoa-quang-ba-da-kiem-chung.md`) | Tên khoá «<Ngôn ngữ> Idioms»; mã Book, mã QR, bìa, trang giới thiệu theo tham số ngôn ngữ, **đừng cứng chữ «English»** vào chỗ dùng chung |

Dài hạn thầy sẽ in sách giấy, làm app mobile, mô hình 3D, bài hát, ấn phẩm, quà lưu niệm xoay quanh nhân vật, nên hồ sơ nhân vật phải đủ để làm thương hiệu.

---

## Phần C. Việc cần thầy xác nhận (chưa chắc đã ghi đủ)

1. **Chuẩn Full HD cho ảnh cụ thể:** thầy nói «tranh Full HD» và «tranh mẫu 1024 ngang», em hiểu: tranh/khung/ảnh sửa 1920×1080, ảnh mẫu tham chiếu ≥1024 ngang, chân dung 1080×1920. Chân dung «cao hơn» là bao nhiêu thì thầy chưa nêu con số; em chọn 1080×1920. Thầy xác nhận.
2. **Tranh mực và «How to remember»:** thầy đã nói đưa tranh vào hộp khi có video, nhưng chưa nói kích thước, bên trái hay phải, và áp dụng cho sách in ra sao.
3. **Tranh chính theo khung phim:** chưa chốt cách A (vẽ lại nét mực từ khung phim) hay B (dùng thẳng khung phim); chờ thầy duyệt hai trang thử.
4. **Số liệu «5 Book»:** đây là mức hiện ở landing English; chưa biết Vietnamese và ngôn ngữ khác có cùng số 5 không.
5. **Start here của Book 2 trở đi:** thầy dặn cần có, nhưng nhân vật Book 2–33 chưa được định nghĩa (trang phục từng Book, người nào xuất hiện), nên phần giới thiệu nhân vật của các Book đó chưa viết được.
6. **Thuật ngữ gọi tên:** thầy chốt «Video nhà Rosie» (phim 3D của dàn nhân vật); các tên «Tranh mực», «Khung phim», «Video mở bài» là em đề xuất, thầy chưa xác nhận.
7. **Số từ một câu:** 8 từ (English) và 12 âm tiết (Vietnamese) là con số của từng luồng; chưa thấy thầy nói nguyên văn một con số chung.
8. **Lời thầy chưa lưu nguyên văn:** các điều ghi «ý thầy» ở A1 (cảnh 1–2 cùng cặp) và A2 (trang phục không đổi trong Book) là em tóm lại từ chat; nếu thầy muốn giữ đúng chữ, thầy gõ lại một lần.
9. **Bố cục khác thầy có thể đã dặn** trong các phiên trước (HSK, Vietnamese) mà em chưa đọc hết; luồng Vietnamese nên đối chiếu `docs/hoc-lieu/vietnamese-idioms/07-doi-chieu-voi-english.md`.
10. **Cổng ảnh Full HD (luồng Vietnamese, 07/12):** API ảnh của Vidgen (`POST /images`, `RATIOS` trong `cloud/images.py`) chỉ nhận 9:16, 16:9 (ra 1664×928), 1:1, 3:4 (ra 1104×1472, chân dung) và 4:3. Khổ `hd` 1920×1088 và `hd-dọc` 1088×1920 chỉ có ở dịch vụ genai trên 232, chưa mở qua API, nên ảnh đi qua hàng đợi Vidgen hiện **chưa thể** đạt Full HD. Cần thầy chọn: mở `hd` trong API Vidgen, hay gọi thẳng genai trên 232 (cạnh tranh GPU với phim), hay chấp nhận 1664×928. **Đã xong 07/12:** Vidgen mở `hd` qua API (commit 039f698, dùng được với `reference`; `hd-dọc` chưa dùng được với `reference`).
