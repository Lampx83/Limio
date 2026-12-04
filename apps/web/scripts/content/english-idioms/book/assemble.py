"""Ráp sách lật thành một thư mục tĩnh (chạy trên máy nào cũng được, chỉ chép tệp):

    python3 assemble.py <thư mục dựng đã in> <thư mục video> <thư mục ra (mới)>

Thư mục video: intro.mp4, bai001a…d.mp4, ảnh bìa cùng tên .jpg và phụ đề bai001a…d.vtt (bản .khung.vtt của rosie.py). Ra index.html (nội dung trang, để đăng làm artifact),
xem.html (bọc sẵn doctype để mở trực tiếp), pages/, art/, videos/, posters/. Mọi đường dẫn tương đối, không gọi máy chủ nào
ngoài phông Google.
"""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent / "reader"
FILMS = ["intro", "bai001a", "bai001b", "bai001c", "bai001d"]


def cues(path):
    """Phụ đề VTT thành [[đầu, cuối, chữ]] (giây); không có tệp thì rỗng."""
    if not path.is_file():
        return []
    seconds = lambda stamp: round(sum(float(v) * k for v, k in zip(reversed(stamp.split(":")), (1, 60, 3600))), 3)
    found = re.findall(r"([\d:.]+) --> ([\d:.]+)[^\n]*\n(.+?)(?:\n\n|\Z)", path.read_text(), re.S)
    return [[seconds(a), seconds(b), " ".join(text.split())] for a, b, text in found]


def edition(out):
    """Mã của bản dựng, đổi khi bất kỳ trang, tranh hay phim nào đổi."""
    digest = hashlib.sha256()
    for path in sorted(p for name in ("pages", "art", "videos", "posters") for p in (out / name).iterdir()):
        digest.update(f"{path.parent.name}/{path.name}\0".encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()[:10]


def main(build, films, out):
    build, films, out = Path(build), Path(films), Path(out)
    book = json.loads((build / "book.json").read_text())
    quiz = json.loads((build / "quiz.json").read_text())
    missing = [str(films / f"{f}{ext}") for f in FILMS for ext in (".mp4", ".jpg") if not (films / f"{f}{ext}").is_file()]
    missing += [str(films / f"{f}.vtt") for f in FILMS[1:] if not cues(films / f"{f}.vtt")]
    if missing:
        sys.exit(f"thiếu: {missing}")
    for name in ("pages", "art", "videos", "posters"):
        (out / name).mkdir(parents=True, exist_ok=True)
    for page in book["pages"]:
        shutil.copy(build / "pages" / f"{page['n']:02d}.jpg", out / "pages")
    for n in range(1, 5):
        shutil.copy(build / "assets" / f"{n}.webp", out / "art")
    # bản đọc chữ lớn: ảnh nào được nhắc thì chép theo, đổi đường dẫn sang art/
    reading = json.loads((build / "read.json").read_text())
    assert len(reading) == len(book["pages"]), "read.json không khớp số trang"
    for page in book["pages"]:
        text = reading[page["n"] - 1]
        for name in re.findall(r'src="assets/([^"]+)"', text):
            shutil.copy(build / "assets" / name, out / "art")
        page["read"] = text.replace('src="assets/', 'src="art/')
    for f in FILMS:
        shutil.copy(films / f"{f}.mp4", out / "videos")
        shutil.copy(films / f"{f}.jpg", out / "posters")
    captions = {f: cues(films / f"{f}.vtt") for f in FILMS[1:]}

    def data(v):
        stamped = lambda text: re.sub(r'src="(art/[^"]+)"', rf'src="\1?v={v}"', text) if v else text
        pages = [{**page, "read": stamped(page["read"])} for page in book["pages"]]
        return {"v": v, "aspect": book["width"] / book["height"], "pages": pages, "captions": captions, **quiz}

    read = lambda name: (HERE / name).read_text()

    def render(v):
        html = read("reader.html")
        for slot, text in (("/*CSS*/", read("reader.css")), ("/*DATA*/", "window.BOOK = " + json.dumps(data(v)).replace("</", "<\\/") + ";"),
                           ("/*CORE*/", read("flip-core.js")), ("/*JS*/", read("reader.js"))):
            assert slot in html, slot
            html = html.replace(slot, text)
        return html

    # bản artifact có phiên bản riêng; bản đăng trên Limio gắn mã vào địa chỉ để trình duyệt không giữ trang cũ
    (out / "index.html").write_text(render(""))
    (out / "xem.html").write_text('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body style="margin:0">' + render(edition(out)) + "</body></html>")
    size = sum(p.stat().st_size for p in out.rglob("*") if p.is_file())
    print(f"đã ráp {out} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main(*sys.argv[1:4])
