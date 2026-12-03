"""Ghép bảng chọn: mỗi hàng một phương án, trái là cảnh nghĩa đen, phải là cảnh nghĩa bóng."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from options import OPTIONS
OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
F = lambda s: ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", s)
W, H = 640, 360


def sheet(ops, name):
    im = Image.new("RGB", (W * 2 + 30, 60 + len(ops) * (H + 62)), (18, 18, 24)); d = ImageDraw.Draw(im)
    d.text((10, 18), "NGHĨA ĐEN", font=F(28), fill=(255, 213, 0)); d.text((W + 20, 18), "NGHĨA BÓNG", font=F(28), fill=(255, 213, 0))
    y = 60
    for o in ops:
        d.text((10, y + 12), f"{o['n']}. {o['name']}  ·  {'người thật' if o['kind'] == 'real' else 'hoạt hình'}", font=F(30), fill=(255, 255, 255))
        for i, v in enumerate(("den", "F")):
            p = os.path.join(OUT, "phuong-an", f"opt{o['n']:02d}-{v}.png")
            x = 10 + i * (W + 10)
            if os.path.exists(p):
                a = Image.open(p).convert("RGB"); r = max(W / a.width, H / a.height); a = a.resize((round(a.width * r), round(a.height * r)))
                im.paste(a.crop(((a.width - W) // 2, (a.height - H) // 2, (a.width - W) // 2 + W, (a.height - H) // 2 + H)), (x, y + 56))
            else:
                d.rectangle((x, y + 56, x + W, y + 56 + H), fill=(50, 50, 62))
        y += H + 62
    p = os.path.join(OUT, name); im.save(p, quality=90); print(p)


sheet(OPTIONS[:5], "chon-1-5.jpg"); sheet(OPTIONS[5:], "chon-6-10.jpg")
