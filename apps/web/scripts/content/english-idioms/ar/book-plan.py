"""Bước 1b dựng tệp nhận diện: thêm tranh của SÁCH vào kế hoạch dựng.

Tranh in trong sách lật (art/<bài>-<thứ tự>.webp) là bản vẽ mực riêng, khác tranh trong trang bài học; người học chĩa
camera vào sách in thì phải nhận ra tranh sách. Mỗi bài giữ nguyên các tranh cũ (cùng thứ tự, nên số thứ tự trong
.mind của thẻ cũ không đổi) và nối thêm 6 tranh sách vào cuối.

    python3 book-plan.py <thư mục tranh cũ có plan.json> <thư mục sách lật có art/ và pages/> <thư mục kết quả>

Chạy trên máy chủ (cần ffmpeg). Kết quả dùng thay thư mục tranh cũ cho compile.py và verify.py. Mục `page` là ảnh cả
trang sách, để verify.py thử cả cảnh «chụp trang sách» chứ không chỉ riêng bức tranh.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

old, book, out = (Path(a).resolve() for a in sys.argv[1:4])
extra = json.loads((Path(__file__).parent / "book-pictures.json").read_text(encoding="utf-8"))
out.mkdir(parents=True, exist_ok=True)
plan = json.loads((old / "plan.json").read_text(encoding="utf-8"))
for f in old.glob("*.png"):
    shutil.copy(f, out / f.name)
for number, lesson in enumerate(plan, 1):
    for pic in (e for e in extra if e["art"].startswith(f"{number}-")):
        png, page = f"book-{pic['art']}.png", f"page-{pic['page']}.jpg"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(book / "art" / f"{pic['art']}.webp"), "-vf", "scale=640:-1", str(out / png)], check=True)
        shutil.copy(book / "pages" / f"{pic['page']}.jpg", out / page)
        lesson["targets"].append({"term": pic["term"], "file": png, "page": page})
(out / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
print(sum(len(l["targets"]) for l in plan), "tranh trong", len(plan), "bài")
