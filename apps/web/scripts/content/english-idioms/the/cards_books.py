"""Dựng bộ thẻ flashcard giấy cho Book 2–35 trên 232 (thầy 18/12/2026: «flashcard Book 2–35», cùng khuôn thẻ Book 1 đã duyệt 10/12/2026).

    python3 cards_books.py [Book…]      # mặc định 2…35; Book đã dựng với cùng chữ, tranh, QR thì bỏ qua

Nguồn: ~/limio-test/the-books/the-b<N>.json và qr/ec<mã>.png do the/cards-from-books.ts làm trong container limio-test-node
(từ book<N>.json xuất từ CSDL, cùng nguồn dựng sách lật). Tranh của cụm nằm trong ~/idiom-book/vol/pics (232 không gọi được limio.vn:
tranh thiếu thì ghi vào thieu-tranh.txt để chép từ máy khác). Ra ~/idiom-film/the-books/book<N>/: the-book<N>-in.pdf (nhà in 96×60 mm,
xén 3 mm), the-book<N>-a4.pdf (in thử), png/ từng mặt. Bản cũ dời vào cu/<giờ>/, không xoá.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
SOURCE = os.path.join(HOME, "limio-test", "the-books")
PICS = os.path.join(HOME, "idiom-book", "vol", "pics")
OUT = os.path.join(HOME, "idiom-film", "the-books")
IMAGE = "vidgen-lesson:2"                       # có Pillow và phông Georgia
FONTS = "/usr/share/fonts/truetype/msttcorefonts:/usr/share/fonts/truetype/dejavu"


def picture_file(url, pics=PICS):
    """Đường dẫn tranh của thẻ trong thư mục đệm, hoặc None nếu chưa có."""
    path = os.path.join(pics, url.rsplit("/", 1)[-1])
    return path if os.path.exists(path) else None


def plan(cards, pics=PICS, qr=None):
    """([(thẻ, tệp tranh, tệp QR)], [phần còn thiếu]) — thiếu tranh hoặc QR thì thẻ đó chưa dựng được."""
    qr = qr or os.path.join(SOURCE, "qr")
    ready, missing = [], []
    for card in cards:
        art, code = picture_file(card["picture"], pics), os.path.join(qr, f"ec{card['code']}.png")
        for what, path in (("tranh", art), ("QR", code if os.path.exists(code) else None)):
            if not path:
                missing.append(f"{what} {card['code']} {card['picture'] if what == 'tranh' else ''}".strip())
        if art and os.path.exists(code):
            ready.append((card, art, code))
    return ready, missing


def stamp(ready, renderer):
    """Dấu của mọi thứ làm nên bộ thẻ: đổi chữ, tranh, QR hay khuôn thẻ thì dấu đổi."""
    h = hashlib.md5(renderer)
    for card, art, code in ready:
        h.update(json.dumps(card, sort_keys=True, ensure_ascii=False).encode())
        for path in (art, code):
            with open(path, "rb") as f:
                h.update(hashlib.md5(f.read()).digest())
    return h.hexdigest()[:12]


def render(ready, book):
    work = tempfile.mkdtemp(prefix=f"idiom-the-b{book}-")
    for folder in ("art", "qr", "ra"):
        os.makedirs(os.path.join(work, folder))
    for card, art, code in ready:
        shutil.copy(art, os.path.join(work, "art", card["code"] + ".webp"))
        shutil.copy(code, os.path.join(work, "qr"))
    with open(os.path.join(work, "the.json"), "w", encoding="utf-8") as f:
        json.dump([c for c, _, _ in ready], f, ensure_ascii=False)
    subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "FONT_DIR=" + FONTS,
                    "-v", f"{work}:/w", "-v", f"{HERE}:/code:ro", "--entrypoint", "python3", IMAGE,
                    "/code/render_cards.py", "/w/the.json", "/w/art", "/w/qr", "/w/ra"], check=True, timeout=1800)
    return os.path.join(work, "ra")


def put_in_place(new, live, tag):
    """Thay từng tệp của bộ thẻ bằng bản mới; bản cũ chuyển vào cu/<tag>/."""
    old = os.path.join(live, "cu", tag)
    os.makedirs(old, exist_ok=True)
    for name in os.listdir(new):
        target = os.path.join(live, name)
        if os.path.exists(target):
            os.replace(target, os.path.join(old, name))
        shutil.move(os.path.join(new, name), target)


def build(book, renderer, log=print):
    source = os.path.join(SOURCE, f"the-b{book}.json")
    if not os.path.exists(source):
        log(f"Book {book}: chưa có {source}")
        return False
    with open(source, encoding="utf-8") as f:
        cards = json.load(f)
    ready, missing = plan(cards)
    if missing:
        with open(os.path.join(SOURCE, "thieu-tranh.txt"), "a", encoding="utf-8") as f:
            f.write("".join(f"Book {book}: {m}\n" for m in missing))
        log(f"Book {book}: chưa đủ ({len(missing)} thiếu), chưa dựng: {missing[:3]}")
        return False
    live = os.path.join(OUT, f"book{book}")
    os.makedirs(live, exist_ok=True)
    now, state = stamp(ready, renderer), os.path.join(live, "stamp.txt")
    if os.path.exists(state) and open(state).read() == now:
        return False
    put_in_place(render(ready, book), live, time.strftime("%m%d-%H%M%S"))
    with open(state, "w") as f:
        f.write(now)
    log(f"Book {book}: xong {len(ready)} thẻ → {live}")
    return True


def main(argv):
    books = [int(x) for x in argv] or list(range(2, 36))
    with open(os.path.join(HERE, "render_cards.py"), "rb") as f:
        renderer = f.read()
    for book in books:
        try:
            build(book, renderer, lambda m: print(time.strftime("%H:%M"), m, flush=True))
        except Exception as e:                      # một Book lỗi thì ghi lại, làm tiếp Book khác
            print(time.strftime("%H:%M"), f"Book {book}: LỖI {type(e).__name__}: {e}"[:400], flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
