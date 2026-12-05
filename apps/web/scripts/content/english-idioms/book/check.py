"""Kiểm bản đã in (chạy trên máy có opencv và pypdf, việc nhẹ):

    python3 check.py <thư mục dựng, đã có print-pages/, qr.json và book.pdf từ render.py>

Giải mã thử mọi mã QR trên ảnh trang bản in và so với đường dẫn in cạnh mã, rồi ghi TrimBox/BleedBox cho nhà in
(ra book-print.pdf). Mã nào không đọc được thì dừng với mã lỗi.
"""
import html as htmllib
import json
import re
import sys
from pathlib import Path

import cv2
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject

BLEED_PT = 3 * 72 / 25.4


def expected(html):
    pages = re.findall(r'<section class="page [^>]*?data-page="(\d+)"[^>]*>(.*?)</section>', html, re.S)
    return {int(n): {f"https://limio.vn/q/{c}" for c in re.findall(r'class="qr-url">limio\.vn/q/([a-z0-9]+)<', body)}
            | {htmllib.unescape(u) for u in re.findall(r'<a class="source" href="([^"]+)"', body)} for n, body in pages}


def decoded(path, boxes):
    """Đọc cả trang, rồi cắt riêng từng ô mã phóng lên: trang nhiều mã nhỏ thì bộ dò cả trang hay bỏ sót."""
    image = cv2.imread(str(path))
    h, w = image.shape[:2]
    found = set()
    for box in boxes:
        pad = box["w"] * w * 0.12
        crop = image[max(0, int(box["y"] * h - pad)):int((box["y"] + box["h"]) * h + pad), max(0, int(box["x"] * w - pad)):int((box["x"] + box["w"]) * w + pad)]
        for scale in (1.0, 1.5, 2.0, 0.75):
            text = cv2.QRCodeDetector().detectAndDecode(cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC))[0]
            if text:
                found.add(text)
                break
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
    boxes = json.loads((base / "qr.json").read_text())
    bad = []
    count = 0
    for n, want in sorted(wanted.items()):
        if not want:
            continue
        got = decoded(base / "print-pages" / f"{n:02d}.jpg", boxes.get(str(n), []))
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
