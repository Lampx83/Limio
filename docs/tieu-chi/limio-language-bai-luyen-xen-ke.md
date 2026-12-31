# Bài luyện xen kẽ trong bài học ngoại ngữ (LANG)

Yêu cầu của thầy/cô (31/12/2026): từ mới, hội thoại và bài luyện nằm xen nhau, không gom bài luyện xuống cuối trang.

- **AC1** Given bài của khoá `languageMode` có đoạn `👉 **Exercise n**` trong thân bài, When học viên hoặc người dạy mở bài, Then Bài luyện thứ n của bài hiện ngay tại đoạn đó, có tên "Exercise n · tên khối"; dòng mốc không còn hiện trơ một mình.
- **AC2** Given mốc có chữ đi sau ("👉 Exercise 2 để luyện trước khi thi nói."), Then giữ dòng đó làm lời dẫn, bài luyện nằm ngay sau.
- **AC3** Given Bài luyện không có mốc, Then nó xếp cuối bài theo thứ tự cũ.
- **AC4** Given bài không có mốc nào (Speakout, New Round-Up…) hoặc khoá dùng giao diện HSK, Then bố cục tab ở cuối bài không đổi.
- **AC5** Tiến độ, điều kiện hoàn thành bài và nút "Tiếp" ở thanh đáy hoạt động như bố cục tab.

Hàm thuần `interleavePractices` (`apps/web/src/lib/lessonSections.ts`), hiển thị ở `components/lesson/InlinePractice.tsx`. Không đổi dữ liệu học liệu.
