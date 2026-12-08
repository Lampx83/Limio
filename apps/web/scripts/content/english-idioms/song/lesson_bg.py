"""Nền video cho bài hát từng Lesson (thầy 08/12/2026: «khi bài hát đến idiom nào thì phải có cảnh phim của idiom đó»).

  docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v ~/song:/song -v ~/idiom-film:/film:ro --entrypoint python3 vidgen-render:1 \
    /song/code/lesson_bg.py --config /song/in/lessons/book1-l1.json --words /song/out/lessons/book1-l1.words.json \
    --audio /song/in/lessons/book1-l1.mp3 --out /song/out/lessons/book1-l1.bg.mp4 --work /song/out/lessons/bg-l1

Mỗi dòng lời được gán một phim:
  · dòng có thành ngữ → phim của đúng thành ngữ đó (khoá bai60Nx trong --config);
  · dòng dẫn trước hoặc sau trong cùng đoạn → phim của dòng thành ngữ gần nhất (hoà thì theo cặp câu: dòng chẵn đi với dòng sau);
  · điệp khúc (không có thành ngữ) và phần mở đầu, kết → điểm lại lần lượt các phim của bài.
Các dòng liền nhau cùng phim gộp thành một khối; phim mới vào trọn vẹn trước khi câu hát của nó bắt đầu (chuyển cảnh xong sớm LEAD giây).
Khối dài cắt thành cảnh ≤ 8,5 giây, vẫn cùng phim nhưng khác clip. Cảnh đầu của mỗi thành ngữ ưu tiên clip c1 (cảnh nghĩa đen).
Dựng cảnh, ghép chuyển cảnh: dùng lại bg_clips.py (chỉ lấy đoạn không có người nói, chiếu chậm). In ra kế hoạch để soát.
"""
import argparse, json, math, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import karaoke  # noqa: E402
from bg_clips import CLIPS, FADE, SPEECH, XFADES, pick_segments, scene_cmd, usable_clips  # noqa: E402

LEAD = 1.0          # chuyển cảnh (FADE 0,8 s) xong trước khi câu hát bắt đầu
MAX_SCENE = 8.5     # cảnh dài hơn thì cắt
MONTAGE = 3.8       # mở đầu, điệp khúc, kết: mỗi phim chừng này giây
TAIL = 2.5          # phim của câu cuối một phần còn chiếu thêm chừng này giây vào đoạn nhạc dạo


def line_films(lines, films):
    """[khoá phim hoặc None] cho từng dòng; None = điệp khúc, không có thành ngữ."""
    own = []
    for ln in lines:
        hit = [films[p] for _a, _b, p in sorted(ln.runs)]
        own.append(hit[0] if hit else None)
    out = []
    for i, ln in enumerate(lines):
        if own[i]:
            out.append(own[i])
            continue
        sec = ln.d["section"]
        near = [(abs(j - i), j) for j in range(len(lines)) if own[j] and lines[j].d["section"] == sec and lines[j].d.get("src", [None])[0] == ln.d.get("src", [None])[0]]
        if not near:
            out.append(None)
            continue
        best = min(d for d, _ in near)
        cands = sorted(j for d, j in near if d == best)
        if len(cands) > 1:                                   # nằm giữa hai dòng thành ngữ: theo cặp câu
            even = ln.d.get("src", [0, i])[1] % 2 == 0
            cands = [cands[-1] if even else cands[0]]
        out.append(own[cands[0]])
    return out


