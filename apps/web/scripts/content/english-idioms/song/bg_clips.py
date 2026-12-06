"""Nền video cho karaoke cách 3: ghép các clip LTX mới sinh (song_clips.json) theo đúng các cảnh của karaoke.py.

  docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v ~/song:/song -v ~/idiom-film:/film:ro --entrypoint python3 vidgen-render:1 \
    /song/code/bg_clips.py --words /song/out/leo-C.words.json --audio /song/in/leo-C.mp3 --out /song/out/bg-clips-C.mp4

Nền = clip của chính các phim Book 1 (đã soát đạt), mỗi cảnh một clip khác nhau, chọn theo thành ngữ trong lời (PICKS). Mỗi cảnh kéo giãn nhẹ (tối đa 1,45 lần) cho đủ thời lượng; chỉ khi thiếu hơn nữa mới chạy tiến rồi lùi. Mỗi cảnh một kiểu lia khung
(trái→phải, dưới→lên, phải→trái, trên→xuống, đứng yên) và mỗi chỗ nối một kiểu chuyển cảnh khác nhau, 0,8 giây. Tiếng của clip bị bỏ (nhạc là bài hát).
"""
import argparse, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from karaoke import Line, build_scenes  # noqa: E402

FADE = 0.8
MOVES = {"lr": ("(iw-ow)*t/{d}", "(ih-oh)/2"), "rl": ("(iw-ow)*(1-t/{d})", "(ih-oh)/2"), "up": ("(iw-ow)/2", "(ih-oh)*(1-t/{d})"),
         "down": ("(iw-ow)/2", "(ih-oh)*t/{d}"), "still": None}
ORDER = ["lr", "still", "up", "rl", "down", "still", "lr", "down"]
XFADES = ["fade", "smoothleft", "circleopen", "wipeup", "smoothright", "dissolve", "horzopen", "slideleft"]
CLIPS = os.environ.get("SONG_CLIPS", "/film/out/clips")


def seconds(path):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]).decode().strip())


def scene_filter(i, clip, d):
    """Bộ lọc cho cảnh i: kéo giãn clip cho đủ d giây (hoặc ping-pong nếu thiếu quá nhiều), rồi lia khung theo kiểu của cảnh."""
    cd = seconds(clip)
    # cắt bỏ dải đáy 17% (nơi phụ đề dính trong hình của vài clip) rồi phóng lại cho đủ khung; khung lời che phần đáy còn lại
    base = f"[{i}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,crop=1600:900:160:0,scale=1920:1080,fps=30"
    if d <= cd * 1.45:
        body = f"{base},setpts=PTS*{max(1.0, d / cd):.4f},trim=duration={d:.3f},setpts=PTS-STARTPTS"
        pre = ""
    else:
        pre = f"{base},split[f{i}][g{i}];[g{i}]reverse[r{i}];[f{i}][r{i}]concat=n=2:v=1,loop=loop=2:size=600,trim=duration={d:.3f},setpts=PTS-STARTPTS[p{i}];"
        body = f"[p{i}]null"
    move = MOVES[ORDER[i % len(ORDER)]]
    if move:
        x, y = (e.format(d=f"{d:.3f}") for e in move)
        body += f",scale=2112:1188,crop=1920:1080:x='{x}':y='{y}'"
    return f"{pre}{body},setsar=1,fps=30,format=yuv420p[v{i}]"


# Phim (khoá bai60Nx) dùng làm nền cho từng phần bài hát, theo thành ngữ có trong lời. Mỗi cảnh lấy một clip khác nhau, không lặp trong cả bài.
PICKS = {
    "Title": ["bai601a"],
    "Verse 1": ["bai601a", "bai601e", "bai601f", "bai601d"],              # practice makes perfect, piece of cake, get a move on
    "Verse 2": ["bai602a", "bai602b", "bai602e", "bai602c"],              # easier said than done, hit the nail on the head, miss the point
    "Verse 3": ["bai603b", "bai603f", "bai603a", "bai603d"],              # break the ice, none of his business
    "Verse 4": ["bai604b", "bai604c", "bai604a", "bai604e"],              # wait and see, sleep on it, don't get your hopes up
    "Verse 5": ["bai605a", "bai605b", "bai605e", "bai605c"],              # scared to death, green with envy, spilled milk
    "Outro": ["bai605c", "bai603e", "bai601b", "bai602f"],
    "Chorus": [["bai601d", "bai603d", "bai602f"], ["bai604e", "bai601b", "bai605c"], ["bai603e", "bai602c", "bai604d"]],
}


def usable_clips(film_out):
    """{khoá phim: [tên clip c1..c4 đã soát đạt và có tệp]}: bỏ clip đang chờ người xem hay chưa đạt."""
    try:
        soat = json.load(open(os.path.join(film_out, "soat.json"), encoding="utf-8"))
    except (OSError, ValueError):
        soat = {}
    out = {}
    for f in sorted(os.listdir(CLIPS)):
        m = re.fullmatch(r"(bai60\d[a-f])-c(\d)\.mp4", f)
        v = soat.get(f[:-4]) or {}
        if m and v.get("ok") and not v.get("review"):
            out.setdefault(m.group(1), []).append(f)
    return out


def pick_clip(plan, key_i, n, usable, used):
    """Clip cho cảnh thứ n: phim theo kế hoạch, clip c1..c4 luân phiên; chưa dùng thì mới lấy; hết thì thử phim kế."""
    key, i = key_i
    films = plan.get(key, plan["Verse 1"])
    films = films[i % len(films)] if films and isinstance(films[0], list) else films
    order = [films[(n + k) % len(films)] for k in range(len(films))]
    for film in order + [f for f in usable if f not in order]:
        names = sorted(usable.get(film, []), key=lambda x: (int(x[-5]) - 1 - n) % 4)
        for name in names:
            if name not in used:
                used.add(name)
                return os.path.join(CLIPS, name)
    raise SystemExit("hết clip phim để làm nền")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--words"), ap.add_argument("--audio"), ap.add_argument("--out")
    a = ap.parse_args()
    lines = [Line(l) for l in json.load(open(a.words, encoding="utf-8"))["lines"]]
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.audio]).decode().strip())
    usable, used = usable_clips(os.path.join(os.path.dirname(CLIPS), "")), set()
    scenes = build_scenes(lines, dur, with_key=True)
    inputs, filters, labels = [], [], []
    for i, (t0, t1, _png, key_i) in enumerate(scenes):
        clip = pick_clip(PICKS, key_i, i, usable, used)
        print("cảnh", i, f"{t0:.0f}-{t1:.0f}s", key_i[0], os.path.basename(clip), flush=True)
        d = (t1 - t0) + (FADE if i + 1 < len(scenes) else 0)
        inputs += ["-i", clip]
        filters.append(scene_filter(i, clip, d))
        labels.append((f"v{i}", d))
    chain, acc, total = [], labels[0][0], labels[0][1]
    for i in range(1, len(labels)):
        out = f"x{i}"
        chain.append(f"[{acc}][{labels[i][0]}]xfade=transition={XFADES[(i - 1) % len(XFADES)]}:duration={FADE}:offset={total - FADE:.3f}[{out}]")
        acc, total = out, total - FADE + labels[i][1]
    graph = ";".join(filters + chain)
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", graph, "-map", f"[{acc}]", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "16",
           "-pix_fmt", "yuv420p", "-t", f"{dur:.2f}", a.out]
    subprocess.run(cmd, check=True)
    print("xong", a.out, f"{total:.1f}s", len(scenes), "cảnh")


if __name__ == "__main__":
    main()
