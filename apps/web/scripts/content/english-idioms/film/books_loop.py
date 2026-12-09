"""Chạy mãi trên 232: soạn kịch bản Book 2–35 lần lượt (book_gen.build_book), mỗi Book xong thì khởi động lại worker ảnh để nhận khoá mới.
Phim không đạt luật sau 6 lượt Qwen nằm ở `failed` của books/bNN.json; vòng sau thử lại.
"""
import os
import subprocess
import sys
import time

import book_gen
import books

HERE = os.path.dirname(os.path.abspath(__file__))
FIRST, LAST = 2, 35


def restart_worker():
    subprocess.run(["systemctl", "--user", "restart", "idiom-books-film"], check=False)


def main():
    for round_ in range(3):
        for book in range(FIRST, LAST + 1):
            have = books.load().get(book, {})
            if have.get("outfits") and len(have.get("films", {})) >= 30:
                continue
            data = book_gen.build_book(book)
            print(f"Book {book}: {len(data['films'])} phim, {len(data.get('failed', {}))} không đạt (vòng {round_ + 1})", flush=True)
            restart_worker()
        time.sleep(5)
    print("HẾT", flush=True)


if __name__ == "__main__":
    main()
