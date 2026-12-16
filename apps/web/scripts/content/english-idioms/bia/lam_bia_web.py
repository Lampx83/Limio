"""Bìa đã chọn (PNG khổ dọc 3:4, tên book-<n>.png) thành tranh bìa trên kệ web: public/brand/idioms/covers/book-<n>-v4.webp, 900×1054.

    python3 lam_bia_web.py <thư mục PNG> <thư mục covers>

Ô tranh trên kệ gần vuông (IdiomsShelf.tsx), nên cắt bớt chân và đầu tranh dọc; cắt lệch lên trên một chút vì mặt người thường nằm ở nửa trên.
Giọt mực quanh mép được nhuộm theo màu tranh trước khi cắt. Đổi đuôi -vN mỗi lần vẽ lại, vì ảnh cùng tên còn nằm trong bộ nhớ đệm của trình duyệt."""
import re
import sys
from pathlib import Path

from PIL import Image

from vay_muc import recolor_splatters

W, H = 900, 1054
VERSION = 4  # = IDIOMS_COVER_VERSION trong src/lib/idiomsLanding.ts


def crop_box(width, height, top_bias=0.35):
    """Khung cắt tỉ lệ W:H, rộng hết bề ngang, trượt lên trên theo top_bias (0 = sát đầu, 1 = sát chân)."""
    h = min(height, round(width * H / W))
    w = width if h == round(width * H / W) else round(height * W / H)
    top = round((height - h) * top_bias)
    left = (width - w) // 2
    return left, top, left + w, top + h


def main(src, out):
    for path in sorted(Path(src).glob("book-*.png")):
        n = int(re.match(r"book-(\d+)\.png", path.name).group(1))
        im = recolor_splatters(Image.open(path))   # vẩy mực theo màu tranh (vay_muc.py)
        im.crop(crop_box(*im.size)).resize((W, H), Image.LANCZOS).save(Path(out) / f"book-{n}-v{VERSION}.webp", quality=88, method=6)
        print("book", n, im.size)


if __name__ == "__main__":
    main(*sys.argv[1:3])
