#!/usr/bin/env python3
"""Dữ liệu cho trang «Duyệt nhanh» (duyet.html), chạy trên 232.

Đọc kịch bản bản đang chạy (~/idiom-film/code-b/film/books/bNN.json) và ảnh, phim hiện có (out-b),
ghi ra OUT (mặc định ~/idiom-duyet/out): duyet.html, duyet/index.json, duyet/bNN.json, duyetm/* (ảnh giữ cỡ gốc tới 1920 px, phim tới 1280 px).
Tên tệp nhẹ mang mã băm nội dung tệp gốc: ảnh vẽ lại là tệp mới, trang tự đưa cảnh về «chờ duyệt».
Chỉ đọc thư mục phim. Mô tả tiếng Việt do Qwen trên 232 dịch, nhớ lại ở OUT/../dich.json.

  python3 duyet_build.py [--no-translate]
"""
import glob
import hashlib
import json
import os
import shutil
import subprocess
import sys

FRAMES = ["den", "F", "T", "P"]
ROLES = ["nghĩa đen", "giải nghĩa", "dùng thành ngữ lần 1", "dùng thành ngữ lần 2"]
TEXTS = [("img", "img_vi"), ("before", "before_vi"), ("line", "line_vi"), ("after", "after_vi"), ("meaning", "meaning_vi")]
FILM = os.path.expanduser(os.environ.get("FILM_ROOT", "~/idiom-film"))
OUT = os.path.expanduser(os.environ.get("DUYET_OUT", "~/idiom-duyet/out"))
HERE = os.path.dirname(os.path.abspath(__file__))


def digest(path):
    with open(path, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()


def light(kind, src, code, part):
    """Bản nhẹ của một ảnh hay phim; trả đường dẫn tương đối, None nếu không có tệp gốc."""
    if not os.path.isfile(src):
        return None
    ext = "jpg" if kind == "f" else "mp4"
    rel = f"duyetm/{kind}-{code}-{part}-{digest(src)[:10]}.{ext}"
    dst = os.path.join(OUT, rel)
    if not os.path.isfile(dst):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        tmp = dst + ".tam." + ext
        args = ["-vf", "scale='min(1920,iw)':-2", "-frames:v", "1", "-q:v", "3"] if kind == "f" else [
            "-vf", "scale='min(1280,iw)':-2", "-c:v", "libx264", "-crf", "27", "-preset", "veryfast", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart"]
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, *args, tmp], check=True)
        os.replace(tmp, dst)
    return rel


def check_line(soat, key, path):
    """Kết quả máy soát, chỉ khi đúng bản ảnh đang có."""
    v = soat.get(key)
    if not v or not os.path.isfile(path):
        return ""
    with open(path, "rb") as f:
        if v.get("md5") != hashlib.md5(f.read()).hexdigest():
            return "chưa soát bản này"
    return "đạt" if v.get("ok") else "chưa đạt: " + "; ".join(v.get("problems") or [])


def book_scenes(book, soat):
    scenes = []
    for code, film in sorted(book.get("films", {}).items()):
        for i, shot in enumerate(film.get("shots", [])[:4]):
            src = os.path.join(FILM, "out-b", "khung-bai", f"{code}-{FRAMES[i]}.png")
            image = light("f", src, code, FRAMES[i])
            clip = light("c", os.path.join(FILM, "out-b", "clips", f"{code}-c{i + 1}.mp4"), code, i + 1)
            if not image and not clip:
                continue
            scenes.append(dict(
                code=code, lesson=int(code[3:-1]) - 600, n=i + 1, frame=FRAMES[i], role=ROLES[i],
                idiom=film.get("idiom", ""), meaning=film.get("en", ""), img=shot.get("img", ""), before=shot.get("before", ""),
                line=shot.get("en", ""), after=shot.get("after", ""), image=image, clip=clip,
                check=check_line(soat, f"{code}-{FRAMES[i]}", src)))
    return scenes


