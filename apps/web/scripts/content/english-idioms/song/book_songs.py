"""Lời bài hát từng Lesson của Book 2–35 → dạng sách lật dựng (book/songs.ts `Song`), chạy trên 232.

    python3 book_songs.py <số Book> <đường dẫn ra .json>

Chỉ bài đã có video nén cho sách (out/lessons/sach/book<B>-l<J>.mp4 và .jpg: auto_song.py làm khi đủ clip phim) mới được ghi; trang «Sing along» của
Lesson chưa có video thì chưa có. Thành ngữ trong lời viết `{chữ trong bài|<Lesson>.<thứ tự>}` để sách in đậm kèm số trang (như Book 1 trong songs.ts).
Điệp khúc in một lần, các lần sau để trống (lines: []).
"""
import json
import os
import re
import sys

SONG = os.path.join(os.path.expanduser("~"), "song")


def mark(line, phrase, tag):
    """Bọc cụm hát trong dòng bằng {cụm|tag}, giữ nguyên chữ hoa và dấu câu giữa các chữ. Không thấy cụm thì trả dòng như cũ."""
    words = re.findall(r"[A-Za-z0-9’']+", phrase.replace("'", "’"))
    if not words:
        return line
    pattern = r"(?<![A-Za-z’'])" + r"[^A-Za-z0-9’']+".join(re.escape(w).replace("’", "[’']") for w in words) + r"(?![A-Za-z])"
    return re.sub(pattern, lambda m: "{" + m[0] + "|" + tag + "}", line, count=1, flags=re.I)


def sections(text):
    out = []
    for raw in text.splitlines():
        line = raw.strip()
        m = re.fullmatch(r"\[(.+)\]", line)
        if m:
            out.append({"label": m[1], "lines": []})
        elif line and out:
            out[-1]["lines"].append(line)
    return out


def to_song(lyrics, config, lesson):
    """Song của Lesson `lesson` (số trong Book, 1–5) từ lời .txt và cấu hình .json (title, idioms[sung])."""
    verses, seen = [], False
    for sec in sections(lyrics):
        lines = list(sec["lines"])
        for k, idiom in enumerate(config["idioms"], 1):
            lines = [mark(l, idiom["sung"], f"{lesson}.{k}") if "{" not in l or idiom["sung"] not in l else l for l in lines]
        if sec["label"] == "Chorus":
            verses.append({"label": "Chorus", "lines": [] if seen else lines})
            seen = True
        else:
            verses.append({"label": sec["label"], "lines": lines})
    return {"title": config["title"], "about": f"The song of Lesson {lesson}.", "verses": verses}


def collect(book, root=SONG):
    """{Lesson: Song} của những Lesson Book `book` đã có video bài hát cho sách."""
    out = {}
    for j in range(1, 6):
        stem = f"book{book}-l{j}"
        files = [os.path.join(root, "in/lessons", stem + ".txt"), os.path.join(root, "in/lessons", stem + ".json"),
                 os.path.join(root, "out/lessons/sach", stem + ".mp4"), os.path.join(root, "out/lessons/sach", stem + ".jpg")]
        if all(os.path.exists(f) for f in files):
            with open(files[0], encoding="utf-8") as f:
                lyrics = f.read()
            with open(files[1], encoding="utf-8") as f:
                out[j] = to_song(lyrics, json.load(f), j)
    return out


if __name__ == "__main__":
    data = {"volume": int(sys.argv[1]), "lessons": collect(int(sys.argv[1]))}
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    print(f"Book {sys.argv[1]}: {len(data['lessons'])} bài hát Lesson có video", flush=True)
