"""Bảng xem trước: 10 phương án trong một ảnh (khung nghĩa đen của mỗi phương án), ô chưa xong ghi rõ."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from options import OPTIONS
OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
F = lambda s: ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", s)
W, H, L = 768, 432, 96

lo, hi = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1, 10)
PARTS = ("den",) if len(sys.argv) < 4 else tuple(sys.argv[3].split(","))
sel = [o for o in OPTIONS if lo <= o["n"] <= hi]
im = Image.new("RGB", (W * 2 + 30, ((len(sel) + 1) // 2) * (H + L) + 10), (16, 16, 22)); d = ImageDraw.Draw(im)
done = 0
for i, o in enumerate(sel):
    x, y = 10 + (i % 2) * (W + 10), 10 + (i // 2) * (H + L)
    d.text((x, y + 10), f"{o['n']}. {o['name']}", font=F(32), fill=(255, 206, 48))
    t = o["style"]; f = F(23)
    while d.textlength(t, font=f) > W: t = t[:-2].rstrip() + "…"
    d.text((x, y + 54), t, font=f, fill=(215, 215, 228))
    p = os.path.join(OUT, "phuong-an", f"opt{o['n']:02d}-den.png")
    if os.path.exists(p):
        a = Image.open(p).convert("RGB"); r = max(W / a.width, H / a.height); a = a.resize((round(a.width * r), round(a.height * r)))
        ox, oy = (a.width - W) // 2, (a.height - H) // 2
        im.paste(a.crop((ox, oy, ox + W, oy + H)), (x, y + L)); done += 1
    else:
        d.rectangle((x, y + L, x + W, y + L + H - 6), fill=(44, 44, 56))
        d.text((x + W // 2 - 90, y + L + H // 2 - 20), "đang sinh…", font=F(34), fill=(170, 170, 185))
p = os.path.join(OUT, f"xem-truoc-{lo:02d}-{hi:02d}.jpg"); im.save(p, quality=90); print(p, f"{done}/{len(sel)}")
