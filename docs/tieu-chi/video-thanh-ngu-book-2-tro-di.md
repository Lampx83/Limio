# Video từng thành ngữ của Book 2 trở đi (clip đã đạt hoặc 4 ảnh phim)

Lời thầy Lâm 15/12/2026: «Video 4 phim chưa có, nhưng nếu đã có cảnh phim, hoặc video tạo từ 4 ảnh phim thì cũng đưa vào nhé».

## Tiêu chí

1. Thành ngữ Book 2+ (mã `bai<600+bài><a-f>`) có đủ 4 khung đạt (`soat.json`: `ok` và `md5` đúng bản đang có) thì có một video trong mục của nó ở bài web; bài hiện nút «Video (0/n)» ở đầu bài.
2. Mỗi video 4 cảnh theo thứ tự khung `den, F, T, P`. Cảnh nào đã có clip phim đạt (`bai…-cN` đúng bản đang có) thì dùng clip và giữ tiếng nói của clip; cảnh chưa có clip dùng khung ảnh, lia máy nhẹ, câu thoại `en` đọc bằng giọng Vidgen của nhân vật (bảng giọng giống video dọc, `short/anh.py`), mỗi cảnh dài bằng câu nói (tối thiểu 4 giây).
3. Phụ đề `.vtt` mỗi cảnh một dòng (câu thoại `en`); bốn dòng nên «phim chọn nhánh» của web (`idiomBranch.ts`, cần từ 3 dòng) vẫn chạy.
4. Khung chưa đạt thì bỏ qua cả thành ngữ, không dựng từ khung chưa đạt; danh sách và lý do ở `~/idiom-film/build-anh-skip.json` trên 232. Khung có người duyệt (`human`) được dựng trước.
5. Ảnh vẽ lại hay clip mới đạt thì dấu (`fingerprint`) đổi: tự dựng lại, gửi lại, thay video trong bài. Không cần chạy tay.
6. Bài chỉ có một phần thành ngữ có video thì phần còn lại giữ tranh; xong dần khi khung đạt thêm. Thành ngữ không có mục trong bài (tên khác) ghi ở `video/missing-anh.json` trên 224.

7. Bố cục mục (thầy 16/12/2026): phim ngay dưới tên thành ngữ và IPA; mục có phim thì ảnh màu nước xuống ngay sau Examples (trước Practice tip), mục chưa có phim giữ ảnh ở chỗ cũ. Hàm thuần `video/arrange.ts` (`pictureBelow`) chỉ đụng khung phim và khung ảnh có dấu `data-lk-picture="below"`, khối của việc khác (Behind the words, Read more…) giữ nguyên; chạy lại không nhân đôi, ảnh dưới dựng lại từ `data-picture` của phim. `placeSome` gọi nó, và cron 15 phút `video/arrange-pictures.ts` (224) áp cho cả khoá (có Book 1), bản cũ ở `video/backups/bocuc-*.json`.

## Đường đi

| Máy | Việc | Chạy |
|---|---|---|
| 232 | `video/build_anh.py`: dựng bằng một lệnh ffmpeg, gửi việc `idiom-publish-anh` qua Vidgen | dịch vụ người dùng `idiom-build-anh` (mã chép vào `~/idiom-film/code/video/`, nhật ký `~/idiom-film/build-anh.log`) |
| 224 | `video/fetch_anh.py` tải về, `apply-anh.ts` + `place.ts` (`placeSome`) thay tranh bằng video | cron 15 phút, dùng khoá `/tmp/limio-nhap-224.lock`, chạy trong container `idiom-video-en` |

Book 1 (601–605) vẫn đi đường cũ `build.py` + `fetch.py` (video nhà Rosie có video mở bài).

## Vận hành

- Xem tiến độ: `ssh 232 'tail ~/idiom-film/build-anh.log'`; số thành ngữ bị bỏ qua: `build-anh-skip.json`.
- Đổi khuôn video (độ dài cảnh, lia máy, âm lượng): tăng `VERSION` trong `build_anh.py`, mọi thành ngữ được dựng lại và gắn lại (bản gắn cũ của bài lưu ở `video/backups/` trên 224).
- Tiếng clip đưa về mức tiếng đọc bằng `volume` đo trước; **đừng dùng `loudnorm`** cho câu ngắn: đo 15/12/2026, câu 2,3 giây ra −49 dB (gần như tắt).
- Bảng giọng `VOICES` là bản sao của `short/anh.py`; test `test_build_anh` bắt lệch giữa hai bản.
- Chưa có phim LTX cho phần lớn cảnh (ảnh trước, clip chỉ cho cảnh được duyệt); khi có thêm clip đạt thì cảnh đó tự đổi từ ảnh sang clip.
