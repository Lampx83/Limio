"""Video nhà Rosie theo bài: 4 cảnh LTX của mỗi thành ngữ ghép vào khuôn rosie.js; dáng khuôn xoay vòng theo bài.

  python3 rosie.py plan bai001 assets/rosie/l001 assets/mobai/l001        # máy phát triển: viết phim.json, chép tiếng tên thành ngữ
  python3 rosie.py plan bai001 assets/rosie/l001en assets/mobai/l001 en   # bản tiếng Anh 100%
  python3 render.py rosie assets/rosie/l001 <ra> [--only bai001a] [--stills 1,9,12]      # server (Playwright + ffmpeg)

Mỗi phim một thư mục <bài>/<mã> chứa canh-1.mp4 … canh-4.mp4 (clip LTX) và idiom.wav. Khi dò lời theo độ to bị lệch, thêm
"speech": {"2": [đầu, cuối]} vào mục đó trong phim.json. Ra: <ra>/rosie-<mã>.mp4, .vtt và .khung.vtt (chữ cho phim chiếu trong khung tranh sách lật).
"""
import argparse, json, os, shutil, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
import phim

HERE = os.path.dirname(os.path.abspath(__file__))
SKINS = ("poster", "flip", "notebook", "comic")


def plan(prefix, folder, names, lang="vi"):
    sys.path.insert(0, os.path.join(HERE, "..", "film"))
    from lessons import LESSON_FILMS
    lesson = int(prefix[3:])
    films = []
    for k, key in enumerate(f for f in LESSON_FILMS if f.startswith(prefix)):
        f = LESSON_FILMS[key]
        os.makedirs(os.path.join(HERE, folder, key), exist_ok=True)
        shutil.copy(os.path.join(HERE, names, f"{k + 1}.wav"), os.path.join(HERE, folder, key, "idiom.wav"))
        if lang == "en":
            if "sense_en" not in f: sys.exit(f"{key} chưa có chữ tiếng Anh (sense_en, ask_en) trong film/lessons.py")
            data = {"idiom": f["idiom"], "vi": f["sense_en"], "en": f["en"], "hl": f["hl"], "literalVi": f["ask_en"], "guess": "Guess the meaning before you go on"}
        else:
            data = {"idiom": f["idiom"], "vi": f["vi"], "en": f["en"], "hl": f["hl"], "literalVi": f["literal"]}
        films.append({"key": key, "skin": SKINS[(lesson - 1 + k) % len(SKINS)], "D": data,
                      "LINES": [{"en": s["en"], "vi": "" if lang == "en" else s["vi"]} for s in f["shots"]]})
    with open(os.path.join(HERE, folder, "phim.json"), "w") as out:
        json.dump({"films": films}, out, ensure_ascii=False, indent=1)
    print("đã viết", len(films), "phim:", ", ".join(f"{x['key']} ({x['skin']})" for x in films))


def stamp(t):
    return f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{t % 60:06.3f}"


def spoken(film, F):
    """Câu thoại của bốn cảnh: (đầu, cuối, chữ)."""
    return [(s["at"] + s["before"], s["at"] + s["before"] + (s["s1"] - s["s0"]) + 0.6, line["en"]) for s, line in zip(F["scenes"], film["LINES"])]


def frame_cues(film, F):
    """Chữ nằm ở dải dưới phim, bị cắt mất khi phim chiếu lọt trong khung tranh của sách lật: câu hỏi nghĩa đen, câu thoại, lời mời đoán."""
    D = film["D"]
    return sorted(spoken(film, F) + [(0.4, F["scenes"][0]["before"] - 0.15, D["literalVi"] + "?"), (F["idiom"] + 0.3, F["reveal"], D.get("guess", "Đoán nghĩa trước khi xem tiếp"))])


def captions(path, film, F):
    cues = spoken(film, F) + [(F["idiom"], F["c3"], film["D"]["idiom"]), (F["say"], F["end"], f"{film['D']['idiom']}: {film['D']['vi']}")]
    write_vtt(path, cues)


def write_vtt(path, cues):
    with open(path, "w") as f:
        f.write("WEBVTT\n\n" + "".join(f"{stamp(a)} --> {stamp(b)}\n{t}\n\n" for a, b, t in sorted(cues)))


def render(job):
    from playwright.sync_api import sync_playwright
    key, rel, out, stills, audio, end = job
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--allow-file-access-from-files", "--font-render-hinting=none"])
        page = br.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"file://{HERE}/rosie.html?d={rel}")
        page.evaluate("window.ready")
        if errors: raise RuntimeError(f"{key}: {errors}")
        if stills:
            for t in stills:
                page.evaluate("t => window.renderAt(t)", t)
                page.screenshot(path=os.path.join(out, f"{key}-{t:05.1f}.jpg"), type="jpeg", quality=85, scale="css")
        else:
            path = os.path.join(out, f"rosie-{key}.mp4")
            ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(phim.FPS), "-c:v", "mjpeg", "-i", "-", "-i", audio,
                                   "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "copy", "-t", str(end), "-movflags", "+faststart", path], stdin=subprocess.PIPE)
            for k in range(int(round(end * phim.FPS))):
                page.evaluate("t => window.renderAt(t)", k / phim.FPS)
                ff.stdin.write(page.screenshot(type="jpeg", quality=92))
            ff.stdin.close()
            if ff.wait(): raise RuntimeError(f"{key}: ffmpeg lỗi")
        if errors: raise RuntimeError(f"{key}: {errors}")
        br.close()
    return key


def main(argv, make_tones):
    a = argparse.ArgumentParser(); a.add_argument("folder"); a.add_argument("out"); a.add_argument("--only"); a.add_argument("--stills"); a.add_argument("--sub", choices=("strip", "outline", "box"), default="strip", help="kiểu phụ đề khi --full: strip = dải tối ở đáy, outline = chữ viền đen, box = hộp mờ"); a.add_argument("--full", action="store_true", help="video tràn khung 16:9, chữ ngay trên hình (cho sách lật và bài học)")
    o = a.parse_args(argv); os.makedirs(o.out, exist_ok=True)
    films = json.load(open(os.path.join(HERE, o.folder, "phim.json")))["films"]
    if o.only: films = [f for f in films if f["key"] in o.only.split(",")]
    stills = [float(x) for x in o.stills.split(",")] if o.stills else None
    tick, ting = (None, None) if stills else make_tones(o.out)
    jobs = []
    for film in films:
        rel = os.path.join(o.folder, film["key"]); folder = os.path.join(HERE, rel)
        speech = {int(k): tuple(v) for k, v in film.get("speech", {}).items()}
        print("==", film["key"], film["skin"], flush=True)
        F = phim.prepare(folder, short=True, speech=speech, crop=not o.full, extra={"D": film["D"], "LINES": film["LINES"], "SKIN": film["skin"], "FULL": o.full, "FULLSTYLE": o.sub})
        audio = None if stills else phim.soundtrack(o.out, F, tick, ting, folder, film["key"])
        if not stills:
            captions(os.path.join(o.out, f"rosie-{film['key']}.vtt"), film, F)
            write_vtt(os.path.join(o.out, f"rosie-{film['key']}.khung.vtt"), frame_cues(film, F))
        jobs.append((film["key"], rel, o.out, stills, audio, F["end"]))
    with ProcessPoolExecutor(max_workers=min(4, len(jobs))) as pool:
        for key in pool.map(render, jobs): print("xong", key, flush=True)


if __name__ == "__main__":
    if sys.argv[1:2] != ["plan"]: sys.exit("dựng video: python3 render.py rosie …; đây chỉ có lệnh plan")
    plan(*sys.argv[2:6])
