"""Chạy trên 232 sau khi thay một thành ngữ của Book 1: chờ bài học trên web có tranh mới (máy tự gắn tranh trên 224 vẽ và soát),
rồi thay tranh của cụm trong sách lật và thẻ. auto_book.py, auto_cards.py thấy tệp đổi thì tự dựng lại. Tranh cũ cất lại, không xoá.

    nohup python3 -u cho_tranh.py 604d 4-4 "cross that bridge when one comes to it" > cho-tranh.log 2>&1 &
"""
import html
import os
import re
import shutil
import sys
import time
import urllib.request

SITE = "https://limio.vn"
ART = os.path.expanduser("~/limio-test/in/assets30")
KEEP = os.path.expanduser("~/idiom-film/giu-lai-1012")
EVERY = 900


def picture_of(page, idiom):
    """Địa chỉ tranh của cụm trên trang thẻ công khai; None khi chưa có."""
    for tag in re.findall(r"<img\b[^>]*>", page):
        alt, src = re.search(r'\balt="([^"]*)"', tag), re.search(r'\bsrc="(/api/lesson-media/images/[^"]+\.webp)"', tag)
        if alt and src and html.unescape(alt[1]) == idiom:
            return src[1]
    return None


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "limio-idiom-tools/1.0"})
    with urllib.request.urlopen(request, timeout=60) as r:
        return r.read()


def main(code, art, idiom):
    while True:
        try:
            src = picture_of(get(f"{SITE}/cards/english-idioms/{code}").decode(), idiom)
            if src:
                data = get(SITE + src)
                if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
                    break
        except OSError as e:
            print(time.strftime("%d/%m %H:%M"), "chưa đọc được trang:", e, flush=True)
        time.sleep(EVERY)
    target = os.path.join(ART, f"{art}.webp")
    os.makedirs(KEEP, exist_ok=True)
    if os.path.exists(target):
        shutil.copy(target, os.path.join(KEEP, f"{art}.cu-{int(time.time())}.webp"))
    with open(target + ".tmp", "wb") as f:
        f.write(data)
    os.replace(target + ".tmp", target)
    print(time.strftime("%d/%m %H:%M"), "đã thay tranh", art, "bằng", src, flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:4])
