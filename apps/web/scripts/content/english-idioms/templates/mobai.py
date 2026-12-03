"""Video mở bài của một bài English Idioms: lần lượt 4 thành ngữ (hình + đọc tên), KHÔNG giải nghĩa, khép bằng lời mời đoán.
10 khuôn ở mobai.js.

  python3 render.py mobai <thư mục bài, vd. assets/mobai/l001> <thư mục ra> [--ids 1,2] [--stills 1,6,22]

Thư mục bài có bai.json: {"items": [{"idiom", "image", "audio"}, …]} cùng các tệp ảnh, tiếng. Khi đã có cảnh 1 của phim thì
thêm "clip": "<tệp mp4 trong thư mục bài>" cho mục đó: hình tĩnh được thay bằng cảnh chạy. Chạy trên server (Playwright + ffmpeg).
Ra: <ra>/mobai-<bài>-NN.mp4 và mobai-<bài>.vtt.
"""
import argparse, hashlib, json, os, subprocess, wave
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
FPS, LEAD, TAIL, SHORTEST, END_CARD = 30, 0.8, 2.8, 4.8, 5.0


def wav_len(p):
    with wave.open(p) as w:
        return w.getnframes() / w.getframerate()


def stamp(t):
    return f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{t % 60:06.3f}"


def prepare(folder):
    items = json.load(open(os.path.join(folder, "bai.json")))["items"]
    at = 0.0
    for it in items:
        d = wav_len(os.path.join(folder, it["audio"]))
        it.update(at=at, say=at + LEAD, dur=d, len=max(SHORTEST, LEAD + d + TAIL))
        at += it["len"]
        if it.get("clip"):
            p = os.path.join(folder, it["clip"])
            frames = "khung-" + hashlib.md5(open(p, "rb").read()).hexdigest()[:8]
            full = os.path.join(folder, frames)
            if not os.path.isdir(full):
                os.makedirs(full)
                # cắt như phim.py để bỏ phụ đề LTX tự chèn dính vào hình
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p, "-vf", "scale=1920:-2:flags=lanczos,crop=1920:804:0:40,fps=24", "-q:v", "3", os.path.join(full, "%04d.jpg")], check=True)
            it.update(frames=frames + "/", n=len(os.listdir(full)), fps=24)
    F = {"items": items, "card": at, "end": round((at + END_CARD) * FPS) / FPS}
    with open(os.path.join(folder, "timeline.js"), "w") as f:
        f.write("window.F = " + json.dumps(F, ensure_ascii=False) + ";\n")
    return F


def soundtrack(folder, F, out, tones):
    tick, ting = tones
    mix = os.path.join(out, "tieng-mobai.m4a")
    inp, filt = [], []

    def add(path, at, chain=""):
        i = len(filt)
        inp.extend(["-i", path])
        filt.append(f"[{i}:a]{chain}aresample=48000,aformat=channel_layouts=stereo,adelay={int(at * 1000)}:all=1[a{i}]")

    for k, it in enumerate(F["items"]):
        if k: add(tick, it["at"])
        add(os.path.join(folder, it["audio"]), it["say"], "loudnorm=I=-16:TP=-1.5,")
    add(ting, F["card"])
    n = len(filt)
    filt.append(f"anullsrc=r=48000:cl=stereo:d={F['end']}[z]")
    filt.append("[z]" + "".join(f"[a{i}]" for i in range(n)) + f"amix=inputs={n + 1}:duration=first:normalize=0,alimiter=limit=0.9:level=false[a]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inp, "-filter_complex", ";".join(filt), "-map", "[a]", "-t", str(F["end"]), "-c:a", "aac", "-b:a", "160k", mix], check=True)
    return mix


def render(job):
    n, rel, name, out, stills, audio, end = job
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--allow-file-access-from-files", "--font-render-hinting=none"])
        page = br.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"file://{HERE}/mobai.html?d={rel}&id={n}")
        page.evaluate("window.ready")
        if errors: raise RuntimeError(f"khuôn mở bài {n}: {errors}")
        if stills:
            for t in stills:
                page.evaluate("t => window.renderAt(t)", t)
                page.screenshot(path=os.path.join(out, f"{name}-{n:02d}-{t:05.1f}.jpg"), type="jpeg", quality=85, scale="css")
        else:
            path = os.path.join(out, f"mobai-{name}-{n:02d}.mp4")
            ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-", "-i", audio,
                                   "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "copy", "-t", str(end), "-movflags", "+faststart", path], stdin=subprocess.PIPE)
            for k in range(int(round(end * FPS))):
                page.evaluate("t => window.renderAt(t)", k / FPS)
                ff.stdin.write(page.screenshot(type="jpeg", quality=92))
            ff.stdin.close()
            if ff.wait(): raise RuntimeError(f"khuôn mở bài {n}: ffmpeg lỗi")
        if errors: raise RuntimeError(f"khuôn mở bài {n}: {errors}")
        br.close()
    return n


def main(argv, make_tones):
    a = argparse.ArgumentParser(); a.add_argument("folder"); a.add_argument("out")
    a.add_argument("--ids", default="1,2,3,4,5,6,7,8,9,10"); a.add_argument("--stills")
    o = a.parse_args(argv); os.makedirs(o.out, exist_ok=True)
    folder = os.path.join(HERE, o.folder); name = os.path.basename(folder.rstrip("/"))
    F = prepare(folder)
    stills = [float(x) for x in o.stills.split(",")] if o.stills else None
    audio = None if stills else soundtrack(folder, F, o.out, make_tones(o.out))
    if not stills:
        cues = [(it["say"], it["at"] + it["len"], it["idiom"]) for it in F["items"]] + [(F["card"], F["end"], "Đoán nghĩa trước khi xem tiếp")]
        with open(os.path.join(o.out, f"mobai-{name}.vtt"), "w") as f:
            f.write("WEBVTT\n\n" + "".join(f"{stamp(s)} --> {stamp(e)}\n{t}\n\n" for s, e, t in cues))
    jobs = [(int(n), o.folder, name, o.out, stills, audio, F["end"]) for n in o.ids.split(",")]
    with ProcessPoolExecutor(max_workers=min(5, len(jobs))) as pool:
        for n in pool.map(render, jobs):
            print(f"xong khuôn {n} ({F['end']:.2f}s)", flush=True)
