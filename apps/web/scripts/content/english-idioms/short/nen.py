"""Nền của video dọc: python3 nen.py "<thành ngữ>" <tranh mực> <thư mục ra>   → nen.png, thanh.png (dùng với doc.sh)."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = os.environ.get("FONT_DIR", "/System/Library/Fonts/Supplemental")
W, H = 1080, 1920


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


def main():
    idiom, picture, out = sys.argv[1:4]
    page = Image.new("RGB", (W, H), "#14332F")
    d = ImageDraw.Draw(page)
    d.text((W / 2, 235), "Can you guess what it means?", font=font("Georgia Italic.ttf", 52), fill="#EDE6D3", anchor="mm")
    size = 108
    while d.textlength(idiom, font=font("Georgia Bold.ttf", size)) > W - 100:
        size -= 4
    d.text((W / 2, 360), idiom, font=font("Georgia Bold.ttf", size), fill="#F2C75C", anchor="mm")
    d.line((W / 2 - 90, 455, W / 2 + 90, 455), fill="#B08A3E", width=6)
    art = Image.open(picture).convert("RGB").resize((560, 312), Image.LANCZOS)
    mask = Image.new("L", art.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, art.width - 1, art.height - 1), 28, fill=255)
    page.paste(art, ((W - art.width) // 2, 1385), mask)
    d.text((W / 2, 1752), "limio.vn", font=font("Georgia Bold.ttf", 40), fill="#EDE6D3", anchor="mm")
    page.save(os.path.join(out, "nen.png"))
    Image.new("RGB", (W, 10), "#F2C75C").save(os.path.join(out, "thanh.png"))


if __name__ == "__main__":
    main()
