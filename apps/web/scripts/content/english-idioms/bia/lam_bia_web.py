"""Bìa đã chọn (PNG khổ dọc 3:4, tên book-<n>.png) thành tranh bìa trên kệ web: public/brand/idioms/covers/book-<n>-v7.webp, 900×1065.

    python3 lam_bia_web.py <thư mục PNG> <thư mục covers>

Ô tranh trên kệ gần vuông (IdiomsShelf.tsx), nên cắt bớt chân và đầu tranh dọc; cắt lệch lên trên một chút vì mặt người thường nằm ở nửa trên.
Giọt mực quanh mép được nhuộm theo màu tranh trước khi cắt. Đổi đuôi -vN mỗi lần vẽ lại, vì ảnh cùng tên còn nằm trong bộ nhớ đệm của trình duyệt."""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance

from vay_muc import recolor_splatters

W, H = 900, 1065
VERSION = 7  # = IDIOMS_COVER_VERSION trong src/lib/idiomsLanding.ts


def warm_grade(im, sat=0.82, tint=(1.0, 0.975, 0.92), gain=1.04):
    """Làm màu tranh ấm và dịu hơn một chút để các Book sau cùng tông với bìa Book 1 (giấy cũ, màu nước nhạt), không đổi nét vẽ."""
    arr = np.asarray(ImageEnhance.Color(im.convert("RGB")).enhance(sat)).astype(float)
    return Image.fromarray(np.clip(arr * np.array(tint) * gain, 0, 255).astype("uint8"))


def oval_alpha(w=W, h=H, power=3.0, fade_from=0.74):
    """Hình tranh của bìa Book 1, đo từ book1-cover-v2.jpg: không phải elip mà gần hình chữ nhật bo tròn (đỉnh và chân bo, hai bên thẳng),
    nên dùng siêu elip bậc 3; mép mờ dần từ 74% bán kính ra tới 100%."""
    y, x = np.mgrid[0:h, 0:w]
    d = (np.abs((x + 0.5) / (w / 2) - 1) ** power + np.abs((y + 0.5) / (h / 2) - 1) ** power) ** (1 / power)
    t = np.clip((1 - d) / (1 - fade_from), 0, 1)
    return Image.fromarray((t * t * (3 - 2 * t) * 255).astype("uint8"))


def with_oval(im):
    out = im.convert("RGBA")
    out.putalpha(oval_alpha(*im.size))
    return out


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
        with_oval(warm_grade(im.crop(crop_box(*im.size)).resize((W, H), Image.LANCZOS))).save(Path(out) / f"book-{n}-v{VERSION}.webp", quality=88, method=6)
        print("book", n, im.size)


if __name__ == "__main__":
    main(*sys.argv[1:3])
