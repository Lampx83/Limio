"""Chân dung cử động cho mục «Meet Rosie's family» ở trang giới thiệu (thầy 11/12/2026: «mỗi lần vào web, hãy nhặt Rosie và 7 nhân vật
ngẫu nhiên… chỉ nhặt các nhân vật có video… nhân vật xuất hiện nhiều trong toàn bộ các book thì đưa lên trước… hình ảnh cũng lấy ngẫu nhiên»).

Chạy trên máy 232, trong vidgen-render:1 (có ffmpeg, numpy, Pillow):
  python3 gia_dinh_web.py <thư mục idiom-film> <thư mục assets sách lật Book 1 có live-<id>.mp4> <thư mục ra>

Ra family-<id>_b<N>.mp4 + family-<id>_b<N>-live.jpg (khổ 4:5, đi tới rồi đi lùi, không tiếng) cho mọi clip fam-<id>_b<N>-c2 đã có;
family-<id>.mp4 cho người của Book 1 chưa có trên web; gia-dinh.json ghi mỗi người xuất hiện trong bao nhiêu thành ngữ của cả bộ,
có video ở Book nào, trong Book đó diễn những thành ngữ nào. Không gọi Vidgen: chỉ dùng video đã có.
"""
import collections
import glob
import json
import os
import re
import shutil
import statistics
import subprocess
import sys

ON_WEB = ("rosie", "arthur", "claire", "ben", "oscar", "alfie", "june", "marmalade")   # đã có family-<id>*.mp4 trong web
PETS = ("marmalade", "biscuit", "pepper", "clover")
SKIP = {"maya_b2"}          # soát mắt 11/12: quay nghiêng, không nhìn máy
OUT_W, OUT_H = 400, 500
ROOMY = {"rosie": 0.9, "oscar": 1.05, "alfie": 0.85}       # đầu to và hay nghiêng, cúi: lấy rộng hơn để không cắt vào mặt


def base_of(who):
    return re.sub(r"_b\d+$", "", who)


def people_in(film):
    return {base_of(w) for shot in film.get("shots", []) for w in shot.get("who", [])}


def line_of(film, who, voices):
    """Câu thoại có thành ngữ do đúng người đó nói (nhận người nói qua giọng ghi trong kịch bản), không có thì None."""
    key = (film.get("hl") or film.get("idiom") or "").lower()
    for shot in film.get("shots", []):
        said = shot.get("en") or ""
        if key and key in said.lower() and voices.get(shot.get("voice")) == who:
            return said
    return None


def tally(books, voices):
    """books = {số Book: {mã phim: phim}} → ({người: số thành ngữ cả bộ}, {(người, Book): {"idioms": [...], "line": ...}})."""
    stories = collections.Counter()
    inside = {}
    for number in sorted(books):
        for key in sorted(books[number]):
            film = books[number][key]
            for who in people_in(film):
                stories[who] += 1
                entry = inside.setdefault((who, number), {"idioms": []})
                entry["idioms"].append(film["idiom"])
                said = line_of(film, who, voices)
                if said and "line" not in entry:
                    entry["line"] = said
    return stories, inside


def crop_box(top, bottom, centre, pet, width=1280, height=704, share=0.68):
    """Khung cắt 4:5 (x, y, rộng, cao): người lấy từ đầu tới ngang đùi, con vật lấy cả mình."""
    figure = bottom - top
    h = min(height, max(380, figure * (1.14 if pet else share)))
    y = top - h * 0.08
    w = h * 0.8
    x = min(max(centre - w / 2, 0), width - w)
    y = min(max(y, 0), height - h)
    even = lambda v: int(v) // 2 * 2    # noqa: E731
    return even(x), even(y), even(w), even(h)


