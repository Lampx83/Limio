"""Trên 232: thành ngữ nào đủ dữ liệu (4 clip đã soát đạt, tranh màu nước, nội dung thẻ) thì tự dựng 4 video dọc rồi gửi sang 224,
ở đó video/fetch_shorts.py thêm vào kênh English Idioms trên limio.vn/shorts (thầy 10/12/2026). Dịch vụ người dùng idiom-shorts.

  python3 auto_shorts.py              # vòng lặp: 10 phút một lượt, làm lần lượt từng thành ngữ
  python3 auto_shorts.py once         # một lượt rồi thoát
  python3 auto_shorts.py make 601f    # chỉ dựng một thành ngữ, không gửi (để xem thử)
  python3 auto_shorts.py install      # cài và bật dịch vụ

Mọi thứ nội dung đều lấy tự động: lời thoại từ lessons.py, mốc từng chữ do Whisper nghe clip (nghe.py), vị trí người nói do
Qwen nhìn khung hình, câu đố do Qwen viết, tiếng đọc trang cuối qua Vidgen. Không nghe ra đúng câu thoại thì bỏ qua thành ngữ đó
và ghi lý do vào state.json; clip được sinh lại (dấu đổi) thì tự làm lại.

Thư mục ~/idiom-shorts: code/ (tệp này, ba_kieu.py, nghe.py, 2 logo), work/<mã>-<dấu>/, gui/ (zip chờ gửi), state.json, auto.log.
Đổi khuôn video thì tăng VERSION: mọi thành ngữ được dựng lại, tên tệp mới (trình duyệt lưu đệm một tuần).

Từ 13/12/2026 (thầy): bản phim chỉ dựng từ cảnh người duyệt đã bấm [Đạt], và mỗi thành ngữ chỉ một kiểu (style_of), trừ những thành ngữ đã đăng
đủ 4 kiểu từ trước. Short loại ảnh (không cần chờ phim) ở anh.py, chạy chung dịch vụ này.
"""
import contextlib
import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)
import sys
import time
import urllib.request
import zipfile