def plan(lines, films_of_line, order, duration):
    """[(t0, t1, khoá phim, ưu tiên clip n)]: các cảnh nền nối liền từ 0 đến hết bài."""
    blocks = []                                              # [(bắt đầu, khoá phim | None)]
    for ln, f in zip(lines, films_of_line):
        if not blocks or blocks[-1][1] != f:
            blocks.append([max(blocks[-1][0] + 1.0 if blocks else 0.0, ln.start - LEAD), f, ln.end])
        blocks[-1][2] = ln.end
    # đoạn nhạc dạo dài giữa hai phần (không ai hát): khối phim dừng sau câu cuối TAIL giây, phần còn lại điểm lại các phim
    gapped = []
    for i, (t0, f, end) in enumerate(blocks):
        gapped.append([t0, f])
        nxt = blocks[i + 1][0] if i + 1 < len(blocks) else duration
        if f is not None and nxt - (end + TAIL) > MONTAGE:
            gapped.append([end + TAIL, None])
    blocks = gapped
    starts = [b[0] for b in blocks] + [duration]
    scenes, cyc, seen = [], 0, set()
    intro_end = starts[0]

    def montage(t0, t1):
        nonlocal cyc
        n = max(1, round((t1 - t0) / MONTAGE))
        for k in range(n):
            scenes.append((t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n, order[cyc % len(order)], 1 + cyc // len(order)))
            cyc += 1

    if intro_end > 0.5:
        montage(0.0, intro_end)
    elif scenes == [] and blocks:
        blocks[0][0] = 0.0
        starts[0] = 0.0
    for i, (t0, f) in enumerate(blocks):
        t1 = starts[i + 1]
        if f is None:
            montage(t0, t1)
            continue
        n = max(1, math.ceil((t1 - t0) / MAX_SCENE))
        first = f not in seen
        seen.add(f)
        for k in range(n):
            scenes.append((t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n, f, (0 if first else 2) + k))
    return scenes


def clip_len(name):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", os.path.join(CLIPS, name)])
    return float(out.decode().strip())


def segments(film, n, usable, speech, used, d):
    """Đoạn clip cho một cảnh: chỉ phim này; thiếu đoạn im lặng thì lấy cả đoạn có người nói (nền không có tiếng)."""
    # máy sinh phim có thể đang dời một clip sang bên để sinh lại: chỉ dùng clip còn tệp lúc dựng cảnh này
    own = {film: [n for n in usable.get(film, []) if os.path.exists(os.path.join(CLIPS, n))]}
    try:
        return pick_segments({"Verse 1": [film]}, (film, 0), n, own, speech, used, d)
    except SystemExit:
        names = sorted(own[film], key=lambda x: (int(x[-5]) - 1 - n) % 4)
        segs, need = [], d * 0.6
        for name in names * 2:
            if sum(e - b for _, b, e in segs) >= need:
                break
            length = clip_len(name)
            segs.append((name, 0.3, round(min(length - 0.2, 0.3 + need - sum(e - b for _, b, e in segs)), 2)))
        print("  (không đủ đoạn im lặng, lấy cả đoạn có lời)", film, flush=True)
        return segs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config"), ap.add_argument("--words"), ap.add_argument("--audio"), ap.add_argument("--out")
    ap.add_argument("--speech", default=SPEECH), ap.add_argument("--work", default="/song/out/lessons/bg")
    ap.add_argument("--plan-only", action="store_true")
    a = ap.parse_args()
    cfg = karaoke.use_config(a.config)
    films = {i["sung"].lower(): i["film"] for i in cfg["idioms"]}
    order = [i["film"] for i in cfg["idioms"]]
    lines = [karaoke.Line(l) for l in json.load(open(a.words, encoding="utf-8"))["lines"]]
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.audio]).decode().strip())
    fl = line_films(lines, films)
    for ln, f in zip(lines, fl):
        print(f"{ln.start:6.1f}  {f or '—':8s}  {' '.join(w['w'] for w in ln.words)}")
    missing = [f for f in order if f not in fl]
    if missing:
        print("CẢNH BÁO: thành ngữ không nghe thấy trong bài (không có cảnh riêng):", missing)
    scenes = plan(lines, fl, order, dur)
    json.dump({"lines": [[ln.start, f] for ln, f in zip(lines, fl)], "scenes": scenes}, open(os.path.splitext(a.out)[0] + ".plan.json", "w"), indent=1)
    for t0, t1, f, n in scenes:
        print(f"cảnh {t0:6.1f}–{t1:6.1f}  {f}  (ưu tiên c{n % 4 + 1})")
    if a.plan_only:
        return
    speech = json.load(open(a.speech, encoding="utf-8"))
    usable, used = usable_clips(os.path.dirname(CLIPS)), set()
    os.makedirs(a.work, exist_ok=True)
    files, labels = [], []
    for i, (t0, t1, f, n) in enumerate(scenes):
        d = (t1 - t0) + (FADE if i + 1 < len(scenes) else 0)
        segs = segments(f, n, usable, speech, used, d)
        print("cảnh", i, f"{t0:.1f}-{t1:.1f}s", f, [(s[0][:-4], s[1], s[2]) for s in segs], flush=True)
        out = os.path.join(a.work, f"s{i:02d}.mp4")
        if not os.path.exists(out):
            subprocess.run(scene_cmd(i, segs, d, out), check=True)
        files.append(out)
        labels.append((f"[{i}:v]", d))
    inputs = [x for f in files for x in ("-i", f)]
    chain, acc, total = [], labels[0][0], labels[0][1]
    for i in range(1, len(labels)):
        o = f"[x{i}]"
        chain.append(f"{acc}{labels[i][0]}xfade=transition={XFADES[(i - 1) % len(XFADES)]}:duration={FADE}:offset={total - FADE:.3f}{o}")
        acc, total = o, total - FADE + labels[i][1]
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(chain) or "null", "-map", acc, "-an", "-c:v", "libx264", "-preset", "medium",
           "-crf", "16", "-pix_fmt", "yuv420p", "-t", f"{dur:.2f}", a.out]
    subprocess.run(cmd, check=True)
    print("xong", a.out, f"{total:.1f}s", len(scenes), "cảnh")


if __name__ == "__main__":
    main()