def translate(strings, chat, parse, cache_path, size=20):
    """Dịch phần chưa có; một lô hỏng thì bỏ qua lô đó (trang hiện tiếng Anh), lượt sau dịch tiếp."""
    cache = {}
    if os.path.isfile(cache_path):
        with open(cache_path, encoding="utf-8") as f:
            cache = json.load(f)
    todo = sorted({s for s in strings if s and s not in cache})
    for start in range(0, len(todo), size):
        batch = todo[start:start + size]
        prompt = (
            "Dịch từng mục tiếng Anh dưới đây sang tiếng Việt tự nhiên, dễ đọc, để người duyệt so với bức tranh. "
            "Giữ đủ số người, số con vật, màu quần áo; không thêm, không bớt chi tiết; bỏ dấu chấm phẩy thừa. "
            "Trả về DUY NHẤT một mảng JSON gồm đúng " + str(len(batch)) + " chuỗi, theo đúng thứ tự.\n\n"
            + json.dumps(batch, ensure_ascii=False))
        try:
            got = parse(chat(prompt, temperature=0.2, max_tokens=6000))
            if not isinstance(got, list) or len(got) != len(batch):
                raise ValueError(f"trả {len(got) if isinstance(got, list) else 'không phải mảng'} mục")
        except Exception as e:
            print(f"lô {start // size + 1}: bỏ qua ({e})", flush=True)
            continue
        cache.update({en: str(vi).strip() for en, vi in zip(batch, got)})
        tmp = cache_path + ".tam"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)
        os.replace(tmp, cache_path)
        print(f"dịch {min(start + size, len(todo))}/{len(todo)}", flush=True)
    return cache


def main():
    soat_path = os.path.join(FILM, "out-b", "soat.json")
    soat = {}
    if os.path.isfile(soat_path):
        with open(soat_path, encoding="utf-8") as f:
            soat = json.load(f)
    books = []
    for path in sorted(glob.glob(os.path.join(FILM, "code-b", "film", "books", "b[0-9][0-9].json"))):
        with open(path, encoding="utf-8") as f:
            book = json.load(f)
        scenes = book_scenes(book, soat)
        if scenes:
            books.append((int(book["book"]), book.get("name", ""), scenes))
    cache_path = os.path.join(os.path.dirname(OUT), "dich.json")
    if "--no-translate" in sys.argv:
        cache = {}
        if os.path.isfile(cache_path):
            with open(cache_path, encoding="utf-8") as f:
                cache = json.load(f)
    else:
        sys.path.insert(0, os.path.join(FILM, "code-b", "film"))
        from book_gen import chat, parse_json
        cache = translate([s[en] for _, _, sc in books for s in sc for en, _ in TEXTS], chat, parse_json, cache_path)
    os.makedirs(os.path.join(OUT, "duyet"), exist_ok=True)
    index = []
    for n, name, scenes in books:
        for s in scenes:
            for en, vi in TEXTS:
                s[vi] = cache.get(s[en], "")
        rel = f"duyet/b{n:02d}.json"
        with open(os.path.join(OUT, rel), "w", encoding="utf-8") as f:
            json.dump({"book": n, "scenes": scenes}, f, ensure_ascii=False)
        index.append({"book": n, "name": name, "scenes": len(scenes), "file": rel})
    with open(os.path.join(OUT, "duyet", "index.json"), "w", encoding="utf-8") as f:
        json.dump({"books": index}, f, ensure_ascii=False)
    shutil.copyfile(os.path.join(HERE, "duyet.html"), os.path.join(OUT, "duyet.html"))
    all_scenes = [s for _, _, sc in books for s in sc]
    print(f"{len(index)} Book, {len(all_scenes)} cảnh, {sum(bool(s['image']) for s in all_scenes)} ảnh, "
          f"{sum(bool(s['clip']) for s in all_scenes)} phim, {sum(bool(s['img_vi']) for s in all_scenes)} cảnh có mô tả tiếng Việt")


if __name__ == "__main__":
    main()
