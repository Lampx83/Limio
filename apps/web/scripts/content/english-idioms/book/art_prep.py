"""Chuẩn bị tranh cho sách: tranh thành webp, tranh đầu trang được kéo nền giấy về trắng và làm mờ mép.

    python3 art_prep.py <thư mục PNG của art.py> <thư mục ảnh của sách> [thư mục tranh mực của khoá]
    python3 art_prep.py --ink <thư mục ảnh của sách>      chỉ làm ink-N.webp từ tranh của bài

Tranh đầu trang (ngang) và các tranh mực của bài (1…6.webp → ink-N.webp) in kiểu nhân màu lên giấy kem của sách:
nền giấy trong tranh phải thành trắng thì mới không lộ hình chữ nhật. Tranh nguyên trang (dọc) và tranh bìa giữ nguyên.
Tranh đầu trang chưa được vẽ riêng thì lấy tranh mực cùng phong cách của khoá (COURSE, mã l<bài>-<thành ngữ>).
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

PLATES = {"ensemble", "frontis", "newsboy", "scribe", "harbour", "parade"}
COURSE = {
    "openbook": "l065-4", "lantern": "l026-1", "watch": "l103-2", "road": "l081-1", "basket": "l128-2",
    "inkwell": "l144-1", "magnifier": "l137-4", "slumber": "l077-4", "taildog": "l053-3",
    "tailcookie": "l119-1", "tailapple": "l131-2", "tailcheese": "l001-3", "tailpotato": "l116-1",
}


def paper_white(im):
    """Màu giấy lấy từ viền ngoài (nhóm sáng nhất), kéo về trắng; mép mờ dần để nét vẽ chạm viền không bị cắt cụt."""
    im = im.convert("RGB")
    w, h = im.size
    edge = max(4, w // 60)
    px = []
    for box in ((0, 0, w, edge), (0, h - edge, w, h), (0, 0, edge, h), (w - edge, 0, w, h)):
        strip = im.crop(box)
        px += list(strip.get_flattened_data() if hasattr(strip, "get_flattened_data") else strip.getdata())
    px.sort(key=sum)
    light = px[len(px) // 3:]
    paper = [sorted(p[c] for p in light)[len(light) // 5] for c in range(3)]
    bands = [b.point(lambda v, k=paper[c]: 255 if v >= k - 9 else round(v * 255 / max(1, k - 9))) for c, b in enumerate(im.split())]
    out = Image.merge("RGB", bands)
    mask = Image.new("L", (w, h), 0)
    # vết mực bắn ở hai bên hay bị khung tranh cắt đôi, nên mờ vào sâu hơn theo chiều ngang
    mx, my = round(w * 0.1), round(h * 0.07)
    ImageDraw.Draw(mask).rounded_rectangle((mx, my, w - mx, h - my), radius=my * 3, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(my * 0.6))
    return Image.composite(out, Image.new("RGB", (w, h), "white"), mask)


def main(src, assets, course=None):
    src, assets = Path(src), Path(assets)
    drawn = {p.stem: p for p in src.glob("*.png")}
    if course:
        for key, slug in COURSE.items():
            drawn.setdefault(key, Path(course) / f"{slug}.webp")
    for key, path in sorted(drawn.items()):
        im = Image.open(path)
        out = im.convert("RGB") if key in PLATES else paper_white(im)
        out.save(assets / f"art-{key}.webp", quality=90, method=6)
        print(key, path.name, im.size)
    missing = sorted(set(COURSE) - set(drawn))
    if missing:
        sys.exit(f"thiếu tranh đầu trang: {missing}")
    ink(assets)


def ink(assets):
    assets = Path(assets)
    for path in sorted(assets.glob("[1-9].webp")):
        paper_white(Image.open(path)).save(assets / f"ink-{path.stem}.webp", quality=90, method=6)
        print("ink", path.name)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--ink"]:
        ink(sys.argv[2])
    else:
        main(*sys.argv[1:4])
