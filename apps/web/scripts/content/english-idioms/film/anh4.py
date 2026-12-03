"""Video nhà Rosie bản «4 ảnh»: dùng khi clip LTX chưa vẽ xong. Mỗi cảnh là khung đầu của cảnh đó (khung-bai/<mã>-den|F|T|P.png), phóng rất chậm,
kèm lời thoại đọc bằng giọng Vidgen; sau đó dựng bằng đúng khuôn rosie như bản phim. Khi đủ clip thì dựng bản phim và thay bằng lesson-layout.ts.

Chạy trên 232:
  python3 anh4.py bai001 l001anh [--only bai001a,bai001b]
  cd ~/idiom-templates && sh run.sh rosie assets/rosie/l001anh out-rosie-anh [--only …]
"""
import argparse, hashlib, json, os, subprocess, sys, time, wave

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media")); sys.path.insert(0, HERE)
import lessons
from lessons import LESSON_FILMS, FRAMES
from vidgen import call

OUT = os.environ.get("FILM_OUT", os.path.expanduser("~/idiom-film/out"))
TEMPLATES = os.environ.get("TEMPLATES", os.path.expanduser("~/idiom-templates"))
VOICES = {lessons.ROSIE: "af_bella", lessons.GRANDPA: "bm_george", lessons.CLAIRE: "bf_emma", lessons.LEO: "am_michael", lessons.BEN: "bm_lewis"}
LEAD, TAIL, FPS = 0.4, 1.2, 24


def say(path, text, voice):
    if os.path.exists(path): return
    r = call("POST", "/audio", {"text": text, "voice": voice, "speed": 0.9, "language": "en"})
    for _ in range(200):
        a = call("GET", f"/audio/{r['id']}")
        if a.get("state") not in ("queued", "running", "processing", "pending"): break
        time.sleep(3)
    if a.get("state") != "done": raise RuntimeError(f"giọng đọc lỗi: {a}")
    open(path + ".part", "wb").write(call("GET", f"/audio/{r['id']}/file", raw=True)); os.replace(path + ".part", path)
    print("giọng", os.path.basename(path), voice, flush=True)


def seconds(path):
    with wave.open(path) as w: return w.getnframes() / w.getframerate()


def scene(image, voice, out):
    length = LEAD + seconds(voice) + TAIL
    n = int(round(length * FPS))
    zoom = f"scale=2784:-2:flags=lanczos,zoompan=z='1+0.08*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s=1920x1038:fps={FPS},format=yuv420p"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", image, "-i", voice, "-filter_complex", f"[0:v]{zoom}[v];[1:a]aresample=48000,adelay={int(LEAD * 1000)}:all=1,apad[a]",
                    "-map", "[v]", "-map", "[a]", "-t", f"{n / FPS:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "160k", out], check=True)
    return [LEAD, round(LEAD + seconds(voice), 3)]


def main():
    a = argparse.ArgumentParser(); a.add_argument("lesson"); a.add_argument("folder"); a.add_argument("--only")
    o = a.parse_args()
    sys.path.insert(0, TEMPLATES)
    import rosie
    rel = os.path.join("assets", "rosie", o.folder)
    rosie.plan(o.lesson, rel, os.path.join("assets", "mobai", "l" + o.lesson[3:]))
    path = os.path.join(TEMPLATES, rel, "phim.json")
    data = json.load(open(path))
    wanted = o.only.split(",") if o.only else [f["key"] for f in data["films"]]
    for film in data["films"]:
        key = film["key"]; folder = os.path.join(TEMPLATES, rel, key)
        old = os.path.join(folder, "speech.json")
        if key not in wanted:
            if os.path.exists(old): film["speech"] = json.load(open(old))
            continue
        speech = {}
        for i, (part, shot) in enumerate(zip(FRAMES, LESSON_FILMS[key]["shots"]), 1):
            speaker = VOICES[shot["voice"]]
            tag = hashlib.md5(f"{speaker}|{shot['en']}".encode()).hexdigest()[:8]          # đổi lời hay đổi giọng thì đọc lại
            voice = os.path.join(folder, f"loi-{i}-{tag}.wav")
            say(voice, shot["en"], speaker)
            speech[str(i)] = scene(os.path.join(OUT, "khung-bai", f"{key}-{part}.png"), voice, os.path.join(folder, f"canh-{i}.mp4"))
        film["speech"] = speech
        json.dump(speech, open(old, "w"))
    json.dump(data, open(path, "w"), ensure_ascii=False, indent=1)
    print("XONG", ",".join(wanted))


if __name__ == "__main__":
    main()
