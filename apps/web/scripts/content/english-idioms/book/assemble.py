"""Ráp sách lật thành một thư mục tĩnh (chạy trên máy nào cũng được, chỉ chép tệp):

    python3 assemble.py <thư mục dựng đã in> <thư mục video> <thư mục ra (mới)> [ui.json]

ui.json (tuỳ chọn, cho sách ngôn ngữ khác): {"lang": "vi", "replace": {"chữ giao diện gốc": "chữ mới"}} áp lên reader.html/css/js.

Phim của sách khai ở quiz.json (films). Thư mục video chứa <mã>.mp4 và <mã>.jpg (phụ đề đã in sẵn trong phim); phim nào
chưa có thì sách vẫn ráp, ảnh chờ lấy khung hình assets/phim-<mã>.jpg, sách lật báo phim đang làm. Ra index.html (nội dung trang, để đăng làm artifact),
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


def edition(out):
    """Mã của bản dựng, đổi khi bất kỳ trang, tranh hay phim nào đổi."""
    digest = hashlib.sha256()
    for path in sorted(p for name in ("pages", "art", "videos", "posters", "audio") for p in (out / name).iterdir()):
        digest.update(f"{path.parent.name}/{path.name}\0".encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()[:10]


def main(build, films, out, ui=None):
    build, films, out = Path(build), Path(films), Path(out)
    ui = json.loads(Path(ui).read_text()) if ui else {"lang": "en", "replace": {}}
    book = json.loads((build / "book.json").read_text())
    quiz = json.loads((build / "quiz.json").read_text())
    posters = {f: next((p for p in (films / f"{f}.jpg", build / "assets" / f"phim-{f}.jpg") if p.is_file()), None) for f in quiz["films"]}
    missing = [f for f, poster in posters.items() if poster is None]
    if missing:
        sys.exit(f"thiếu ảnh chờ của phim: {missing}")
    for name in ("pages", "art", "videos", "posters", "audio"):
        (out / name).mkdir(parents=True, exist_ok=True)
    for hear in sorted((build / "assets").glob("hear-*.mp4")):      # tiếng đọc từng thành ngữ (nút «Hear it»)
        shutil.copy(hear, out / "audio" / hear.name.removeprefix("hear-"))
    for live in sorted((build / "assets").glob("live-*.mp4")):     # chân dung sống (live_faces.py)
        shutil.copy(live, out / "videos")
    for studio in sorted(films.glob("*-studio.*")):                 # «Song studio»: hình nền không chữ + lời có mốc từng chữ (studio_assets.py)
        shutil.copy(studio, out / "videos")
    for page in book["pages"]:
        shutil.copy(build / "pages" / f"{page['n']:02d}.jpg", out / "pages")
    # bản đọc chữ lớn: ảnh nào được nhắc thì chép theo, đổi đường dẫn sang art/
    reading = json.loads((build / "read.json").read_text())
    assert len(reading) == len(book["pages"]), "read.json không khớp số trang"
    for page in book["pages"]:
        text = reading[page["n"] - 1]
        for name in re.findall(r'src="assets/([^"]+)"', text):
            shutil.copy(build / "assets" / name, out / "art")
        page["read"] = text.replace('src="assets/', 'src="art/')
    for f, poster in posters.items():
        if (films / f"{f}.mp4").is_file():
            shutil.copy(films / f"{f}.mp4", out / "videos")
        shutil.copy(poster, out / "posters" / f"{f}.jpg")

    def data(v):
        stamped = lambda text: re.sub(r'src="(art/[^"]+)"', rf'src="\1?v={v}"', text) if v else text
        pages = [{**page, "read": stamped(page["read"])} for page in book["pages"]]
        return {"v": v, "aspect": book["width"] / book["height"], "pages": pages, **quiz}

    def read(name):
        text = (HERE / name).read_text()
        for src, dst in sorted(ui["replace"].items(), key=lambda kv: -len(kv[0])):
            text = text.replace(src, dst)
        return text

    def render(v):
        html = read("reader.html")
        for slot, text in (("/*CSS*/", read("reader.css")), ("/*DATA*/", "window.BOOK = " + json.dumps(data(v)).replace("</", "<\\/") + ";"),
                           ("/*CORE*/", read("flip-core.js")), ("/*JS*/", read("reader.js"))):
            assert slot in html, slot
            html = html.replace(slot, text)
        return html

    # bản artifact có phiên bản riêng; bản đăng trên Limio gắn mã vào địa chỉ để trình duyệt không giữ trang cũ
    (out / "index.html").write_text(render(""))
    (out / "xem.html").write_text('<!doctype html><html lang="' + ui["lang"] + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body style="margin:0">' + render(edition(out)) + "</body></html>")
    size = sum(p.stat().st_size for p in out.rglob("*") if p.is_file())
    print(f"đã ráp {out} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main(*sys.argv[1:5])
