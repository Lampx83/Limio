"""Viết lại kịch bản Book 2–35 bằng dàn mới (2–3 con vật), trang phục mỗi người một màu và luật mới (10/12/2026). Chạy trên 232:

    python3 viet_lai.py chuan-bi [Book …]   # cất bản cũ vào ~/idiom-film/giu-lai-1012/books-cu, chia dàn và trang phục mới
    python3 viet_lai.py viet [Book …]       # soạn phim, 8 Book một lúc; chạy lại thì làm tiếp chỗ còn thiếu
"""
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import book_gen
import book_plan

BOOKS = range(2, 36)
KEEP = os.path.expanduser("~/idiom-film/giu-lai-1012/books-cu")
VERSION = 2


def path_of(book):
    return os.path.join(book_gen.OUT, f"b{book:02d}.json")


def prepare(book):
    path = path_of(book)
    old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    if old.get("v") == VERSION:
        return
    os.makedirs(KEEP, exist_ok=True)
    if old and not os.path.exists(os.path.join(KEEP, os.path.basename(path))):
        shutil.copy(path, os.path.join(KEEP, os.path.basename(path)))
    cast = book_plan.cast_for(book)
    data = dict(v=VERSION, book=book, name=old.get("name", ""), cast=cast, outfits=book_gen.make_outfits(book, cast), films={}, failed={})
    json.dump(data, open(path + ".tmp", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)
    print("dàn mới Book", book, " ".join(cast), flush=True)


def write(book):
    try:
        data = book_gen.build_book(book)
        print(f"Book {book} xong: {len(data['films'])} phim, hỏng {len(data.get('failed', {}))}, chờ quyết {len(data.get('held', {}))}", flush=True)
        subprocess.run(["systemctl", "--user", "restart", "idiom-books-film"], check=False)     # máy vẽ nhận kịch bản mới
    except Exception as e:                      # một Book hỏng không chặn các Book khác
        print(f"Book {book} LỖI: {e!r}", flush=True)


if __name__ == "__main__":
    job, which = sys.argv[1], [int(x) for x in sys.argv[2:]] or list(BOOKS)
    for _ in range(1 if job == "chuan-bi" else 3):        # phim chưa đạt được viết lại thêm hai vòng
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(prepare if job == "chuan-bi" else write, which))
    print("HẾT", job, flush=True)