def figure(frame):
    """(đỉnh đầu, đáy, tâm đầu) của nhân vật: phông nền trơn nên chỗ có đường nét là nhân vật."""
    import numpy as np
    from PIL import ImageFilter
    g = np.asarray(frame.convert("L").filter(ImageFilter.GaussianBlur(1.5)), dtype=float)
    gy, gx = np.gradient(g)
    edge = np.hypot(gx, gy) > 6
    width = g.shape[1]
    edge[:, :int(width * 0.14)] = False
    edge[:, int(width * 0.86):] = False
    busy = edge.sum(1) >= 8
    rows = [i for i in range(len(busy) - 5) if busy[i:i + 5].all()]
    top, bottom = rows[0], rows[-1] + 4
    head = np.where(edge[top:top + max(40, (bottom - top) // 4)])[1]
    return int(top), int(bottom), float(np.median(head))


def encode(clip, dst, work):
    """Cắt clip 16:9 thành chân dung 4:5; khung cắt tính trên năm thời điểm để đầu không lọt ra ngoài khi nhân vật cử động."""
    from PIL import Image
    found = []
    for i, at in enumerate(("0", "1.2", "2.4", "3.6", "4.6")):
        png = os.path.join(work, f"khung{i}.png")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", at, "-i", clip, "-frames:v", "1", png], check=True)
        found.append(figure(Image.open(png)))
    who = base_of(os.path.basename(clip)[4:].rsplit("-", 1)[0])
    x, y, w, h = crop_box(min(f[0] for f in found), statistics.median(f[1] for f in found),
                          statistics.median(f[2] for f in found), who in PETS, share=ROOMY.get(who, 0.68))
    vf = f"crop={w}:{h}:{x}:{y},scale={OUT_W}:{OUT_H}:flags=lanczos,setsar=1,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", clip, "-filter_complex", vf, "-an", "-c:v", "libx264", "-preset", "slow",
                    "-crf", "27", "-movflags", "+faststart", dst], check=True)


def poster(video, dst):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", video, "-frames:v", "1", "-q:v", "4", dst], check=True)


def load_books(home):
    sys.path.insert(0, os.path.join(home, "code", "film"))
    from lessons import LESSON_FILMS
    from series_cast import SERIES
    books = {1: {k: v for k, v in LESSON_FILMS.items() if re.fullmatch(r"bai60[1-5][a-f]", k)}}
    for path in glob.glob(os.path.join(home, "code-b", "film", "books", "b*.json")):
        data = json.load(open(path, encoding="utf-8"))
        books[int(data["book"])] = data.get("films") or {}
    return books, {c["voice"]: c["id"] for c in SERIES if c.get("voice")}


def main(home, book1_assets, out):
    work = os.path.join(out, "lam")
    os.makedirs(work, exist_ok=True)
    books, voices = load_books(home)
    stories, inside = tally(books, voices)
    have = collections.defaultdict(list)        # người → các Book có video
    for clip in sorted(glob.glob(os.path.join(home, "out-b", "clips", "fam-*_b*-c2.mp4"))):
        key = os.path.basename(clip)[4:-7]
        m = re.fullmatch(r"([a-z]+)_b(\d+)", key)
        if not m or key in SKIP:
            continue
        dst = os.path.join(out, f"family-{key}.mp4")
        if not os.path.exists(dst):
            encode(clip, dst, work)
            poster(dst, os.path.join(out, f"family-{key}-live.jpg"))
            print("xong", key, flush=True)
        have[m[1]].append(int(m[2]))
    for src in sorted(glob.glob(os.path.join(book1_assets, "live-*.mp4"))):
        who = os.path.basename(src)[5:-4]
        if who not in ON_WEB:
            shutil.copyfile(src, os.path.join(out, f"family-{who}.mp4"))
            poster(src, os.path.join(out, f"family-{who}-live.jpg"))
        have[who].append(1)
    cast = {who: {"stories": stories[who], "books": {str(n): inside.get((who, n), {"idioms": []}) for n in sorted(have[who])}}
            for who in sorted(have, key=lambda w: (-stories[w], w))}
    with open(os.path.join(out, "gia-dinh.json"), "w", encoding="utf-8") as f:
        json.dump(cast, f, ensure_ascii=False, indent=1)
    for who, c in cast.items():
        print(f"{who:12s} {c['stories']:4d} thành ngữ · video ở Book {', '.join(c['books'])}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
