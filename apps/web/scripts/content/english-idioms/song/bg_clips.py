"""Nền video cho karaoke: ghép clip của chính các phim Book 1 (đã soát đạt), chỉ lấy đoạn KHÔNG có người nói (speech.py) và chiếu chậm.

  docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v ~/song:/song -v ~/idiom-film:/film:ro --entrypoint python3 vidgen-render:1 \
    /song/code/bg_clips.py --words /song/out/leo-A.words.json --audio /song/in/leo-A.mp3 --out /song/out/bg-clips-A.mp4

Mỗi cảnh (theo build_scenes của karaoke.py) là vài đoạn im lặng ghép lại, kéo chậm cho đủ thời lượng (nội suy khung hình), lia khung theo một kiểu
(trái→phải, dưới→lên, phải→trái, trên→xuống, chéo, phóng to, thu nhỏ; không có cảnh đứng yên), dải đáy 17% bị cắt vì có clip dính phụ đề; mỗi chỗ nối một kiểu chuyển cảnh, 0,8 giây.
Phim chọn theo thành ngữ trong lời (PICKS), clip không lặp trong cả bài. Mỗi cảnh dựng riêng ra --work rồi nối.
"""
import argparse, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from karaoke import Line, build_scenes  # noqa: E402

FADE = 0.8
MOVES = {"lr": ("(iw-ow)*t/{d}", "(ih-oh)/2"), "rl": ("(iw-ow)*(1-t/{d})", "(ih-oh)/2"), "up": ("(iw-ow)/2", "(ih-oh)*(1-t/{d})"),
         "down": ("(iw-ow)/2", "(ih-oh)*t/{d}"), "dl": ("(iw-ow)*t/{d}", "(ih-oh)*t/{d}"), "ur": ("(iw-ow)*(1-t/{d})", "(ih-oh)*(1-t/{d})"),
         "zin": "1.0+0.12*t/{d}", "zout": "1.12-0.12*t/{d}"}          # zin/zout: phóng to/thu nhỏ chậm; mọi cảnh đều chuyển động, không còn kiểu đứng yên
ORDER = ["lr", "zin", "up", "rl", "zout", "dl", "down", "ur"]
XFADES = ["fade", "smoothleft", "circleopen", "wipeup", "smoothright", "dissolve", "horzopen", "slideleft"]
CLIPS = os.environ.get("SONG_CLIPS", "/film/out/clips")
SPEECH = os.environ.get("SONG_SPEECH", "/song/out/clip-speech.json")   # speech.py: các đoạn có người nói trong từng clip
SPEED, MIN_SPEED, MIN_WINDOW = 0.65, 0.45, 1.0                            # chiếu chậm 0,65 lần (không chậm hơn 0,45); đoạn im lặng ngắn hơn 1 s thì bỏ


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


def quiet_windows(speech, key, length=8.0):
    """[(bắt đầu, kết thúc)] các đoạn của clip KHÔNG có người nói (speech.py), bỏ đoạn ngắn hơn MIN_WINDOW và chừa 0,1 s sát chỗ nói."""
    spans, out, t = sorted(speech.get(key, [[0.0, length]])), [], 0.0
    for a, b in spans + [[length, length]]:
        lo, hi = t + (0.1 if t else 0.0), a - (0.1 if a < length else 0.0)
        if hi - lo >= MIN_WINDOW:
            out.append((round(lo, 2), round(hi, 2)))
        t = max(t, b)
    return out


def pick_segments(plan, key_i, n, usable, speech, used, d):
    """Các đoạn im lặng (tên clip, từ, đến) ghép thành cảnh dài d giây khi chiếu chậm SPEED lần: ưu tiên phim theo kế hoạch, clip chưa dùng."""
    key, i = key_i
    films = plan.get(key, plan["Verse 1"])
    films = films[i % len(films)] if films and isinstance(films[0], list) else films
    order = [films[(n + k) % len(films)] for k in range(len(films))] + [f for f in sorted(usable) if f not in films]
    need, segs = d * SPEED, []
    for reuse in (False, True):
        for film in order:
            for name in sorted(usable.get(film, []), key=lambda x: (int(x[-5]) - 1 - n) % 4):
                if (name in used and not reuse) or any(sg[0] == name for sg in segs):
                    continue
                best = max(quiet_windows(speech, name[:-4]), key=lambda w: w[1] - w[0], default=None)
                if best:
                    take = min(best[1] - best[0], need - sum(e - b for _, b, e in segs))
                    segs.append((name, best[0], round(best[0] + take, 2)))
                    used.add(name)
                if sum(e - b for _, b, e in segs) >= need - 0.05 or len(segs) >= 5:
                    return segs
        if sum(e - b for _, b, e in segs) >= d * MIN_SPEED:
            return segs
    raise SystemExit(f"không đủ đoạn im lặng cho cảnh {n} ({d:.1f}s)")


