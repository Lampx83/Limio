"""Dựng file in bộ thẻ flashcard một Book (thầy duyệt mẫu 10/12/2026). Chạy trên máy có Pillow, phông Georgia: macOS, hoặc Linux
với FONT_DIR trỏ tới msttcorefonts và dejavu (auto_cards.py tự chạy như vậy trên 232).

    python3 render_cards.py <the.json> <thư mục tranh <mã>.webp> <thư mục QR ec<mã>.png> <thư mục ra>

Ra:  the-book1-in.pdf    cho nhà in: mỗi trang một mặt thẻ, 96 × 60 mm (thẻ 90 × 54 mm, xén 3 mm), mặt trước rồi mặt sau;
                         hai trang cuối là thẻ luật chơi.
     the-book1-a4.pdf    in thử ở nhà: khổ A4, 10 thẻ một tờ, in hai mặt lật theo cạnh dài.
     png/                từng mặt thẻ (không có lề xén), để soát và quét thử mã.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

K = 18                                                  # px mỗi mm (457 dpi)
mm = lambda v: round(v * K)
W, H, BLEED = mm(90), mm(54), mm(3)
INK, GOLD, GREY, BODY, BACK = "#14332F", "#B08A3E", "#7A746A", "#4A453D", "#FFFDF6"
FONTS = os.environ.get("FONT_DIR", "/System/Library/Fonts/Supplemental")


def font_path(name):
    """Tìm phông trong các thư mục FONT_DIR. Linux đặt tên có gạch dưới và không có Arial Unicode (dùng DejaVu Sans, đủ chữ phiên âm)."""
    names = [name, name.replace(" ", "_")] + (["DejaVuSans.ttf"] if name == "Arial Unicode.ttf" else [])
    for folder in FONTS.split(os.pathsep):
        for candidate in names:
            path = os.path.join(folder, candidate)
            if os.path.exists(path):
                return path
    raise SystemExit(f"thiếu phông {name} trong {FONTS}")


def font(name, pt):
    return ImageFont.truetype(font_path(name), round(pt * 0.3528 * K))


def wrap(d, text, f, width):
    lines, line = [], ""
    for word in text.split():
        longer = (line + " " + word).strip()
        if d.textlength(longer, font=f) <= width or not line:
            line = longer
        else:
            lines.append(line)
            line = word
    return lines + [line]


def fit(d, text, name, size, width):
    while d.textlength(text, font=font(name, size)) > width:
        size -= .5
    return font(name, size)


def front(card, art_path):
    art = Image.open(art_path).convert("RGB")
    paper = art.getpixel((8, 8))
    side = Image.new("RGB", (W, H), paper)
    width = mm(75)
    height = round(width * art.height / art.width)
    soft = Image.new("L", (width, height), 0)
    ImageDraw.Draw(soft).rectangle((mm(2.5), mm(1.5), width - mm(2.5), height - mm(1.5)), fill=255)
    side.paste(art.resize((width, height), Image.LANCZOS), ((W - width) // 2, mm(.8)), soft.filter(ImageFilter.GaussianBlur(mm(.7))))
    d = ImageDraw.Draw(side)
    d.text((W / 2, mm(48.3)), card["name"], font=fit(d, card["name"], "Georgia Bold.ttf", 17, mm(82)), fill=INK, anchor="mm")
    lesson = (card["number"] - 1) // 6 + 1
    d.text((mm(4), mm(4)), f"{lesson}.{(card['number'] - 1) % 6 + 1}", font=font("Georgia.ttf", 7), fill=GOLD, anchor="lm")
    return side


def back(card, qr_path, total):
    x, col, indent = mm(4.5), mm(54.5), mm(2.6)
    for k in (1, .97, .94, .91, .88, .85, .82, .8, .77, .74):       # thẻ nhiều chữ thì thu cỡ chữ cho vừa
        side = Image.new("RGB", (W, H), BACK)
        d = ImageDraw.Draw(side)
        d.text((x, mm(4)), card["name"], font=fit(d, card["name"], "Georgia Bold.ttf", 12, col), fill=INK, anchor="la")
        d.text((x, mm(9.2)), card["ipa"], font=fit(d, card["ipa"], "Arial Unicode.ttf", 7.5, col), fill=GREY, anchor="la")
        d.line((x, mm(14), x + mm(10), mm(14)), fill=GOLD, width=mm(.5))
        y = mm(16.2)
        f = font("Georgia.ttf", 9.5 * k)
        for line in wrap(d, card["meaning"], f, col):
            d.text((x, y), line, font=f, fill=INK, anchor="la")
            y += mm(4.2 * k)
        y += mm(1.9 * k)
        f = font("Georgia Italic.ttf", 7.6 * k)
        for example in card["examples"]:
            d.ellipse((x, y + mm(1.1 * k), x + mm(1), y + mm(1.1 * k) + mm(1)), fill=GOLD)
            for line in wrap(d, example, f, col - indent):
                d.text((x + indent, y), line, font=f, fill=BODY, anchor="la")
                y += mm(3.4 * k)
            y += mm(1 * k)
        if y <= mm(48):
            break
    else:
        raise SystemExit(f"thẻ {card['code']} {card['name']}: chữ không vừa")
    d.text((x, mm(51.4)), f"English Idioms  ·  Book {card['book']}  ·  card {card['number']} of {total}", font=font("Georgia.ttf", 5.5), fill=GREY, anchor="ls")

    # khung mã QR: viền vàng đôi, nhãn xanh vắt qua đáy khung
    fx, fy, fw, fh = mm(61.5), mm(10), mm(24.5), mm(28)
    d.rounded_rectangle((fx, fy, fx + fw, fy + fh), mm(3.2), fill=BACK, outline=GOLD, width=mm(.45))
    d.rounded_rectangle((fx + mm(.9), fy + mm(.9), fx + fw - mm(.9), fy + fh - mm(.9)), mm(2.5), outline="#E3D3AE", width=mm(.2))
    size = mm(21.5)
    side.paste(Image.open(qr_path).convert("RGB").resize((size, size), Image.LANCZOS), (fx + (fw - size) // 2, fy + mm(1.8)))
    cx = fx + fw // 2
    d.rounded_rectangle((cx - mm(10.5), fy + fh - mm(2.6), cx + mm(10.5), fy + fh + mm(2.6)), mm(2.6), fill=INK)
    d.text((cx, fy + fh), "Scan me", font=font("Georgia Bold.ttf", 7.5), fill=BACK, anchor="mm")
    d.text((cx, fy + fh + mm(4.4)), "listen · watch · practise", font=font("Georgia Italic.ttf", 6), fill=GREY, anchor="ma")
    return side


def rules_front(total):
    side = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(side)
    d.text((W / 2, mm(15)), "Guess the idiom", font=font("Georgia Bold.ttf", 20), fill="#F2C75C", anchor="mm")
    d.line((W / 2 - mm(8), mm(23), W / 2 + mm(8), mm(23)), fill=GOLD, width=mm(.5))
    for i, line in enumerate([f"2–6 players · these {total} cards", "One player takes a card and keeps it hidden.", "Give the three clues on the other side, one by one.", "Whoever says the idiom first gets the points."]):
        d.text((W / 2, mm(29.5 + 5.2 * i)), line, font=font("Georgia.ttf" if i else "Georgia Italic.ttf", 8.5), fill="#EDE6D3", anchor="mm")
    return side


def rules_back():
    side = Image.new("RGB", (W, H), BACK)
    d = ImageDraw.Draw(side)
    rows = [("1", "Act it out. No words!", "3 points"), ("2", "Read the meaning aloud.", "2 points"), ("3", "Show the picture, thumb over the words.", "1 point")]
    d.text((mm(6), mm(7)), "Clues, in this order", font=font("Georgia Bold.ttf", 10), fill=INK, anchor="lm")
    for i, (number, what, points) in enumerate(rows):
        y = mm(15.5 + 8 * i)
        d.ellipse((mm(6), y - mm(2.4), mm(10.8), y + mm(2.4)), fill=INK)
        d.text((mm(8.4), y), number, font=font("Georgia Bold.ttf", 7.5), fill=BACK, anchor="mm")
        d.text((mm(13.5), y), what, font=font("Georgia.ttf", 8), fill=INK, anchor="lm")
        d.text((mm(84), y), points, font=font("Georgia Bold.ttf", 8), fill=GOLD, anchor="rm")
    d.line((mm(6), mm(37.5), mm(84), mm(37.5)), fill="#E3D3AE", width=mm(.25))
    d.text((mm(6), mm(42)), "Say your own sentence with the idiom: 1 extra point.", font=font("Georgia Italic.ttf", 8), fill=BODY, anchor="lm")
    d.text((mm(6), mm(47.5)), "Then the next player takes a card. Most points wins.", font=font("Georgia.ttf", 8), fill=BODY, anchor="lm")
    return side


def with_bleed(side):
    page = Image.new("RGB", (W + 2 * BLEED, H + 2 * BLEED), side.getpixel((2, H // 2)))
    page.paste(side, (BLEED, BLEED))
    return page


def a4_sheets(pairs):
    """10 thẻ một tờ (2 cột × 5 hàng). Mặt sau đổi chỗ hai cột để khi lật theo cạnh dài thì khớp mặt trước."""
    page_w, page_h = mm(210), mm(297)
    left, top = (page_w - 2 * W) // 2, (page_h - 5 * H) // 2
    pages = []
    for start in range(0, len(pairs), 10):
        for face in (0, 1):
            page = Image.new("RGB", (page_w, page_h), "white")
            d = ImageDraw.Draw(page)
            for i, pair in enumerate(pairs[start:start + 10]):
                column, row = i % 2, i // 2
                if face == 1:
                    column = 1 - column
                page.paste(pair[face], (left + column * W, top + row * H))
            for c in range(3):                                  # vạch cắt ở lề
                d.line((left + c * W, top - mm(7), left + c * W, top - mm(2)), fill="black", width=2)
                d.line((left + c * W, top + 5 * H + mm(2), left + c * W, top + 5 * H + mm(7)), fill="black", width=2)
            for r in range(6):
                d.line((left - mm(7), top + r * H, left - mm(2), top + r * H), fill="black", width=2)
                d.line((left + 2 * W + mm(2), top + r * H, left + 2 * W + mm(7), top + r * H), fill="black", width=2)
            pages.append(page)
    return pages


def save_pdf(pages, path):
    Image.init()                                        # PDF của Pillow nén trang bằng JPEG, phải nạp bộ ghi JPEG trước
    pages[0].save(path, save_all=True, append_images=pages[1:], resolution=K * 25.4, quality=93)


def main():
    cards_file, art_dir, qr_dir, out = sys.argv[1:5]
    cards = json.load(open(cards_file, encoding="utf-8"))
    os.makedirs(os.path.join(out, "png"), exist_ok=True)
    pairs = []
    for card in cards:
        pair = (front(card, os.path.join(art_dir, card["code"] + ".webp")), back(card, os.path.join(qr_dir, f"ec{card['code']}.png"), len(cards)))
        for side, name in zip(pair, ("truoc", "sau")):
            side.save(os.path.join(out, "png", f"{card['number']:02d}-{card['code']}-{name}.png"))
        pairs.append(pair)
    rules = (rules_front(len(cards)), rules_back())
    for side, name in zip(rules, ("truoc", "sau")):
        side.save(os.path.join(out, "png", f"99-luat-{name}.png"))
    pairs.append(rules)
    book = cards[0]["book"]
    save_pdf([with_bleed(side) for pair in pairs for side in pair], os.path.join(out, f"the-book{book}-in.pdf"))
    save_pdf(a4_sheets(pairs), os.path.join(out, f"the-book{book}-a4.pdf"))
    print(len(cards), "thẻ + 1 thẻ luật chơi →", out)


if __name__ == "__main__":
    main()
