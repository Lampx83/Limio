"""Video giới thiệu bài của khoá English Idioms (10 phương án ở gioithieu.js): chủ đề, 4 thành ngữ đánh số, việc sẽ làm.
Không ghi số bài trên hình hay trong lời đọc: video còn được đăng nơi khác (thầy, 03/12/2026).

  python3 render.py gioithieu <thư mục bài, vd. assets/gt/l001> <thư mục ra> [--ids 1,2] [--stills 1,9,30]

Thư mục bài có gioithieu.json: {"topic", "vi", "intro": {"audio", "en"}, "outro": {"audio", "en"},
"items": [{"idiom", "image", "avatar", "q", "qvi", "qaudio", "audio", "focus"?, "clip"?}, …]}. Khi có Video nhà Rosie thì thêm "clip"
(cảnh 1) để hình tĩnh được thay bằng cảnh chạy. Ra: <ra>/gioithieu-<bài>-NN.mp4 và gioithieu-<bài>.vtt.
"""
import argparse, hashlib, json, os, subprocess
from concurrent.futures import ProcessPoolExecutor
from mobai import wav_len, stamp

HERE = os.path.dirname(os.path.abspath(__file__))
FPS, END = 30, 6.5


def prepare(folder):
    B = json.load(open(os.path.join(folder, "gioithieu.json")))
    length = lambda name: wav_len(os.path.join(folder, name))
    intro = B["intro"]; intro.update(say=0.8, dur=length(intro["audio"]))
    at = max(4.6, intro["say"] + intro["dur"] + 0.7)
    for it in B["items"]:
        qd, nd = length(it["qaudio"]), length(it["audio"])
        qsay = at + 1.25
        say = qsay + qd + 0.45
        it.update(at=at, qsay=qsay, qdur=qd, say=say, dur=nd, len=say + nd + 1.35 - at)
        at += it["len"]
        if it.get("clip"):
            p = os.path.join(folder, it["clip"])
            frames = "khung-" + hashlib.md5(open(p, "rb").read()).hexdigest()[:8]
            full = os.path.join(folder, frames)
            if not os.path.isdir(full):
                os.makedirs(full)
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p, "-vf", "scale=1920:-2:flags=lanczos,crop=1920:804:0:40,fps=24", "-q:v", "3", os.path.join(full, "%04d.jpg")], check=True)
            it.update(frames=frames + "/", n=len(os.listdir(full)), fps=24)
    outro = B["outro"]; outro.update(say=at + 0.8, dur=length(outro["audio"]))
    B["card"] = at
    B["end"] = round(max(at + END, outro["say"] + outro["dur"] + 1.6) * FPS) / FPS
    with open(os.path.join(folder, "gioithieu-timeline.js"), "w") as f:
        f.write("window.F = " + json.dumps(B, ensure_ascii=False) + ";\n")
    return B


def soundtrack(folder, B, out, tones):
    tick, ting = tones
    mix = os.path.join(out, "tieng-gioithieu.m4a")
    inp, filt = [], []

    def add(path, at, chain=""):
        i = len(filt)
        inp.extend(["-i", path])
        filt.append(f"[{i}:a]{chain}aresample=48000,aformat=channel_layouts=stereo,adelay={int(at * 1000)}:all=1[a{i}]")

    voice = "loudnorm=I=-16:TP=-1.5,"
    add(os.path.join(folder, B["intro"]["audio"]), B["intro"]["say"], voice)
    for it in B["items"]:
        add(tick, it["at"])
        add(os.path.join(folder, it["qaudio"]), it["qsay"], voice)
        add(os.path.join(folder, it["audio"]), it["say"], voice)
    add(ting, B["card"])
    add(os.path.join(folder, B["outro"]["audio"]), B["outro"]["say"], voice)
    n = len(filt)
    filt.append(f"anullsrc=r=48000:cl=stereo:d={B['end']}[z]")
    filt.append("[z]" + "".join(f"[a{i}]" for i in range(n)) + f"amix=inputs={n + 1}:duration=first:normalize=0,alimiter=limit=0.9:level=false[a]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inp, "-filter_complex", ";".join(filt), "-map", "[a]", "-t", str(B["end"]), "-c:a", "aac", "-b:a", "160k", mix], check=True)
    return mix


def render(job):
    from playwright.sync_api import sync_playwright
    n, rel, name, out, stills, audio, end = job
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--allow-file-access-from-files", "--font-render-hinting=none"])
        page = br.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"file://{HERE}/gioithieu.html?d={rel}&id={n}")
        page.evaluate("window.ready")
        if errors: raise RuntimeError(f"phương án {n}: {errors}")
        if stills:
            for t in stills:
                page.evaluate("t => window.renderAt(t)", t)
                page.screenshot(path=os.path.join(out, f"{name}-{n:02d}-{t:05.1f}.jpg"), type="jpeg", quality=85, scale="css")
        else:
            path = os.path.join(out, f"gioithieu-{name}-{n:02d}.mp4")
            ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-", "-i", audio,
                                   "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "copy", "-t", str(end), "-movflags", "+faststart", path], stdin=subprocess.PIPE)
            for k in range(int(round(end * FPS))):
                page.evaluate("t => window.renderAt(t)", k / FPS)
                ff.stdin.write(page.screenshot(type="jpeg", quality=92))
            ff.stdin.close()
            if ff.wait(): raise RuntimeError(f"phương án {n}: ffmpeg lỗi")
        if errors: raise RuntimeError(f"phương án {n}: {errors}")
        br.close()
    return n


def main(argv, make_tones):
    a = argparse.ArgumentParser(); a.add_argument("folder"); a.add_argument("out")
    a.add_argument("--ids", default="1,2,3,4,5,6,7,8,9,10"); a.add_argument("--stills")
    o = a.parse_args(argv); os.makedirs(o.out, exist_ok=True)
    folder = os.path.join(HERE, o.folder); name = os.path.basename(folder.rstrip("/"))
    B = prepare(folder)
    stills = [float(x) for x in o.stills.split(",")] if o.stills else None
    audio = None if stills else soundtrack(folder, B, o.out, make_tones(o.out))
    if not stills:
        cues = [(B["intro"]["say"], B["items"][0]["at"], B["intro"]["en"])]
        for it in B["items"]:
            cues += [(it["qsay"], it["say"] - 0.1, it["q"]), (it["say"], it["at"] + it["len"], it["idiom"])]
        cues.append((B["outro"]["say"], B["end"], B["outro"]["en"]))
        with open(os.path.join(o.out, f"gioithieu-{name}.vtt"), "w") as f:
            f.write("WEBVTT\n\n" + "".join(f"{stamp(s)} --> {stamp(e)}\n{t}\n\n" for s, e, t in cues))
    print(f"dài {B['end']:.2f}s, thẻ khép {B['card']:.2f}s, mốc: " + ", ".join(f"{it['at']:.2f}/{it['say']:.2f}" for it in B["items"]), flush=True)
    jobs = [(int(n), o.folder, name, o.out, stills, audio, B["end"]) for n in o.ids.split(",")]
    with ProcessPoolExecutor(max_workers=min(5, len(jobs))) as pool:
        for n in pool.map(render, jobs): print("xong phương án", n, flush=True)
