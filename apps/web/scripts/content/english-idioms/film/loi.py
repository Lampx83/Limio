"""Nghe lại lời thoại của clip LTX trước khi dựng Video nhà Rosie: lấy đúng mốc câu thoại (thay cho cách dò theo độ to),
làm câm những chữ máy nói thêm sau câu (04/12/2026: 5/16 clip bài 1 đọc luôn chữ «Clear» trong câu lệnh vẽ), chép clip
sang thư mục dựng và viết phim.json.

Chạy trên 232, trong ảnh vidgen-lesson:2 (có faster_whisper và ffmpeg):
  docker run --rm --network none --user $(id -u):$(id -g) -e HOME=/tmp -e HF_HUB_OFFLINE=1 \
    -v ~/idiom-film:/film -v ~/idiom-templates:/templates -v ~/vidgen-render/voiceclone/hf:/hf:ro \
    --entrypoint python3 vidgen-lesson:2 /film/code/film/loi.py bai001 rosie/l001 mobai/l001
rồi dựng: cd ~/idiom-templates && sh run.sh rosie assets/rosie/l001 out-rosie
"""
import argparse, collections, difflib, json, os, re, shutil, subprocess, sys

Window = collections.namedtuple("Window", "start end mute ok heard lead", defaults=(0,))   # lead: số chữ máy nói thừa TRƯỚC câu thoại
STRAY = 3        # từ ngần này chữ thừa trước câu là lời vô nghĩa (máy quay đọc lời dặn, 28/12/2026); một hai chữ có thể là nghe nhầm tiếng thở
LONGEST = 0.8    # máy nghe hay kéo giờ bắt đầu chữ đầu câu về trước, đè lên tiếng thừa; một chữ thật hiếm khi dài hơn chừng này (giây)
SAME = {"ms": "miss", "mrs": "missus", "mr": "mister", "um": "um", "uh": "um", "okay": "ok", "z's": "zs",
        **{str(n): w for n, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve".split())}}


def norm(word):
    w = re.sub(r"[^a-z0-9']", "", word.lower())
    return SAME.get(w, w)


def glue(words, whole):
    """Nối hai, ba chữ liền nhau thành một khi bên kia viết liền (`whole`): máy nghe tách «bright-eyed» thành «bright» và «-eyed», «indeed» thành «in deed»."""
    out, i = [], 0
    while i < len(words):
        size = next((n for n in (3, 2) if i + n <= len(words) and norm("".join(w[0] for w in words[i:i + n])) in whole and not any(norm(w[0]) in whole for w in words[i:i + n])), 1)
        out.append(words[i] if size == 1 else ("".join(w[0] for w in words[i:i + size]), words[i][1], words[i + size - 1][2])); i += size
    return out


def window(words, line):
    """words: [(chữ, đầu, cuối)] máy nghe được; line: câu trong kịch bản. Chỉ làm câm khi nghe đúng được chữ cuối câu."""
    text = " ".join(w[0] for w in words)
    if not words: return Window(0.0, 0.0, [], False, text)
    written = glue([(t, 0, 0) for t in line.split() if norm(t)], {norm(w[0]) for w in words})
    words = glue(words, {norm(t) for t in line.split()})
    script, heard = [norm(w[0]) for w in written], [norm(w[0]) for w in words]
    hits = [(b.a + k, b.b + k) for b in difflib.SequenceMatcher(a=script, b=heard, autojunk=False).get_matching_blocks() for k in range(b.size)]
    tail = next((h for s, h in hits if s == len(script) - 1), None)
    if tail is None: return Window(words[0][1], words[-1][2], [], False, text)
    end = words[tail][2]
    # Câu bắt đầu ở chữ khớp đầu tiên trong đoạn sát chữ cuối câu: lời thừa phía trước có thể trùng vài chữ với kịch bản.
    low = max(0, tail - len(script) - 1)
    head = low + next((b.b for b in difflib.SequenceMatcher(a=script, b=heard[low:tail + 1], autojunk=False).get_matching_blocks() if b.size), 0)
    ok, mute = len(hits) >= 0.8 * len(script), []
    begin = round(max(words[head][1], words[head][2] - LONGEST), 2)     # chữ đầu câu bị kéo dài về trước thì tính lùi từ lúc nó hết
    if ok and head >= STRAY:
        mute = [(round(max(0.0, words[0][1] - 0.1), 2), round(begin - 0.03 if begin > words[head][1] + 0.01 else min(words[head - 1][2] + 0.1, begin - 0.03), 2))]
    if words[tail + 1:]:
        first, last = words[tail + 1], words[-1]
        start = first[1] - 0.12 if first[1] - end >= 0.15 else min(end + 0.03, first[1])   # chừa đuôi chữ cuối câu
        mute.append((round(start, 2), round(last[2] + 0.25, 2)))
    return Window(begin if ok else words[0][1], end, mute, ok, text, head)


def shot_line(key):
    """Câu thoại trong kịch bản của một clip, vd. bai002a-c1."""
    from lessons import LESSON_FILMS, split
    film, part = split(key)
    return LESSON_FILMS[film]["shots"][int(part[1:]) - 1]["en"]


def hear(model, source, line):
    segments, _ = model.transcribe(source, language="en", word_timestamps=True, beam_size=5, condition_on_previous_text=False)
    return window([(x.word.strip(), float(x.start), float(x.end)) for s in segments for x in s.words], line)


def main():
    a = argparse.ArgumentParser(); a.add_argument("lesson", nargs="?"); a.add_argument("folder", nargs="?"); a.add_argument("names", nargs="?")
    a.add_argument("--only"); a.add_argument("--lang", default="vi")
    a.add_argument("--check", help="chỉ nghe một clip (vd. bai002a-c1) rồi in một dòng JSON, dùng khi soát (soat.py)")
    o = a.parse_args()
    if not o.check and not o.names: a.error("cần <bài> <thư mục dựng> <thư mục tiếng tên thành ngữ>")
    here = os.path.dirname(os.path.abspath(__file__))
    templates = os.environ.get("TEMPLATES", "/templates"); clips = os.path.join(os.environ.get("FILM_OUT", "/film/out"), "clips")
    sys.path[:0] = [here, templates]
    from lessons import LESSON_FILMS
    from faster_whisper import WhisperModel
    load = lambda: WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=8, download_root="/hf/whisper", local_files_only=True)
    if o.check:
        w = hear(load(), os.path.join(clips, o.check + ".mp4"), shot_line(o.check))
        print(json.dumps({"ok": w.ok, "heard": w.heard, "lead": w.lead, "at": [round(w.start, 2), round(w.end, 2)], "mute": w.mute}, ensure_ascii=False))
        return
    import rosie
    rel = os.path.join("assets", o.folder)
    path = os.path.join(templates, rel, "phim.json")
    old = {f["key"]: f.get("speech") for f in json.load(open(path))["films"]} if os.path.exists(path) else {}
    rosie.plan(o.lesson, rel, os.path.join("assets", o.names), o.lang)
    data = json.load(open(path))
    wanted = o.only.split(",") if o.only else [f["key"] for f in data["films"]]
    model = load()
    doubts = []
    for film in data["films"]:
        key = film["key"]
        if key not in wanted:
            if old.get(key): film["speech"] = old[key]
            continue
        film["speech"] = {}
        for i, shot in enumerate(LESSON_FILMS[key]["shots"], 1):
            source = os.path.join(clips, f"{key}-c{i}.mp4"); target = os.path.join(templates, rel, key, f"canh-{i}.mp4")
            w = hear(model, source, shot["en"])                       # mốc câu dò trên clip gốc
            audio = source                                            # giữ giọng gốc LTX, không đổi giọng (thầy 10/12/2026)
            if w.mute:
                chain = ",".join(f"volume=0:enable='between(t,{x},{y})'" for x, y in w.mute)
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", audio, "-c:v", "copy", "-af", chain, "-c:a", "aac", "-b:a", "192k", target + ".part.mp4"], check=True)
                os.replace(target + ".part.mp4", target)
            else:
                shutil.copyfile(audio, target)
            if w.end > w.start: film["speech"][str(i)] = [round(w.start, 2), round(w.end, 2)]
            if not w.ok: doubts.append(f"{key}-c{i}")
            print(f"{key}-c{i} {'' if w.ok else 'CẦN NGHE LẠI '}{w.start:.2f}-{w.end:.2f} câm {w.mute} | {w.heard}", flush=True)
    json.dump(data, open(path, "w"), ensure_ascii=False, indent=1)
    print("XONG", ",".join(wanted), "| cần nghe lại:", ", ".join(doubts) or "không")


if __name__ == "__main__":
    main()
