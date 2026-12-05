"""Dựng bản xem thử của các khuôn video (chạy trong container có Playwright + ffmpeg trên server, không chạy hàng loạt trên Mac).

  python3 render.py out/ [--ids 1,2,3] [--stills 1.5,5.3,9.8,14,19] [--fps 30]
  python3 render.py out/ --film --ids 7 [--stills …]     bản phát cảnh phim LTX (phim.py), 24 khung/giây như clip gốc

--stills chỉ chụp khung ở các mốc đó (rà bố cục nhanh); không có thì quay trọn video 1920×1080 kèm tiếng.
"""
import argparse, math, os, struct, subprocess, sys, wave
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright
import phim

HERE = os.path.dirname(os.path.abspath(__file__))
END, IDIOM_AT, SAY_AT, MARKS, REVEAL = 20.0, 0.8, 11.5, (3.9, 5.0, 6.1), 7.2   # khớp T trong data.js


def tone(path, dur, parts, decay):
    sr = 48000; frames = bytearray()
    for k in range(int(sr * dur)):
        t = k / sr; env = min(1.0, t / 0.004) * math.exp(-t * decay)
        s = struct.pack("<h", int(32767 * env * sum(a * math.sin(2 * math.pi * f * t) for f, a in parts)))
        frames += s + s
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(bytes(frames))


def tones(out):
    tick, ting = (os.path.join(out, n) for n in ("tick.wav", "ting.wav"))
    tone(tick, 0.14, [(987.8, 0.3), (1975.5, 0.1)], 45)
    tone(ting, 0.9, [(1318.5, 0.18), (1975.5, 0.1), (2637, 0.04)], 5.5)
    return tick, ting


def soundtrack(out):
    tick, ting = tones(out)
    mix = os.path.join(out, "tieng.m4a")
    clips = [(os.path.join(HERE, "assets", "idiom.wav"), IDIOM_AT, True), *[(tick, m, False) for m in MARKS], (ting, REVEAL, False),
             (os.path.join(HERE, "assets", "ex.wav"), SAY_AT, True)]
    inp, f = [], []
    for i, (p, at, voice) in enumerate(clips):
        inp += ["-i", p]
        loud = "loudnorm=I=-16:TP=-1.5," if voice else ""
        f.append(f"[{i}:a]{loud}aresample=48000,aformat=channel_layouts=stereo,adelay={int(at * 1000)}:all=1[a{i}]")
    f.append(f"anullsrc=r=48000:cl=stereo:d={END}[z]")
    f.append("[z]" + "".join(f"[a{i}]" for i in range(len(clips))) + f"amix=inputs={len(clips) + 1}:duration=first:normalize=0,alimiter=limit=0.9:level=false[a]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inp, "-filter_complex", ";".join(f), "-map", "[a]", "-t", str(END), "-c:a", "aac", "-b:a", "160k", mix], check=True)
    return mix


def render(job):
    n, out, stills, fps, audio, film, end = job
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--allow-file-access-from-files", "--font-render-hinting=none"])
        page = br.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"file://{HERE}/{'film' if film else 'page'}.html?id={n}")
        page.evaluate("window.ready")
        if errors: raise RuntimeError(f"khuôn {n}: {errors}")
        if stills:
            for t in stills:
                page.evaluate("t => window.renderAt(t)", t)
                page.screenshot(path=os.path.join(out, f"{'p' if film else 'm'}{n:02d}-{t:05.1f}.jpg"), type="jpeg", quality=85, scale="css")
        else:
            path = os.path.join(out, f"{'phim' if film else 'mau'}-{n:02d}.mp4")
            ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-", "-i", audio,
                                   # không dùng -shortest: tiếng chép thẳng chạy trước hàng đợi của x264 nên ffmpeg cắt mất ~2,6 s hình cuối
                                   "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "copy", "-t", str(end), "-movflags", "+faststart", path], stdin=subprocess.PIPE)
            for k in range(int(round(end * fps))):
                page.evaluate("t => window.renderAt(t)", k / fps)
                ff.stdin.write(page.screenshot(type="jpeg", quality=92))
            ff.stdin.close()
            if ff.wait(): raise RuntimeError(f"khuôn {n}: ffmpeg lỗi")
        if errors: raise RuntimeError(f"khuôn {n}: {errors}")
        br.close()
    print("xong khuôn", n, flush=True)


if __name__ == "__main__":
    if sys.argv[1:2] == ["mobai"]:                      # video mở bài (mobai.py)
        import mobai
        sys.exit(mobai.main(sys.argv[2:], tones))
    if sys.argv[1:2] == ["gioithieu"]:                  # video giới thiệu bài (gioithieu.py)
        import gioithieu
        sys.exit(gioithieu.main(sys.argv[2:], tones))
    if sys.argv[1:2] == ["rosie"]:                      # Video nhà Rosie theo bài (rosie.py)
        import rosie
        sys.exit(rosie.main(sys.argv[2:], tones))
    a = argparse.ArgumentParser(); a.add_argument("out"); a.add_argument("--ids", default="1,2,3,4,5,6,7,8,9,10"); a.add_argument("--stills"); a.add_argument("--fps", type=int); a.add_argument("--film", action="store_true")
    o = a.parse_args(); os.makedirs(o.out, exist_ok=True)
    fps = o.fps or (phim.FPS if o.film else 30)
    F = phim.prepare() if o.film else None
    end = F["end"] if F else END
    stills = [float(x) for x in o.stills.split(",")] if o.stills else None
    audio = None
    if not stills:
        audio = soundtrack(o.out)                       # dựng luôn tick.wav, ting.wav
        if F: audio = phim.soundtrack(o.out, F, os.path.join(o.out, "tick.wav"), os.path.join(o.out, "ting.wav"))
    jobs = [(int(n), os.path.abspath(o.out), stills, fps, audio, o.film, end) for n in o.ids.split(",")]
    with ProcessPoolExecutor(max_workers=min(10, len(jobs))) as ex: list(ex.map(render, jobs))
