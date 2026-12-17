"""Trên 232: làm gói «Song studio» cho từng bài hát của sách lật (góp ý thầy Báu 09/12/2026: nghe và điền từ có bật/tắt phụ đề, karaoke).

Mỗi bài hát cho ra hai tệp ở ~/song/out/studio/: <id>-studio.mp4 (hình nền KHÔNG có chữ + tiếng hát, 720p) và <id>-studio.json (lời từng dòng,
mốc từng chữ). Lời lấy từ bản canh chữ (align.py) nên chỉ gồm những dòng máy THỰC SỰ hát. auto_book.py chép hai tệp này vào sách.
Chạy: python3 studio_assets.py [id ...]   (mặc định: song1 và song1-l1…l5; tệp đã có thì bỏ qua)
"""
import json, os, re, subprocess, sys

HOME = os.path.expanduser("~")
SONG = os.path.join(HOME, "song")
OUT = os.path.join(SONG, "out", "studio")
SOURCES = {"song1": ("out/bg-clips-A-v6.mp4", "in/leo-A.mp3", "out/leo-A.words.json")}
for book in range(1, 36):        # Book 2–35: bài hát Lesson do make_songs.py làm; chưa có nguồn thì bỏ qua (xem main)
    for n in range(1, 6):
        SOURCES[f"song{book}-l{n}"] = (f"out/lessons/book{book}-l{n}.bg.mp4", f"in/lessons/book{book}-l{n}.mp3", f"out/lessons/book{book}-l{n}.words.json")
HEARD_AT_LEAST = 0.6        # dòng nào máy nghe thấy ít hơn 60% số chữ thì bỏ: mốc chữ không đáng tin


def lyrics(words_path):
    data = json.load(open(words_path))
    lines = []
    for line in data["lines"]:
        words = [w for w in line["words"] if w.get("heard")]
        if not words or len(words) < HEARD_AT_LEAST * len(line["words"]): continue
        lines.append({"section": line.get("section", ""), "text": line["text"], "start": round(words[0]["start"], 2), "end": round(words[-1]["end"], 2),
                      "words": [{"w": w["w"], "s": round(w["start"], 2), "e": round(w["end"], 2)} for w in words]})
    return {"lines": lines}


def video(bg, mp3, out):
    cmd = ["docker", "run", "--rm", "--user", f"{os.getuid()}:{os.getgid()}", "-v", f"{SONG}:/song", "--entrypoint", "ffmpeg", "vidgen-render:1", "-loglevel", "error", "-y",
           "-i", f"/song/{bg}", "-i", f"/song/{mp3}", "-map", "0:v:0", "-map", "1:a:0", "-vf", "scale=-2:720,fps=24", "-c:v", "libx264", "-crf", "30", "-preset", "medium",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart", "-shortest", f"/song/out/studio/{os.path.basename(out)}"]
    subprocess.run(cmd, check=True)


def main(ids):
    os.makedirs(OUT, exist_ok=True)
    for sid in ids:
        bg, mp3, words = SOURCES[sid]
        if not all(os.path.exists(os.path.join(SONG, p)) for p in (bg, mp3, words)):
            if len(ids) < 10: print("chưa đủ nguồn", sid)     # chạy mặc định cả 175 bài thì không in 170 dòng «chưa đủ»
            continue
        target = os.path.join(OUT, f"{sid}-studio")
        if not os.path.exists(target + ".json"):
            data = lyrics(os.path.join(SONG, words))
            json.dump(data, open(target + ".json", "w"), ensure_ascii=False)
            print(sid, len(data["lines"]), "dòng")
        if not os.path.exists(target + ".mp4"):
            video(bg, mp3, target + ".mp4")
            print(sid, "video", os.path.getsize(target + ".mp4") // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1:] or list(SOURCES))