sys.path += [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from toi_luot import toi_luot   # admin chọn giáo trình cho máy làm; nhiều giáo trình cùng lúc

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
BASE = os.path.join(HOME, "idiom-shorts")
FILM = os.path.join(HOME, "idiom-film")
CARDS = os.path.join(FILM, "the-book1", "the.json")
ART = os.path.join(HOME, "limio-test", "in", "assets30")
for _code in (os.path.join(HERE, "..", "film"), os.path.join(FILM, "code", "media"), os.path.join(FILM, "code", "video"), os.path.join(FILM, "code", "film")):
    if os.path.isdir(_code):
        sys.path.insert(0, _code)
from loi import norm  # noqa: E402

KIND, WORKER = "idiom-shorts-publish", "limio-idiom-shorts"
VERSION = "s1"
CHANNEL = "english-idioms"
STYLES = (("v01", 1), ("v03", 2), ("v05", 3), ("v07", 4))       # kiểu dựng → số thứ tự trên trang (thầy đánh số 1–4)
NARRATOR = "af_heart"
EVERY = 600
TRIES = 3                                                        # lỗi tạm (mạng, máy bận) thì thử lại ngay từng ấy lượt
LATER = 3 * 3600                                                 # sau đó 3 giờ thử một lần, mãi đến khi được (thầy 10/12/2026: không bỏ cuộc)
WHERE = ('This is one frame of a cartoon. The scene: {scene}. The person speaking right now is: {voice}. '
         'Give the bounding box of that speaker, and of the main other character they are talking to (null if nobody else). '
         'Answer with JSON only: {{"speaker": [left, top, right, bottom], "listener": [left, top, right, bottom]}} using coordinates from 0 to 1000.')
QUIZ = ('English idiom: "{idiom}". It means: {meaning}.\n'
        'Write a quiz for English learners. "right": a very short paraphrase of that meaning. "wrong": two other meanings that a learner who '
        'has never heard the idiom could really believe: ordinary, sensible everyday actions or situations suggested by its words, but clearly '
        'NOT its meaning. Never silly, never the opposite of the right answer, never mention the idiom. Example for "get a move on": '
        '{{"right": "to hurry up", "wrong": ["to move to a new house", "to start a new dance"]}}. All three in the same grammatical form, '
        'plain English, 3 to 6 words, at most 30 characters each. Answer with JSON only: {{"right": "...", "wrong": ["...", "..."]}}')


JUDGE = ('The English idiom "{idiom}" means: {meaning}.\n'
         'For each answer below, say whether a teacher could accept it as correct, fully or partly, because it is close to that meaning.\n'
         '1) {a}\n2) {b}\n3) {c}\n'
         'Answer with JSON only: {{"acceptable": [true or false, true or false, true or false]}}')


class Skip(Exception):
    """Dữ liệu chưa dùng được (không nghe ra câu thoại…): thử lại ngay vô ích, để LATER giây sau hoặc khi clip đổi."""


def due(entry, now):
    """Thành ngữ này đến lượt dựng chưa: chưa gửi được thì luôn còn được thử, hỏng nhiều lần chỉ giãn ra."""
    if entry.get("sent"):
        return False
    if entry.get("skip") or entry.get("tries", 0) >= TRIES:
        return now - entry.get("failed_at", 0) >= LATER * min(8, 2 ** max(0, entry.get("skips", 1) - 1))   # 3, 6, 12 rồi 24 giờ
    return True


# ---------------------------------------------------------------- phần tính, không đụng máy chủ

def art_name(code):
    """Tranh màu nước của thành ngữ trong bộ ảnh sách: 601f → 1-6.webp (bài 1, cụm thứ 6)."""
    return f"{int(code[:3]) - 600}-{ord(code[3]) - ord('a') + 1}.webp"


def slug(idiom):
    return re.sub(r"[^a-z0-9]+", "-", idiom.lower().replace("'", "")).strip("-")


CONTRACTION = {"'re": "are", "'m": "am", "'ll": "will", "'ve": "have"}
SPELLING = {"doughnut": "donut", "plough": "plow", "darndest": "darnedest", "grey": "gray", "colour": "color"}


def stem(word):
    """Dạng so sánh của một chữ: bỏ s cuối (máy nghe hay thêm/bớt số nhiều) và gộp vài cách viết khác nhau."""
    w = re.sub(r"'s$", "s", norm(word))           # «Two's» nghe thành «twos» hay «2's»
    digits = re.fullmatch(r"(\d+)s", w)           # «6s» nghe thành «sixes»
    if digits and norm(digits[1]) != digits[1]:
        w = norm(digits[1]) + ("es" if norm(digits[1]).endswith(("x", "s")) else "s")
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        w = w[:-1]
    return SPELLING.get(w, w)


def tidy(script, heard):
    """Đưa chữ máy nghe về cùng cách tách chữ với kịch bản: «we're» → we are, «freejuice» ↔ free juice, «goal posts» ↔ goalposts.
    Giờ của chữ bị tách chia đều, chữ bị ghép lấy đầu chữ trước, cuối chữ sau."""
    wanted = set(script) | {stem(w) for w in script}
    out = []
    for word, a, b in heard:
        glued = re.fullmatch(r"([A-Za-z])(\d+(?:['’]?s)?)", word.strip(".,!?;:"))      # «See? Two's» nghe thành «C2's»
        if glued:
            mid = (a + b) / 2
            out += [[glued[1], a, mid], [glued[2], mid, b]]
            continue
        w = norm(word)
        cut = next((c for c in CONTRACTION if w.endswith(c) and len(w) > len(c)), None)
        if cut and w[:-len(cut)] + CONTRACTION[cut] not in wanted:
            parts = [word[:-len(cut)], CONTRACTION[cut]]
        else:
            parts = next(([x, y] for x, y in ((script[i], script[i + 1]) for i in range(len(script) - 1)) if x + y == stem(w) or x + y == w), [word])
        if len(parts) == 1:
            out.append([word, a, b])
            continue
        mid = (a + b) / 2
        out += [[parts[0], a, mid], [parts[1], mid, b]]
    i = 0
    merged = []
    while i < len(out):
        for n in (4, 3, 2):                           # «stick in the mud» nghe thành bốn chữ, kịch bản viết một chữ
            if i + n <= len(out) and "".join(stem(x[0]) for x in out[i:i + n]) in wanted:
                merged.append(["".join(x[0] for x in out[i:i + n]), out[i][1], out[i + n - 1][2]])
                i += n
                break
        else:
            merged.append(out[i])
            i += 1
    return merged


def align(line, heard):
    """Khớp câu trong kịch bản với những chữ máy nghe được [(chữ, đầu, cuối)]. Không nghe ra câu thì None; không thì
    words: giờ bắt đầu từng chữ (đúng số chữ của line.split()), end: hết câu, before / after: chữ thừa trước và sau câu."""
    script = [stem(w) for w in line.split()]
    script_words = [norm(w) for w in line.split()]
    heard = tidy(script_words, heard)
    got = [stem(w[0]) for w in heard]
    pairs = {}
    matcher = difflib.SequenceMatcher(a=script, b=got, autojunk=False)
    for block in matcher.get_matching_blocks():
        for k in range(block.size):
            pairs[block.a + k] = block.b + k
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():     # chữ gần giống (week/weak, tango/tangle) trong khúc thay đều
        if tag == "replace" and i2 - i1 == j2 - j1:
            for k in range(i2 - i1):
                if difflib.SequenceMatcher(a=script[i1 + k], b=got[j1 + k]).ratio() >= 0.7:
                    pairs[i1 + k] = j1 + k
    if len(script) - 1 not in pairs or len(pairs) < 0.8 * len(script):
        return None
    known = sorted(pairs)
    words = []
    for i in range(len(script)):
        if i in pairs:
            words.append(heard[pairs[i]][1])
            continue
        left = max((k for k in known if k < i), default=None)
        right = min(k for k in known if k > i)
        if left is None:
            words.append(max(0.0, heard[pairs[right]][1] - 0.3 * (right - i)))
        else:
            a, b = heard[pairs[left]][2], heard[pairs[right]][1]
            words.append(a + (b - a) * (i - left - 1) / (right - left))
    first, tail = pairs[known[0]], pairs[known[-1]]
    return {"words": [round(w, 2) for w in words], "end": heard[tail][2],
            "before": heard[first - 1][2] if known[0] == 0 and first > 0 else None,
            "after": heard[tail + 1][1] if tail + 1 < len(heard) else None}


def cut(found, seconds):
    """Đoạn lấy trong clip: vào trước câu 1,4 giây, ra sau câu 1,4 giây, né những chữ máy nói thêm. Trả (a, b, đứng hình thêm)."""
    start, end = found["words"][0], found["end"]
    a = max(0.0, start - 1.4)
    if found["before"] is not None:
        a = max(a, min(found["before"] + 0.05, start - 0.05))
    b = min(seconds, end + 1.4)
    if found["after"] is not None:
        b = min(b, max(end + 0.05, found["after"] - 0.08))
    return round(a, 2), round(b, 2), round(max(0.3, 1.2 - (b - end)), 2)


def centre_x(box):
    """Tâm ngang (trong clip rộng 1920) của khung máy chỉ theo toạ độ 0–1000; máy trả sai thì None."""
    try:
        left, _, right, _ = (float(v) for v in box)
    except (TypeError, ValueError):
        return None
    return round((left + right) / 2 * 1.92) if 0 <= left < right <= 1000 else None


def quiz_problems(idiom):
    def check(obj):
        if not isinstance(obj, dict) or not isinstance(obj.get("wrong"), list) or len(obj["wrong"]) != 2:
            return ['answer must have "right" (a string) and "wrong" (a list of exactly 2 strings)']
        three = [obj.get("right"), *obj["wrong"]]
        out = []
        for text in three:
            if not isinstance(text, str) or not 2 <= len(text.split()) <= 7 or len(text) > 32:
                out.append(f"«{text}» must be 3 to 6 words and at most 30 characters")
            elif idiom.lower() in text.lower():
                out.append(f"«{text}» must not contain the idiom")
        if not out and len({t.lower() for t in three}) < 3:
            out.append("the three answers must be different")
        return out
    return check


def too_close(verdict, quiz):
    """Máy soát xét [đúng, sai 1, sai 2]: đáp án sai mà chấp nhận được thì câu đố hỏng."""
    marks = verdict.get("acceptable") if isinstance(verdict, dict) else None
    if not isinstance(marks, list) or len(marks) != 3:
        return ["the answers could not be checked, write different ones"]
    return [f"«{text}» is too close to the real meaning, use something completely different" for text, ok in zip(quiz["wrong"], marks[1:]) if ok]


def arrange(code, quiz):
    """Xếp đáp án đúng vào một chỗ cố định theo mã (chạy lại ra y như cũ). Trả (ba lựa chọn, vị trí đúng)."""
    answer = int(hashlib.md5(code.encode()).hexdigest(), 16) % 3
    choices = list(quiz["wrong"])
    choices.insert(answer, quiz["right"])
    return choices, answer


def reading_times(name, ex1, ex2, ex3):
    """Mốc trang cuối theo độ dài bốn đoạn đọc. doc.mp3 = tên (nghỉ 0,45) ví dụ 1 (nghỉ 0,5) ví dụ 2, phát từ giây 0,75."""
    first = name + 0.45
    second = first + ex1 + 0.5
    third = 0.75 + second + ex2 + 0.4
    return {"example_at": [round(0.75 + first, 2), round(0.75 + second, 2), round(third - 0.1, 2)],
            "third_at": round(third, 2), "end_seconds": round(third + ex3 + 1.2, 2)}


def style_of(code):
    """(kiểu, số) của một thành ngữ: cứ bốn thành ngữ liền nhau dùng đủ bốn kiểu, thứ tự xáo theo mã nên chạy lại vẫn vậy."""
    block, place = divmod((int(code[:3]) - 601) * 6 + "abcdef".index(code[3]), 4)
    return sorted(STYLES, key=lambda s: hashlib.md5(f"{block}:{s[0]}".encode()).hexdigest())[place]


def approved_frames(code, verdicts, film_out):
    """Đường dẫn bốn khung của một thành ngữ nếu khung nào cũng được người duyệt bấm [Đạt] đúng bản đang có; không thì None."""
    paths = []
    for part in ("den", "F", "T", "P"):
        entry = verdicts.get(f"bai{code}-{part}") or {}
        path = os.path.join(film_out, "khung-bai", f"bai{code}-{part}.png")
        if not (entry.get("human") and entry.get("ok") and os.path.exists(path) and entry.get("md5") == file_md5(path)):
            return None
        paths.append(path)
    return paths


def entries(card, fp, styles=STYLES):
    """Các dòng của danh sách /shorts cho một thành ngữ."""
    base = slug(card["name"])
    return [{"id": f"{base}-{n}", "title": card["name"], "meaning": card["meaning"], "video": f"{base}-{n}-{fp}.mp4",
             "poster": f"{base}-{n}-{fp}.jpg", "card": card["code"], "channel": CHANNEL} for _, n in styles]


# ---------------------------------------------------------------- trên 232

def read(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def run(*command, timeout=3600):
    with cpu_slot(command[0]) if heavy(command) else contextlib.nullcontext():
        return subprocess.run(command, check=True, timeout=timeout, capture_output=True, text=True).stdout


def file_md5(path):
    with open(path, "rb") as f:
        return hashlib.md5(f.read()).hexdigest()


def waiting():
    """[(mã, thẻ, dấu)] mọi thành ngữ đủ dữ liệu: 4 clip đã soát đạt đúng bản đang có, có tranh màu nước."""
    import soat
    from worker import md5, path_of
    state = read(os.path.join(FILM, "out", "soat.json"), {})
    out = []
    for card in read(CARDS, []):
        code = card["code"]
        clips = [f"bai{code}-c{i}" for i in (1, 2, 3, 4)]
        art = os.path.join(ART, art_name(code))
        if len(card.get("examples") or []) < 3 or not os.path.exists(art):
            continue
        if not all(os.path.exists(path_of(k)) and soat.passed(k, state, md5) for k in clips):
            continue
        if not approved_frames(code, state, os.path.join(FILM, "out")):      # thầy 13/12/2026: chưa duyệt thì không dựng
            continue
        text = json.dumps([card["name"], card["ipa"], card["meaning"], card["examples"][:3]], ensure_ascii=False)
        mark = "|".join([VERSION, text, file_md5(art), *(md5(k) for k in clips)])
        out.append((code, card, hashlib.md5(mark.encode()).hexdigest()[:8]))
    return out


def docker(work, script, *args, hear=False, timeout=3600):
    extra = ["-e", "HF_HUB_OFFLINE=1", "-v", f"{HOME}/vidgen-render/voiceclone/hf:/hf:ro"] if hear else []
    return run("docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "--cpus", str(THREADS), *extra,
               "-v", f"{work}:/w", "--entrypoint", "python3", "vidgen-lesson:2", f"/w/{script}", *args, timeout=timeout)


def hear(names, lines, listen, known=False):
    """{tên clip: [(chữ, đầu, cuối)]}. `known`: tiếng do máy đọc từ chính câu kịch bản, nên câu nào chưa nghe ra thì nghe lại một lần,
    cho máy biết trước câu (thử 23/12/2026: 5/6 câu nghe đúng ngay; đưa câu sai thì máy không chép theo, 12/12). Clip phim diễn viên có thể
    nói sai thật nên không bao giờ gợi ý."""
    heard = listen(names, None)
    missed = {n: shot["en"] for n, shot in zip(names, lines) if not align(shot["en"], heard[n])}
    return {**heard, **listen(list(missed), missed)} if known and missed else heard


def shots(work, code, lines, known=False):
    """Bốn cảnh: đoạn lấy, lời, mốc từng chữ, chỗ người nói đứng. `lines`: bốn cảnh của kịch bản (en, img, voice)."""
    import soat
    names = [f"bai{code}-c{i}.mp4" for i in (1, 2, 3, 4)]

    def listen(some, hints):
        if hints:
            save(os.path.join(work, "goi-y.json"), hints)
        return json.loads(docker(work, "nghe.py", *(["--goi-y=/w/goi-y.json"] if hints else []), *(f"/w/{n}" for n in some),
                                 hear=True).strip().splitlines()[-1])

    heard = hear(names, lines, listen, known)
    out = []
    for n, (name, shot) in enumerate(zip(names, lines), 1):
        found = align(shot["en"], heard[name])
        if not found:
            raise Skip(f"cảnh {n}: không nghe ra câu «{shot['en']}», máy nghe: {' '.join(w[0] for w in heard[name])[:120]}")
        clip = os.path.join(work, name)
        a, b, hold = cut(found, soat.duration(clip))
        question = WHERE.format(scene=shot.get("img", "")[:300], voice=shot.get("voice", "one of the characters"))
        track, others = [], []
        for t in (found["words"][0], (found["words"][0] + found["end"]) / 2, found["end"]):
            seen = soat.look(soat._jpeg(clip, round(t, 2)), question)
            x = centre_x(seen.get("speaker"))
            if x is not None:
                track.append([round(t, 2), x])
            other = centre_x(seen.get("listener"))
            if other is not None:
                others.append(other)
        track = track or [[0, 960]]
        out.append({"a": a, "b": b, "hold": hold, "text": shot["en"], "words": found["words"], "speaker": track,
                    "listener": sorted(others)[len(others) // 2] if others else 960})
    return out


def qwen(prompt, temperature):
    """Hỏi Qwen tự host trên 232 (cùng khoá và địa chỉ như soat.look)."""
    import soat
    key = next(l.split("=", 1)[1].strip() for l in open(os.path.expanduser("~/.config/qwen232/key.env")) if l.startswith("QWEN_KEY="))
    ip = run("docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}", timeout=60).split()[0]
    body = {"model": "qwen3.5-35b-a3b-int4", "temperature": temperature, "max_tokens": 300, "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "user", "content": prompt}]}
    request = urllib.request.Request(f"http://{ip}:8000/v1/chat/completions", data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=600) as r:
        return soat.parse(json.loads(r.read())["choices"][0]["message"]["content"])


def quiz_for(card):
    check, problems = quiz_problems(card["name"]), []
    for t in range(8):
        prompt = QUIZ.format(idiom=card["name"], meaning=card["meaning"])
        if problems:
            prompt += "\n\nAn earlier answer had these problems, avoid them:\n- " + "\n- ".join(problems)
        quiz = qwen(prompt, 0.7 + 0.05 * t)
        problems = check(quiz)
        if not problems:
            judge = JUDGE.format(idiom=card["name"], meaning=card["meaning"], a=quiz["right"], b=quiz["wrong"][0], c=quiz["wrong"][1])
            problems = too_close(qwen(judge, 0), quiz)
        if not problems:
            return arrange(card["code"], quiz)
    raise Skip(f"Qwen không viết được câu đố: {problems[0]}")


def reading(work, card):
    """Tiếng đọc trang cuối: doc.mp3 (tên + hai ví dụ) và vidu3.wav."""
    import soat
    from build import tts
    texts = [card["name"] + ".", *card["examples"][:3]]
    paths = [os.path.join(work, f"doc-{i}.wav") for i in range(4)]
    for text, path in zip(texts, paths):
        tts(text, NARRATOR, 0.95, path)
    run("ffmpeg", "-v", "error", "-y", "-i", paths[0], "-i", paths[1], "-i", paths[2], "-filter_complex",
        "[0]aresample=48000,apad=pad_dur=0.45[a];[1]aresample=48000,apad=pad_dur=0.5[b];[2]aresample=48000[c];[a][b][c]concat=n=3:v=0:a=1",
        os.path.join(work, "doc.mp3"))
    shutil.copyfile(paths[3], os.path.join(work, "vidu3.wav"))
    return reading_times(*(soat.duration(p) for p in paths))


def assemble(work, code, card, lines, styles, rows, zip_name, known=False):
    """Phần chung của video phim và video ảnh: `work` đã có 4 clip và tranh.webp; dựng các kiểu `styles`, gói lại theo `rows`.
    `known`: tiếng trong clip do máy đọc từ chính câu kịch bản (xem hear)."""
    for name in ("ba_kieu.py", "nghe.py", "logo-limio.png", "logo-vidgen.png"):
        shutil.copyfile(os.path.join(HERE, name), os.path.join(work, name))
    choices, answer = quiz_for(card)
    data = {"code": code, "idiom": card["name"], "ipa": card["ipa"], "meaning": card["meaning"], "examples": card["examples"][:3],
            "choices": choices, "answer": answer, **reading(work, card), "shots": shots(work, code, lines, known)}
    save(os.path.join(work, "idiom.json"), data)
    docker(work, "ba_kieu.py", "/w", "--kieu=" + ",".join(style for style, _ in styles))
    out = os.path.join(work, "dang")
    os.makedirs(out, exist_ok=True)
    for (style, _), row in zip(styles, rows):
        video = os.path.join(work, "ra", f"{style}.mp4")
        info = json.loads(run("ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", video))
        if float(info["format"]["duration"]) < 20 or "audio" not in [s["codec_type"] for s in info["streams"]]:
            raise RuntimeError(f"video {style} hỏng")
        shutil.copyfile(video, os.path.join(out, row["video"]))
        run("ffmpeg", "-v", "error", "-y", "-ss", "1", "-i", video, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "3", os.path.join(out, row["poster"]))
    save(os.path.join(out, "index.json"), rows)
    os.makedirs(os.path.join(BASE, "gui"), exist_ok=True)
    package = os.path.join(BASE, "gui", zip_name)
    with zipfile.ZipFile(package + ".part", "w", zipfile.ZIP_STORED) as z:
        for name in sorted(os.listdir(out)):
            z.write(os.path.join(out, name), name)
    os.replace(package + ".part", package)
    return package


def make(code, card, fp, styles):
    """Dựng video loại phim của một thành ngữ. Trả đường dẫn tệp zip để gửi."""
    from lessons import LESSON_FILMS
    from worker import path_of
    work = os.path.join(BASE, "work", f"{code}-{fp}")
    os.makedirs(work, exist_ok=True)
    for i in (1, 2, 3, 4):
        shutil.copyfile(path_of(f"bai{code}-c{i}"), os.path.join(work, f"bai{code}-c{i}.mp4"))
    shutil.copyfile(os.path.join(ART, art_name(code)), os.path.join(work, "tranh.webp"))
    return assemble(work, code, card, LESSON_FILMS[f"bai{code}"]["shots"], styles, entries(card, fp, styles), f"shorts-{code}-{fp}.zip")


def styles_for(code, entry):
    """Thành ngữ đã đăng đủ 4 kiểu thì dựng lại vẫn 4 (không bớt video đang có); còn lại một kiểu."""
    return STYLES if entry.get("four") else (style_of(code),)


def carry(old, fp):
    """Mục mới trong state.json khi dữ liệu của một thành ngữ đổi."""
    four = bool(old.get("four") or (old.get("sent") and "one" not in old))
    return {"fp": fp, "tries": 0, **({"four": True} if four else {"one": True})}


def send(code, entry, kind=KIND, extra=None):
    """Gửi gói của một thành ngữ qua hàng đợi Vidgen (224 và 232 không gọi được nhau). True khi đã gửi xong."""
    from vidgen import call
    package, name = entry["zip"], os.path.basename(entry["zip"])
    digest = hashlib.sha256(open(package, "rb").read()).hexdigest()
    made = call("POST", "/jobs", {"jobs": [{"kind": kind, "label": f"Idioms gửi video dọc · {code}", "group": kind,
                                            "group_label": "English Idioms: gửi video dọc", "media": "video", "gpu_plan": "none", "est_seconds": 60,
                                            "params": {"code": code, "fp": entry["fp"]}, "dedupe_key": f"{kind}:{code}:{entry['fp']}"}]})
    job = (made.get("jobs") or [made.get("job") or made])[0]
    wanted = (job.get("job") or job)["id"]
    for _ in range(20):
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [kind]}).get("job")
        if not job:
            return False
        if job["id"] == wanted:
            break
        call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": "đã có bản mới hơn", "retry": False})   # mỗi lúc chỉ gửi một gói
    else:
        return False
    try:
        if not job.get("file"):
            link = call("POST", f"/jobs/{wanted}/upload", {"file": name, "size": os.path.getsize(package), "worker": WORKER})
            with open(package, "rb") as f:
                request = urllib.request.Request(link["url"], data=f, method="PUT",
                                                 headers={"Content-Length": str(os.path.getsize(package)), "Content-Type": "application/zip"})
                with urllib.request.urlopen(request, timeout=3600) as r:
                    r.read()
            call("POST", f"/jobs/{wanted}/uploaded", {"file": name, "worker": WORKER})
        call("POST", f"/jobs/{wanted}/done", {"worker": WORKER, "result": {"code": code, "fp": entry["fp"], "name": name, "sha256": digest,
                                                                         "size": os.path.getsize(package), "built": entry["built"], **(extra or {})}})
    except OSError:
        call("POST", f"/jobs/{wanted}/release", {"worker": WORKER, "note": "chưa gửi được, thử lại lượt sau"})
        raise
    return True


def once(go=lambda: True):
    path = os.path.join(BASE, "state.json")
    state = read(path, {})
    for code, card, fp in waiting():
        entry = state.get(code) or {}
        if entry.get("fp") != fp:
            entry = carry(entry, fp)
        if not due(entry, time.time()):
            continue
        if not go():
            return
        entry.pop("skip", None)
        try:
            if not (entry.get("zip") and os.path.exists(entry["zip"])):
                print(time.strftime("%H:%M"), "dựng", code, card["name"], flush=True)
                entry.update(zip=make(code, card, fp, styles_for(code, entry)), built=int(time.time()))
                state[code] = entry
                save(path, state)
            if send(code, entry):
                entry["sent"] = True
                entry.pop("error", None)
                print(time.strftime("%H:%M"), "đã gửi", code, card["name"], flush=True)
                os.replace(entry["zip"], os.path.join(BASE, "gui", "da-gui.zip"))     # chỉ giữ gói vừa gửi; video vẫn ở work/
        except Skip as e:
            entry.update(skip=str(e), failed_at=int(time.time()))
            print("bỏ qua", code, e, flush=True)
        except Exception as e:  # noqa: BLE001 — một thành ngữ hỏng không chặn các thành ngữ sau
            entry.update(tries=entry.get("tries", 0) + 1, failed_at=int(time.time()))
            entry["error"] = f"{type(e).__name__}: {e} {getattr(e, 'stderr', '') or ''}"[:600]
            print("lỗi", code, entry["error"], flush=True)
        state[code] = entry
        save(path, state)


def install():
    unit = os.path.join(HOME, ".config", "systemd", "user", "idiom-shorts.service")
    with open(unit, "w", encoding="utf-8") as f:
        f.write(f"""[Unit]
Description=Tu dung video doc cho moi thanh ngu da du canh duoc duyet, gui sang 224

[Service]
Environment=FILM_OUT=%h/idiom-film/out GENAI_LOCAL=1
ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)}
Restart=on-failure
RestartSec=300
StandardOutput=append:{BASE}/auto.log
StandardError=append:{BASE}/auto.log

[Install]
WantedBy=default.target
""")
    os.makedirs(BASE, exist_ok=True)
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-shorts"], check=True)


def main(argv):
    if argv[:1] == ["install"]:
        return install()
    os.environ.setdefault("FILM_OUT", os.path.join(FILM, "out"))
    os.environ.setdefault("GENAI_LOCAL", "1")
    if argv[:1] == ["make"]:
        found = {code: (card, fp) for code, card, fp in waiting()}
        if argv[1] not in found:
            print(argv[1], "chưa đủ dữ liệu")
            return 1
        print(make(argv[1], *found[argv[1]], (style_of(argv[1]),)))
        return 0
    import anh                                                       # short loại ảnh
    allowed = lambda: toi_luot("english-idioms", "shorts")
    while True:
        for turn in (once, anh.run_once):
            try:
                turn(allowed)
            except Exception as e:  # noqa: BLE001
                print("lượt này lỗi:", f"{type(e).__name__}: {e}"[:300], flush=True)
        if argv[:1] == ["once"]:
            return 0
        time.sleep(EVERY)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
