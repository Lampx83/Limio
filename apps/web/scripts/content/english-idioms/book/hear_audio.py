"""Tải tiếng đọc từng thành ngữ của một Book từ bài web về thư mục ảnh của sách (nút «Hear it» trong sách lật).

    python3 hear_audio.py <thư mục ảnh> [--base https://limio.vn] [--content source/book1.json]

Bài web có sẵn một thẻ <audio> cho mỗi thành ngữ (theo thứ tự trong mục «Six idioms»); tệp lưu thành hear-<mã bài><a–f>.mp4,
ví dụ hear-601a.mp4. Chạy lại an toàn: tệp đã có thì bỏ qua. Số thẻ audio khác số thành ngữ thì dừng, không đoán.
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent


def audio_urls(item_html):
    return re.findall(r'<audio[^>]*\ssrc="([^"]+)"', item_html)


def plan(source):
    """[(tên tệp, đường dẫn trên web)] của mọi bài trong Book."""
    out = []
    for lesson in source["lessons"][1:]:
        number = int(re.match(r"Lesson (\d+)", lesson["title"]).group(1))
        urls = [u for item in lesson["items"] for u in audio_urls(item["payload"].get("html", ""))]
        if len(urls) != 6:
            raise SystemExit(f"Lesson {number}: có {len(urls)} thẻ audio, cần 6")
        out += [(f"hear-{600 + number}{'abcdef'[k]}.mp4", url) for k, url in enumerate(urls)]
    return out


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    target = Path(argv[0])
    base = argv[argv.index("--base") + 1] if "--base" in argv else "https://limio.vn"
    content = Path(argv[argv.index("--content") + 1]) if "--content" in argv else HERE / "source" / "book1.json"
    target.mkdir(parents=True, exist_ok=True)
    for name, path in plan(json.loads(content.read_text(encoding="utf-8"))):
        if (target / name).exists():
            continue
        request = urllib.request.Request(base + path, headers={"User-Agent": "curl/8"})
        with urllib.request.urlopen(request, timeout=60) as r:
            data = r.read()
        if len(data) < 2000:
            raise SystemExit(f"{name}: tệp quá nhỏ ({len(data)} byte)")
        (target / name).write_bytes(data)
        print("đã tải", name, len(data))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
