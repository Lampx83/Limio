"""Thứ tự sinh. In danh sách khoá cho `worker.py keys` (hoặc dùng với reorder.py khi việc đã nằm trong hàng đợi).
Trước hết làm trọn từng phim (4 khung rồi 4 clip) 21, 24, 1; sau đó khung để chọn phong cách; cuối cùng trọn từng phim 2–10."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from films import FILMS

def frames(n): return [f"opt{n:02d}-{c['frame']}" for c in FILMS[n]]
def clips(n): return [f"opt{n:02d}-c{i + 1}" for i in range(len(FILMS[n]))]

FIRST = (21, 24, 1)
keys = [k for n in FIRST for k in frames(n) + clips(n)]
rest = [n for n in FILMS if n not in FIRST]
keys += [f"opt{n:02d}-den" for n in sorted(rest, key=lambda n: (n < 21, n))]
keys += [f"opt{n:02d}-F" for n in rest if len(FILMS[n]) == 2]
keys += [k for n in rest if len(FILMS[n]) == 4 for k in frames(n)[1:] + clips(n)]
# 03/12: thầy cần khung đầu của MỌI phong cách trước (bảng 21–26, rồi 11–20, rồi 1–10), sau đó mới tiếp các phim
dens = [f"opt{n:02d}-den" for n in (22, 23, 24, 25, 26, *range(11, 21), *range(1, 11))]
keys = dens + [k for k in keys if k not in dens]
print(" ".join(keys))
