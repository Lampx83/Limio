"""Danh sách khoá cho worker.py keys của Book 2–35 (chỉ ẢNH: chân dung theo trang phục rồi bốn lớp khung den, F, T, P; không có clip).

  python3 book_keys.py          # mọi Book đã có books/bNN.json, Book nhỏ trước
  python3 book_keys.py 2 3      # chỉ Book 2, 3
Thứ tự: chân dung mọi Book → rồi từng Book: khung `den` mọi phim → `F` → `T` → `P` (khung dựng tiếp cần khung trước). Clip chờ đến khi ảnh xong hết (thầy 09/12/2026).
"""
import sys

import books

FRAMES = ("den", "F", "T", "P")


def keys_of(book, data):
    films = sorted(data.get("films", {}))
    out = [f"nv_{who}_b{book}" for who in data.get("cast", [])]
    for frame in FRAMES:
        out += [f"{film}-{frame}" for film in films]
    return out


def all_keys(only=None):
    """Chân dung của MỌI Book đứng đầu (thầy 10/12/2026: chân dung là bước 2, phải có luôn), rồi mới tới khung từng Book."""
    chosen = [(b, d) for b, d in sorted(books.load().items()) if not only or b in only]
    each = [keys_of(b, d) for b, d in chosen]
    return [k for ks in each for k in ks if k.startswith("nv_")] + [k for ks in each for k in ks if not k.startswith("nv_")]


if __name__ == "__main__":
    print(" ".join(all_keys({int(a) for a in sys.argv[1:]} or None)))
