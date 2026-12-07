"""Phim Vietnamese Idioms dựng từ 4 khung Full HD bằng CPU (thầy 07/12/2026: «Cuốn tiếng Việt chỉ cần tạo ảnh rồi dựng phim từ ảnh bằng CPU
… không dùng ltx gpu, để gpu cho quyển Tiếng Anh»).

Theo «video 4 ảnh» của English (english-idioms/film/anh4.py): mỗi cảnh là khung đầu của cảnh đó, zoom chậm không rung (zoom.py, ảnh
vidgen-lesson:2), câu thoại đọc bằng giọng tiếng Việt của Vidgen (POST /audio, language vi), rồi ghép bằng khuôn rosie (Playwright + ffmpeg trong
vidgen-render:1, `sh run.sh rosie …`). Phụ đề là chữ của khuôn, không vẽ vào ảnh. Toàn bộ chạy CPU trên 232.

  python3 vi_anh4.py 1 [2 …]            # viết ~/idiom-templates/assets/rosie/vi-b1/{phim.json, vNN/canh-1..4.mp4, idiom.wav}
  cd ~/idiom-templates && sh run.sh rosie assets/rosie/vi-b1 out-vi-b1-full --only v01 --full

Phim dựng «tràn khung» (--full, thầy 07/12): ảnh trọn 16:9, không dải tên thành ngữ ở trên, lời thoại đè lên đáy ảnh.

Giọng theo nhân vật (bảng VOICES) là lựa chọn ban đầu, chưa ai nghe duyệt.
"""
import hashlib, json, os, subprocess, sys, time, wave

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, os.path.join(ROOT, "media"))
from vidgen import call

OUT = os.path.expanduser(os.environ.get("FILM_OUT", "~/vi-film/out"))
TEMPLATES = os.path.expanduser(os.environ.get("TEMPLATES", "~/idiom-templates"))
ZOOM = os.path.expanduser(os.environ.get("ZOOM", "~/idiom-film/code/film/zoom.py"))
BOOK = int(os.environ.get("BOOK", "1"))
FOLDER = os.path.join("assets", "rosie", f"vi-b{BOOK}")
SKINS = ("poster", "flip", "notebook", "comic")
# Giọng Vidgen tiếng Việt (8 giọng, 6 miền Bắc): nữ maichi, baotrang, hamy, kimoanh (Nam); nam tiendat, quangminh, huuduc, giahuy (Nam)
VOICES = {"bong": "hamy", "bach": "huuduc", "ut": "quangminh", "quan": "tiendat", "thao": "maichi", "tam": "baotrang", "tu": "kimoanh"}
NARRATOR = "maichi"
LEAD, TAIL = 2.0, 1.0


def say(path, text, voice):
    if os.path.exists(path): return
    r = call("POST", "/audio", {"text": text, "voice": voice, "language": "vi"})
    for _ in range(200):
        a = call("GET", f"/audio/{r['id']}")
        if a.get("state") not in ("queued", "running", "processing", "pending"): break
        time.sleep(3)
    if a.get("state") != "done": raise RuntimeError(f"giọng đọc lỗi: {a}")
    open(path + ".part", "wb").write(call("GET", f"/audio/{r['id']}/file", raw=True)); os.replace(path + ".part", path)
    print("giọng", os.path.basename(path), voice, flush=True)


def seconds(path):
    with wave.open(path) as w: return w.getnframes() / w.getframerate()


def scene(image, voice, out, direction):
    home = os.path.expanduser("~")
    mounts = [x for d in ("vi-film", "idiom-film", "idiom-templates") for x in ("-v", f"{home}/{d}:{home}/{d}")]
    subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", *mounts, "--entrypoint", "python3",
                    "vidgen-lesson:2", os.path.join(HERE, "vi_zoom.py"), ZOOM, image, voice, out, str(LEAD), str(TAIL), direction], check=True)   # 1920×1080
    return [LEAD, round(LEAD + seconds(voice), 3)]


def film_data(n, idiom, shots):
    """Mục phim.json cho khuôn rosie. Lời thoại tiếng Việt nằm ở ô chữ chính (en), không kèm dịch."""
    sense_en = idiom["meaning_en"].split(" (")[0]
    return {"key": f"v{n:02d}", "skin": SKINS[(n - 1) % len(SKINS)],
            "D": {"idiom": idiom["idiom"], "vi": idiom["meaning_vi"], "en": sense_en, "hl": idiom["idiom"], "literalVi": idiom["literal_vi"]},
            "LINES": [{"en": s["loi"], "vi": ""} for s in shots]}


def main(ns):
    films = json.load(open(os.path.join(HERE, f"phim-book{BOOK}.json")))
    book = {i["n"]: i for i in json.load(open(os.path.join(ROOT, f"book{BOOK}.json")))["idioms"]}
    base = os.path.join(TEMPLATES, FOLDER)
    path = os.path.join(base, "phim.json")
    data = json.load(open(path)) if os.path.exists(path) else {"films": []}
    for n in ns:
        shots = films[str(n)]
        frames = [os.path.join(OUT, "khung", f"v{n:02d}-k{i}.png") for i in range(1, 5)]
        missing = [f for f in frames if not os.path.exists(f)]
        if missing: print("thiếu khung, bỏ qua phim", n, ":", ", ".join(map(os.path.basename, missing)), flush=True); continue
        film = film_data(n, book[n], shots)
        folder = os.path.join(base, film["key"]); os.makedirs(folder, exist_ok=True)
        say(os.path.join(folder, "idiom.wav"), book[n]["idiom"] + ".", NARRATOR)
        speech = {}
        for i, (shot, frame) in enumerate(zip(shots, frames), 1):
            voice = VOICES.get(shot["noi"], NARRATOR)
            tag = hashlib.md5(f"{voice}|{shot['loi']}".encode()).hexdigest()[:8]           # đổi lời hay đổi giọng thì đọc lại
            wav = os.path.join(folder, f"loi-{i}-{tag}.wav")
            say(wav, shot["loi"], voice)
            speech[str(i)] = scene(frame, wav, os.path.join(folder, f"canh-{i}.mp4"), "in" if i % 2 else "out")
        film["speech"] = speech
        data["films"] = [f for f in data["films"] if f["key"] != film["key"]] + [film]
        data["films"].sort(key=lambda f: f["key"])
        json.dump(data, open(path, "w"), ensure_ascii=False, indent=1)
        print("XONG", film["key"], flush=True)


if __name__ == "__main__":
    main([int(x) for x in sys.argv[1:]] or [1])
