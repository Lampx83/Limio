# Máy tạo sách: sổ cái đơn vị (giai đoạn 1)

Thiết kế: `docs/superpowers/specs/2026-12-17-book-machine-design.md`. Kế hoạch: `docs/superpowers/plans/2026-12-17-book-machine-phase1.md`.

## Nguyên tắc: mọi thứ lưu trong database (thầy chốt 17/12/2026)

Sổ cái (giáo trình, nhóm, đơn vị, vị trí, quan hệ, chỗ chưa có dữ liệu) **chỉ sống trong database**; trang cây và các giai đoạn sau đọc từ đó. Tệp JSON (`syllabus.json`, `book1.json`, `units.json`, `hsk-rows.json`) chỉ là đầu vào nhập một lần từ các công cụ làm sách cũ, không phải nơi lưu của máy tạo sách. Việc mới của máy (sách mới, từ khoá, tài liệu cung cấp, kế hoạch, trạng thái làm) phải có bảng trong database, không thêm tệp JSON.

## Giai đoạn 1 làm gì

Chỉ **đọc**. Sổ cái ghi lại mỗi sách xây từ đơn vị nào (đơn vị), gom thành Lesson, Book, Collection ra sao và thứ tự trước–sau. Trang Học liệu hiện tại, `Profile` và các máy làm việc không đổi; chưa có việc nào do sổ cái giao.

- Bảng: `BmSeries`, `BmGroup`, `BmNucleus`, `BmPlacement`, `BmRelation` (migration `20261217100000_book_machine_ledger`). Không có khoá ngoại tới `Course/Module/Lesson`.
- Mã: `apps/web/src/lib/bookMachine/` (kiểu, công thức loại đơn vị `kinds.ts`, bộ nhập mỗi sách `importers/`, kiểm tra `validate.ts`, lưu `save.ts` + `prismaStore.ts`, ghép với bài web `coverage.ts`).
- Trang xem: mục «Sách được chia thế nào» ngay trên trang Học liệu `/admin/tien-do-hoc-lieu` (một trang duy nhất cho cách máy tạo sách làm việc, thầy chốt 17/12/2026; `/admin/tien-do-hoc-lieu/cay` chuyển về đó). Hiện Collection → Book → Lesson → đơn vị, có/thiếu theo bài web, «chưa đo» khi chưa ghép được).

## Nhập sổ cái

Nhẹ, chạy được trên Mac (đọc vài tệp JSON, vài nghìn dòng upsert, khoảng 2 giây):

```bash
pnpm --filter @feedbackme/web exec tsx scripts/book-machine/import-existing.ts
```

Không có `--save` thì chỉ nhập, kiểm tra và in báo cáo. Thêm:

- `--hsk-rows <tệp.json>`: nhập HSK. Tạo tệp bằng truy vấn chỉ đọc trên 224: `ssh 224 "docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At" < apps/web/scripts/book-machine/hsk-rows.sql > hsk-rows.json`
- `--compare`: so Lesson của English Idioms với bài trên web (cần `DATABASE_URL`).
- `--save`: ghi vào database của `DATABASE_URL`. Chạy lại bao nhiêu lần cũng không nhân đôi; hàng không còn trong nguồn (nhóm, đơn vị, vị trí, quan hệ) được báo «không còn trong nguồn», không bị xoá nhưng cũng không hiện khi đọc lại và trên trang cây, nên nguồn đổi chỗ một đơn vị thì cây không hiện nó hai lần.

Nguồn từng sách: English Idioms `english-idioms/syllabus/syllabus.json` + `module_names.json`; Vietnamese Idioms `vietnamese-idioms/book1.json`; Tiếng Anh 6 `tieng-anh-6/units.json` (sinh từ `syllabus.py` bằng `export_units.py`); HSK các khối `vocab_list` trên web. Khi nguồn đổi thì chạy lại `--save`.

## Dữ liệu nào là thật, chỗ nào chưa có

| Sách | Đơn vị | Chưa có dữ liệu (ghi trong `gaps`) |
|---|---|---|
| English Idioms | 1 thành ngữ | quan hệ bài ôn lấy mẫu từ Book trước; họ tình huống chưa thành quan hệ |
| Vietnamese Idioms | 1 thành ngữ hoặc tục ngữ (30 cụm, 1 Book) | kế hoạch 12 Book chỉ có trong tài liệu; trạng thái nguồn giữ nguyên «chưa xác minh» |
| Tiếng Anh 6 | 1 từ, 1 điểm ngữ pháp | từ trùng giữa hai Unit chỉ tính ở Unit đầu (`compass`) |
| HSK | 1 từ vựng, 1 điểm ngữ pháp | điểm ngữ pháp lấy từ tiêu đề trong mục Ngữ pháp của bài trên web (chỉ bài có mục này), chưa có danh sách điểm theo đề cương HSK để đối chiếu; chỉ tính chương và bài không ẩn: HSK 4 có 105 trong 116 bài nằm trong chương ẩn nên sổ cái chỉ thấy 11 bài |

Collection chỉ có ở English Idioms (7 bộ 5 Book; Book 36 «Extra» đứng ngoài).

## Kiểm tra với database thật

Test kho Prisma chỉ chạy khi đặt `BOOK_MACHINE_TEST_DB` trỏ vào một database **trống** đã áp migration (không dùng database dev chung):

```bash
BOOK_MACHINE_TEST_DB=postgresql://… pnpm --filter @feedbackme/web exec vitest run src/lib/bookMachine/prismaStore.test.ts
```
