"""Danh sách khoá cho worker.py keys của Book 2–35: chân dung theo trang phục, bốn lớp khung den, F, T, P, và clip chân dung cử động.
Clip phim (cảnh có lời) đứng cuối; worker.admit chỉ cho vào hàng khi ảnh của mọi Book đã xong.

  python3 book_keys.py          # mọi Book đã có books/bNN.json, Book nhỏ trước
  python3 book_keys.py 2 3      # chỉ Book 2, 3
Có tệp ~/idiom-film/giu-clip-chan-dung thì tạm không quay clip chân dung, chỉ làm ảnh (bỏ tệp rồi khởi động lại dịch vụ là quay tiếp).
Thứ tự: chân dung mọi Book → rồi từng Book: khung `den` mọi phim → `F` → `T` → `P` (khung dựng tiếp cần khung trước). Clip của một phim chờ đủ bốn khung của phim đó (worker.admit, thầy 13/12/2026).
"""
import os
import sys

import books

FRAMES = ("den", "F", "T", "P")
HOLD = os.path.join(os.path.expanduser("~"), "idiom-film", "giu-clip-chan-dung")


def keys_of(book, data):
    films = sorted(data.get("films", {}))
    out = [f"nv_{who}_b{book}" for who in data.get("cast", [])]
    for frame in FRAMES:
        out += [f"{film}-{frame}" for film in films]
    out += [f"fam-{who}_b{book}-c2" for who in data.get("cast", [])]       # chân dung cử động (thầy 10/12/2026: Book nào cũng có)
    return out


def all_keys(only=None, clips=True):
    """Chân dung của MỌI Book đứng đầu (thầy 10/12/2026: chân dung là bước 2, phải có luôn), rồi mới tới khung từng Book."""
    chosen = [(b, d) for b, d in sorted(books.load().items()) if not only or b in only]
    each = [keys_of(b, d) for b, d in chosen]
    keys = [k for ks in each for k in ks if k.startswith("nv_")] + [k for ks in each for k in ks if not k.startswith("nv_")]
    if clips: keys += [f"{film}-c{n}" for _, d in chosen for film in sorted(d.get("films", {})) for n in (1, 2, 3, 4)]   # chạy khi phim đủ bốn khung (worker.admit)
    return keys if clips else [k for k in keys if not k.startswith("fam-")]


if __name__ == "__main__":
    print(" ".join(all_keys({int(a) for a in sys.argv[1:]} or None, clips=not os.path.exists(HOLD))))
