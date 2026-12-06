"""Nền video cho karaoke cách 3: ghép các clip LTX mới sinh (song_clips.json) theo đúng các cảnh của karaoke.py.

  docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v ~/song:/song -v ~/idiom-film:/film:ro --entrypoint python3 vidgen-render:1 \
    /song/code/bg_clips.py --words /song/out/leo-C.words.json --audio /song/in/leo-C.mp3 --out /song/out/bg-clips-C.mp4

Mỗi cảnh = một clip chạy tới rồi chạy lùi (ping-pong) cho đủ thời lượng, chuyển cảnh mờ dần 0,8 giây. Tiếng của clip bị bỏ (nhạc là bài hát).
"""
import argparse, json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from karaoke import Line, build_scenes  # noqa: E402

FADE = 0.8
CLIPS = os.environ.get("SONG_CLIPS", "/film/out/clips")
PLAN = os.environ.get("SONG_PLAN", "/song/code/song_clips.json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--words"), ap.add_argument("--audio"), ap.add_argument("--out")
    a = ap.parse_args()
    lines = [Line(l) for l in json.load(open(a.words, encoding="utf-8"))["lines"]]
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.audio]).decode().strip())
    by_frame = {c["frame"]: k for k, c in json.load(open(PLAN)).items()}
    scenes = build_scenes(lines, dur)
    inputs, filters, labels = [], [], []
    for i, (t0, t1, png) in enumerate(scenes):
        frame = os.path.basename(png)[:-4]
        clip = os.path.join(CLIPS, by_frame[frame] + ".mp4")
        if not os.path.exists(clip):
            raise SystemExit(f"thiếu clip {clip}")
        d = (t1 - t0) + (FADE if i + 1 < len(scenes) else 0)
        inputs += ["-i", clip]
        filters.append(f"[{i}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,split[f{i}][g{i}];[g{i}]reverse[r{i}];"
                       f"[f{i}][r{i}]concat=n=2:v=1,loop=loop=2:size=600,trim=duration={d:.3f},setpts=PTS-STARTPTS,setsar=1,format=yuv420p[v{i}]")
        labels.append((f"v{i}", d))
    chain, acc, total = [], labels[0][0], labels[0][1]
    for i in range(1, len(labels)):
        out = f"x{i}"
        chain.append(f"[{acc}][{labels[i][0]}]xfade=transition=fade:duration={FADE}:offset={total - FADE:.3f}[{out}]")
        acc, total = out, total - FADE + labels[i][1]
    graph = ";".join(filters + chain)
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", graph, "-map", f"[{acc}]", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "16",
           "-pix_fmt", "yuv420p", "-t", f"{dur:.2f}", a.out]
    subprocess.run(cmd, check=True)
    print("xong", a.out, f"{total:.1f}s", len(scenes), "cảnh")


if __name__ == "__main__":
    main()