def scene_cmd(i, segs, d, out):
    """ffmpeg dựng riêng cảnh i: ghép các đoạn, kéo chậm cho đủ d giây (nội suy khung hình), lia khung theo kiểu của cảnh."""
    inputs, parts, labels = [], [], []
    for k, (name, a, b) in enumerate(segs):
        inputs += ["-i", os.path.join(CLIPS, name)]
        # cắt bỏ dải đáy 17% (nơi phụ đề dính trong hình của vài clip) rồi phóng lại cho đủ khung; khung lời che phần đáy còn lại
        parts.append(f"[{k}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,crop=1600:900:160:0,scale=1920:1080,fps=30,"
                     f"trim=start={a}:end={b},setpts=PTS-STARTPTS[s{k}]")
        labels.append(f"[s{k}]")
    total = sum(b - a for _, a, b in segs)
    move = MOVES[ORDER[i % len(ORDER)]]
    pan = ""
    if isinstance(move, str):
        z = move.format(d=f"{d:.3f}")
        pan = f",scale=w='trunc(1920*({z})/2)*2':h='trunc(1080*({z})/2)*2':eval=frame,crop=1920:1080"
    elif move:
        x, y = (e.format(d=f"{d:.3f}") for e in move)
        pan = f",scale=2112:1188,crop=1920:1080:x='{x}':y='{y}'"
    chain = (f"{''.join(labels)}concat=n={len(segs)}:v=1[c];[c]setpts=PTS*{d / total:.4f},minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:vsbmc=1,"
             f"trim=duration={d:.3f},setpts=PTS-STARTPTS{pan},setsar=1,fps=30,format=yuv420p[v]")
    return ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(parts + [chain]), "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "14", out]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--words"), ap.add_argument("--audio"), ap.add_argument("--out"), ap.add_argument("--speech", default=SPEECH)
    ap.add_argument("--work", default="/song/out/bg-scenes")
    a = ap.parse_args()
    lines = [Line(l) for l in json.load(open(a.words, encoding="utf-8"))["lines"]]
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.audio]).decode().strip())
    speech = json.load(open(a.speech, encoding="utf-8"))
    usable, used = usable_clips(os.path.join(os.path.dirname(CLIPS), "")), set()
    scenes = build_scenes(lines, dur, with_key=True)
    os.makedirs(a.work, exist_ok=True)
    files, labels = [], []
    for i, (t0, t1, _png, key_i) in enumerate(scenes):
        d = (t1 - t0) + (FADE if i + 1 < len(scenes) else 0)
        segs = pick_segments(PICKS, key_i, i, usable, speech, used, d)
        got = sum(e - b for _, b, e in segs)
        print("cảnh", i, f"{t0:.0f}-{t1:.0f}s", key_i[0], [(n[:-4], b, e) for n, b, e in segs], f"tốc độ {got / d:.2f}", flush=True)
        f = os.path.join(a.work, f"s{i:02d}.mp4")
        if not os.path.exists(f):
            subprocess.run(scene_cmd(i, segs, d, f), check=True)
        files.append(f)
        labels.append((f"[{i}:v]", d))
    inputs = [x for f in files for x in ("-i", f)]
    chain, acc, total = [], labels[0][0], labels[0][1]
    for i in range(1, len(labels)):
        out = f"[x{i}]"
        chain.append(f"{acc}{labels[i][0]}xfade=transition={XFADES[(i - 1) % len(XFADES)]}:duration={FADE}:offset={total - FADE:.3f}{out}")
        acc, total = out, total - FADE + labels[i][1]
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(chain), "-map", acc, "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "16",
           "-pix_fmt", "yuv420p", "-t", f"{dur:.2f}", a.out]
    subprocess.run(cmd, check=True)
    print("xong", a.out, f"{total:.1f}s", len(scenes), "cảnh")


if __name__ == "__main__":
    main()
