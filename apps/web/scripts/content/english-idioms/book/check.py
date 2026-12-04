"""Kiểm bản đã in (chạy trên máy có opencv và pypdf, việc nhẹ):

    python3 check.py <thư mục dựng, đã có pages/ và book.pdf từ render.py>

Giải mã thử mọi mã QR trên ảnh trang và so với đường dẫn in cạnh mã, rồi ghi TrimBox/BleedBox cho nhà in
(ra book-print.pdf). Mã nào không đọc được thì dừng với mã lỗi.
"""
import re
import sys
from pathlib import Path

import cv2
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject

BLEED_PT = 3 * 72 / 25.4


def expected(html):
    pages = re.findall(r'<section class="page [^>]*?data-page="(\d+)"[^>]*>(.*?)</section>', html, re.S)
    return {int(n): set(re.findall(r'class="qr-url">limio\.vn/q/([a-z0-9]+)<', body)) for n, body in pages}


def decoded(path):
    image = cv2.imread(str(path))
    found = set()
    for scale in (1.0, 0.75, 0.5):
        resized = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        ok, texts, _, _ = cv2.QRCodeDetector().detectAndDecodeMulti(resized)
        if ok:
            found |= {t for t in texts if t}
        single = cv2.QRCodeDetector().detectAndDecode(resized)[0]
        if single:
            found.add(single)
    return found


def main(folder):
    base = Path(folder)
    wanted = expected((base / "book.html").read_text())
    bad = []
    count = 0
    for n, codes in sorted(wanted.items()):
        if not codes:
            continue
        got = decoded(base / "pages" / f"{n:02d}.jpg")
        want = {f"https://limio.vn/q/{c}" for c in codes}
        count += len(want & got)
        if want != got:
            bad.append((n, sorted(want), sorted(got)))
    writer = PdfWriter(clone_from=PdfReader(base / "book.pdf"))
    for page in writer.pages:
        m = page.mediabox
        page.bleedbox = RectangleObject(m)
        page.trimbox = RectangleObject([float(m.left) + BLEED_PT, float(m.bottom) + BLEED_PT, float(m.right) - BLEED_PT, float(m.top) - BLEED_PT])
    writer.write(base / "book-print.pdf")
    w, h = float(writer.pages[0].mediabox.width) * 25.4 / 72, float(writer.pages[0].mediabox.height) * 25.4 / 72
    print(f"{len(writer.pages)} trang PDF, khổ cả lề tràn {w:.1f} × {h:.1f} mm; đọc được {count} mã QR; sai: {bad or 'không'}")
    sys.exit(1 if bad or len(writer.pages) != len(wanted) else 0)


if __name__ == "__main__":
    main(sys.argv[1])
