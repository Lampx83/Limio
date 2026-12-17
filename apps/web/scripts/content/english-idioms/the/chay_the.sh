#!/bin/bash
# Thẻ flashcard Book 2–35 trên 232 (thầy 18/12/2026): làm lại dữ liệu và QR từ book<N>.json mới nhất, rồi dựng PDF Book nào đổi.
# Chép cards-from-books.ts vào ~/limio-test/code/apps/web/scripts/content/english-idioms/the/, cards_books.py và render_cards.py vào
# ~/idiom-film/the-books/code/. Ra ~/idiom-film/the-books/book<N>/the-book<N>-in.pdf (nhà in), the-book<N>-a4.pdf (in thử), png/.
# Tranh thiếu (232 không gọi được limio.vn) ghi ở ~/limio-test/the-books/thieu-tranh.txt: tải từ máy khác rồi chép vào ~/idiom-book/vol/pics.
docker exec -w /work/code/apps/web limio-test-node npx tsx scripts/content/english-idioms/the/cards-from-books.ts \
  /work/in/books-1712 /work/the-books /work/in/assets30/rosie.jpg $(seq 2 36) > ~/the-books-ts.log 2>&1
cd ~/idiom-film/the-books/code && python3 cards_books.py > ~/the-books-py.log 2>&1
