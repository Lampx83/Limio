"""Soạn kịch bản phim và trang phục cho Book 2–35 bằng Qwen (chạy trên 232, không chạy trên Mac).

  python3 book_gen.py 2            # Book 2 → books/b02.json (giữ phần đã làm, chỉ làm tiếp phim thiếu)
  python3 book_gen.py 2 --only 606 # chỉ Lesson 6
  python3 book_gen.py check        # kiểm mọi books/bNN.json theo luật (không gọi Qwen)

Luật (thầy 07/12/2026, docs/hoc-lieu/english-idioms/quy-dinh-nhan-vat-phim.md): cảnh 1 và 2 cùng một cặp nhân vật; cảnh 3 ở lại chỗ cảnh 2
(khung dựng từ khung `F`), cảnh 4 có thể thêm người; mỗi câu tối đa 8 từ; trong hình không có chữ; mỗi Book một bộ trang phục, không đổi
trong Book, ông Arthur luôn đội mũ lưỡi trai. Cảnh 1 là hình nghĩa đen, cảnh 2 giải thích nghĩa bằng lời thường, cảnh 3–4 dùng thành ngữ.
Hình ảnh đặt ở Mỹ (thầy 06/12/2026): nhà gỗ, diner, sân sau, chợ nông sản…
"""
import json
import os
import random
import re
import sys
import time
import urllib.request

import books
from series_cast import BY_KEY, SERIES

HERE = os.path.dirname(os.path.abspath(__file__))
SYLLABUS = os.path.join(HERE, "..", "syllabus", "syllabus.json")
OUT = os.path.join(HERE, "books")
MODEL = "qwen3.5-35b-a3b-int4"
# Tên trùng với từ thường (đồ vật, tháng, loài cá…): không tự đổi thành ký hiệu nhân vật
WORD_NAMES = {"biscuit", "marmalade", "pepper", "clover", "penny", "pike", "grace", "june"}
PETS = {"biscuit": "dog", "marmalade": "cat", "pepper": "parrot", "clover": "pony"}
POOL = {c["id"]: c for c in SERIES}
CAST_SIZE = 12
FRAMES = ("den", "F", "T", "P")
WORDS = {1: "one", 2: "two", 3: "three", 4: "four"}

# Trong một Book mỗi nhân vật một màu riêng, như Book 1 (thầy 10/12/2026: «từ book 2 trở đi màu rất giống nhau»). Trước đó cả dàn của một Book
# cùng mặc một cặp màu nên nhìn như đồng phục.
COLOURS = ["red", "royal blue", "yellow", "green", "purple", "orange", "pink", "turquoise", "navy", "burgundy",
           "olive", "lavender", "brown", "sky blue", "coral", "mustard", "gray", "white"]
NEUTRALS = ["cream", "blue denim", "khaki", "charcoal", "tan"]

PEOPLE_BAN = ("crowd people person man men woman women boy boys girl girls child children kid kids friend friends customer customers family teacher "
              "neighbor neighbors stranger strangers audience team students student passerby guest guests waiter waitress clerk officer doctor nurse "
              "driver baby babies lady gentleman everyone someone somebody anybody").split()
TEXT_BAN = ("sign signs text word words written writing letter letters poster posters banner banners label labels caption headline newspaper "
            "menu title note notes message screen digits number numbers clock calendar chalkboard blackboard whiteboard").split()
ANIMAL_WORDS = set(("dog dogs puppy puppies cat cats kitten kittens bird birds parrot parrots horse horses pony ponies cow cows sheep pig pigs chicken chickens hen hens duck ducks "
                    "fish rabbit rabbits mouse mice bear bears lion lions elephant elephants monkey monkeys goat goats turkey fox wolf snake frog turtle donkey squirrel owl "
                    "butterfly bee bees wolves beetle ant ants spider cricket crow crows deer rooster peacock zebra giraffe hippo crocodile dolphin whale seal penguin").split())
PLACE_START = ("in ", "at ", "on ", "inside ", "outside ", "by ", "near ", "under ", "beside ")


def words(text):
    return re.findall(r"[a-z']+", text.lower())


TEXT_STEMS = re.compile(r"\b(label|sign\b|signs\b|signage|text|words?\b|writ|letter|poster|banner|caption|headline|newspaper|menu|title|number|digit|clock|screen|calendar|chalk|blackboard|whiteboard|logo|printed|inscri|engrav|stamp|receipt|ticket|price tag|tag reading|reads)")


def banned(text, extra=()):
    """Từ cấm xuất hiện trong lời tả hình: nhân vật ngoài dàn, chữ trong hình (cả dạng «labeled», dấu nháy quanh chữ)."""
    ws = set(words(text))
    hit = sorted(ws & (set(PEOPLE_BAN) | set(extra)))
    hit += sorted({m.group(0) for m in TEXT_STEMS.finditer(text.lower())})
    if re.search(r"[\"“”]|(?<![a-z])'[A-Za-z]", text):
        hit.append("quoted text")
    return hit


def lessons_of(book):
    d = json.load(open(SYLLABUS, encoding="utf-8"))
    by_n = {l["n"]: l for l in d["lessons"]}
    return [by_n[n] for n in range(5 * book - 4, 5 * book + 1)]


def film_code(n, i):
    return f"bai{600 + n}{'abcdef'[i]}"


def count_phrase(people, animals, pet_nouns=()):
    p = f"exactly {WORDS[people]} {'person' if people == 1 else 'people'}"
    if animals:
        noun = pet_nouns[0] if len(pet_nouns) == animals and len(set(pet_nouns)) == 1 else "animal"
        p += f" and {WORDS.get(animals, str(animals))} {noun}{'' if animals == 1 else 's'}"
    return p


STOP = set("a an the to of in on at for with and or be is are my your his her one's someone's someone something".split())


def repair(f, cast, idiom):
    """Sửa những lỗi Qwen hay mắc mà sửa được bằng máy (thay vì bắt Qwen làm lại): chữ lõi, người nói là con vật, thiếu A/B trong lời tả."""
    if not isinstance(f, dict):
        return f
    hl = str(f.get("hl", "")).strip()
    core = str(f.get("core", "")).lower().strip()
    ws = [w for w in words(hl) if w not in STOP and len(w) >= 3]
    if ws and (core not in hl.lower() or core.split()[:1] and core.split()[0] in STOP or len(core.split()) > 2):
        f["core"] = max(ws, key=len)
    pair, extra = f.get("pair"), f.get("extra")
    if isinstance(pair, list) and len(pair) == 2 and isinstance(f.get("shots"), list):
        human = {"A": pair[0] not in PETS, "B": pair[1] not in PETS, "C": bool(extra) and extra not in PETS}
        first = next((k for k in "AB" if human[k]), None)
        for i, s in enumerate(f["shots"]):
            if not isinstance(s, dict):
                continue
            for key in ("place", "action", "before", "after"):        # Qwen hay gọi thẳng tên thay vì {A} {B} {C}
                for k, who in zip("ABC", [pair[0], pair[1], extra]):
                    if who and who not in WORD_NAMES and isinstance(s.get(key), str):
                        s[key] = re.sub(rf"\b{re.escape(who)}\b", "{" + k + "}", s[key], flags=re.I)
            if first and not human.get(s.get("speaker"), False):
                s["speaker"] = first
            if i < 3:
                for k in "AB":
                    if "{" + k + "}" not in str(s.get("action", "")):
                        s["action"] = str(s.get("action", "")).rstrip(". ") + f", while {{{k}}} stands nearby"
    return f


def max_words(idiom):
    """Số từ tối đa của một câu thoại: 8, riêng thành ngữ dài thì chừa thêm 3 từ quanh nó."""
    return max(8, len(idiom.split()) + 3)


def validate_film(f, cast, idiom):
    """Danh sách lỗi của một phim Qwen soạn (rỗng là đạt). `cast`: danh sách id của Book."""
    bad = []
    pair = f.get("pair")
    if not (isinstance(pair, list) and len(pair) == 2 and pair[0] != pair[1] and all(p in cast for p in pair)):
        return ["pair phải là hai id khác nhau trong dàn Book: " + ", ".join(cast)]
    extra = f.get("extra")
    if extra and (extra not in cast or extra in pair):
        bad.append("extra phải là một id khác trong dàn, hoặc null")
    shots = f.get("shots")
    if not (isinstance(shots, list) and len(shots) == 4):
        return bad + ["cần đúng 4 cảnh trong shots"]
    hl, core = str(f.get("hl", "")).lower().strip(), str(f.get("core", "")).lower().strip()
    if not hl or not core or core not in hl or len(core) < 3:
        bad.append("hl là dạng thành ngữ đúng như được nói ở cảnh 1; core là chữ lõi nằm trong hl (≥3 ký tự)")
    if core.split()[:1] and (core.split()[0] in ("a", "an", "the", "someone's", "one's", "your", "my", "his", "her") or len(core.split()) > 2):
        bad.append("core must be one distinctive word (or two words) without any article or pronoun, e.g. «fortune» not «a fortune»")
    if len(hl.split()) > len(idiom.split()) + 2:
        bad.append("hl must be only the idiom itself (inflected if needed), not the whole sentence")
    stems = [w for w in words(idiom) if len(w) > 3]
    if stems and not any(w[:4] in hl for w in stems):
        bad.append("hl không giống thành ngữ gốc")
    for i, s in enumerate(shots):
        tag = f"cảnh {i + 1}"
        line = str(s.get("line", "")).strip()
        if not 2 <= len(line.split()) <= max_words(idiom):
            bad.append(f"{tag}: câu thoại phải 2–{max_words(idiom)} từ (đang {len(line.split())})")
        if re.search(r"\b(one's|someone's|somebody's)\b", line.lower()):
            bad.append(f"{tag}: câu thoại phải nói như người thật: thay one's / someone's bằng my, your, his, her")
        if i == 0 and hl and hl not in line.lower():
            bad.append("cảnh 1: câu thoại phải chứa nguyên hl")
        if i == 1 and core and core in line.lower():
            bad.append("cảnh 2: giải thích nghĩa bằng lời thường, không dùng chữ lõi " + core)
        if i >= 2 and core and core not in line.lower():
            bad.append(f"{tag}: câu thoại phải dùng thành ngữ (chứa «{core}»)")
        allowed = {"A", "B"} | ({"C"} if i == 3 and extra else set())
        if s.get("speaker") not in allowed or (s.get("speaker") in ("A", "B") and pair[0 if s["speaker"] == "A" else 1] in PETS) or (s.get("speaker") == "C" and extra in PETS):
            bad.append(f"{tag}: speaker phải là một người (không phải con vật) trong cảnh, A hoặc B{' hoặc C' if i == 3 and extra else ''}")
        for key in ("action", "before", "after") + (() if i == 2 else ("place",)):
            v = str(s.get(key, "")).strip()
            if not v:
                bad.append(f"{tag}: thiếu {key}")
                continue
            v2 = re.sub(r"\{[ABC]\}", "Zed", v)
            hit = banned(v2)
            if hit:
                bad.append(f"{tag} {key}: từ cấm {hit} (chỉ dùng {{A}} {{B}} {{C}} cho người; không có chữ trong hình)")
            for ph in re.findall(r"\{([A-Z])\}", v):
                if ph not in allowed:
                    bad.append(f"{tag} {key}: {{{ph}}} không có trong cảnh")
        if i != 2 and not str(s.get("place", "")).lower().startswith(PLACE_START):
            bad.append(f"{tag}: place phải bắt đầu bằng in/at/on…")
        if (i != 3 or not extra) and "{C}" in json.dumps(s):
            bad.append(f"{tag}: chỉ cảnh 4 được có {{C}}")
        a = s.get("animals", 0)
        if not isinstance(a, int) or not 0 <= a <= 3:
            bad.append(f"{tag}: animals (tổng số con vật trong khung) là số 0–3")
        else:
            members = [p for p in pair] + ([extra] if i == 3 and extra else [])
            n_pets = sum(1 for m in members if m in PETS)
            named = set(words(str(s.get("action", "")) + " " + str(s.get("place", "")))) & ANIMAL_WORDS
            s["animals"] = max(n_pets, a) if named else n_pets          # số thú chỉ tính thêm khi lời tả gọi tên con vật đó
    acts = [str(s.get("action", "")) for s in shots[:2]]
    for k, a in enumerate(acts):
        if "{A}" not in a or "{B}" not in a:
            bad.append(f"cảnh {k + 1}: action phải nhắc cả {{A}} và {{B}}")
    if str(shots[2].get("action", "")).count("{A}") < 1 or "{B}" not in str(shots[2].get("action", "")):
        bad.append("cảnh 3: action phải nhắc cả {A} và {B}")
    return bad


def render_film(f, cast, book, outfits, idiom, meaning):
    """Phim dạng books/bNN.json (dùng trực tiếp cho worker): who có hậu tố _b<N>, img đủ mô tả, heads (người, con vật) mỗi khung."""
    pair, extra = f["pair"], f.get("extra")
    ids = {"A": pair[0], "B": pair[1], "C": extra}
    tag = {k: outfits[v]["tag"] for k, v in ids.items() if v}
    var = lambda i: f"{i}_b{book}"
    sub = lambda text: re.sub(r"\{([ABC])\}", lambda m: tag[m.group(1)], text)
    shots_out, heads = [], []
    for i, s in enumerate(f["shots"]):
        members = [pair[0], pair[1]] + ([extra] if i == 3 and extra else [])
        people = sum(1 for m in members if m not in PETS)
        pets = [PETS[m] for m in members if m in PETS]
        animals = max(len(pets), int(s.get("animals", 0)))          # `animals` = TỔNG số con vật thấy trong khung, gồm cả thú của dàn
        count = count_phrase(people, animals, tuple(pets) if animals == len(pets) else ())
        if i == 2:
            img = f"{sub(f['shots'][1]['place'])}, the same scene as the reference picture with the same {'two people' if people == 2 else 'person' if people == 1 else 'people'} and nobody else: {sub(s['action'])}; {count}"
            who, ref = [], "F"
        else:
            img = f"{sub(s['place'])}, {sub(s['action'])}; {count}"
            who, ref = [var(m) for m in members], None
        speaker = ids[s["speaker"]]
        voice = BY_KEY["nv_" + speaker]["voice"]
        shots_out.append(dict(who=who, ref=ref, img=img, before=sub(s["before"]), voice=voice, en=s["line"].strip(), after=sub(s["after"])))
        heads.append([people, animals])
    return dict(idiom=idiom, hl=f["hl"].strip(), en=meaning, sense_en=str(f.get("sense_en", ""))[:60], ask_en=str(f.get("ask_en", ""))[:80], shots=shots_out, heads=heads)


# ———————————————————————— Qwen ————————————————————————

def _cfg():
    base = os.environ.get("QWEN_BASE")
    if not base:
        import subprocess
        ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}"], capture_output=True, text=True).stdout.strip()
        base = f"http://{ip}:8000/v1"
    key = next(l.strip().split("=", 1)[1] for l in open(os.path.expanduser("~/.config/qwen232/key.env")) if l.startswith("QWEN_KEY="))
    return base, key


def chat(prompt, temperature=0.7, max_tokens=3500, system=None):
    base, key = _cfg()
    msgs = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
    body = json.dumps({"model": MODEL, "messages": msgs, "temperature": temperature, "max_tokens": max_tokens,
                       "chat_template_kwargs": {"enable_thinking": False}}).encode()
    last = None
    for i in range(4):
        try:
            req = urllib.request.Request(base + "/chat/completions", data=body, headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                return json.loads(r.read())["choices"][0]["message"]["content"]
        except Exception as e:
            last = e
            time.sleep(8 * (i + 1))
    raise RuntimeError(f"Qwen lỗi: {last}")


def parse_json(text):
    t = re.sub(r"```(?:json)?", "", text).strip()
    m = re.search(r"[\[{]", t)
    if not m:
        raise ValueError("không có JSON")
    obj, _ = json.JSONDecoder().raw_decode(t[m.start():])
    return obj


# Lỗi của validate_film viết cho người đọc; Qwen sửa trúng hơn khi được bảo cụ thể phải đổi gì.
HINTS = [
    (r"cảnh 2: giải thích nghĩa.*chữ lõi (.+)", 'The line of scene 2 must NOT contain the letters "{0}" anywhere, not even inside a longer word. Say what the idiom means with completely different words.'),
    (r"cảnh (\d) (\w+): từ cấm \[(.+?)\].*", 'Scene {0}, field "{1}": remove {2}. Nothing in the picture may carry writing or numbers, and people are only {{A}}, {{B}}, {{C}}. Use a different plain object, or leave it out.'),
    (r"(?:cảnh )(\d): câu thoại phải 2–8 từ \(đang (\d+)\)", "The line of scene {0} has {1} words. Rewrite it with 2 to 8 words: count them, and drop names, greetings and filler words."),
    (r"cảnh 1: câu thoại phải chứa nguyên hl", "The line of scene 1 must contain the text of hl letter for letter. Change the line, or change hl to the exact words that are said."),
    (r"cảnh (\d): câu thoại phải dùng thành ngữ \(chứa «(.+)»\)", 'The line of scene {0} must use the idiom and contain "{1}", still in at most 8 words.'),
    (r"cảnh (\d): thiếu place", 'Scene {0} is missing "place": add it, starting with in, at or on.'),
    (r"cảnh (\d): place phải bắt đầu.*", 'The "place" of scene {0} must start with in, at, on, inside, outside, by, near, under or beside.'),
    (r"cảnh (\d)(?: \w+)?: (?:\{C\} không có trong cảnh|chỉ cảnh 4 được có \{C\})", 'Scene {0} mentions {{C}}, but {{C}} only exists in scene 4 when "extra" is a third cast id. Remove {{C}}, or set extra to a third character.'),
]


def hint(problem):
    for pattern, text in HINTS:
        m = re.fullmatch(pattern, problem)
        if m:
            return text.format(*m.groups())
    return problem


def ask(prompt, check, tries=5, **kw):
    """Hỏi Qwen đến khi `check(obj)` không còn lỗi. Trả (obj, lỗi còn lại).

    Sai thì đưa lại ĐÚNG bản vừa viết kèm danh sách lỗi, bảo chỉ sửa chỗ sai (không đưa lại bản cũ thì Qwen viết mới và sai chỗ khác).
    Cứ lượt thứ tư thì bỏ bản cũ, viết lại từ đầu, kẻo kẹt mãi ở một ý không sửa được."""
    problems, obj, draft = [], None, None
    for t in range(tries):
        p = prompt
        if problems:
            notes = "\n- ".join(hint(x) for x in problems)
            if draft is not None and t % 3:
                p += ("\n\nYour previous answer was:\n" + json.dumps(draft, ensure_ascii=False)
                      + "\n\nIt has these problems. Change only what is needed to fix them, keep everything else, and answer with the full JSON:\n- " + notes)
            else:
                p += "\n\nAn earlier attempt had these problems, avoid all of them and answer with the full JSON:\n- " + notes
        try:
            obj = parse_json(chat(p, temperature=0.7 if t < 3 else 0.9, **kw))
        except (ValueError, json.JSONDecodeError) as e:
            problems, draft = ["the answer was not valid JSON: " + str(e)[:80]], None
            continue
        problems = check(obj)
        if not problems:
            return obj, []
        draft = obj
    return obj, problems


def pick_cast(book, lessons, names):
    """12 nhân vật của Book (có Rosie), chọn theo chủ đề các bài."""
    pool = "\n".join(f"- {c['id']}: {c['name']}, age {c['age'] or 'animal'}, {c['role']}" for c in SERIES)
    themes = "; ".join(f"{l['title']} ({', '.join(i['i'] for i in l['idioms'][:3])}…)" for l in lessons)
    prompt = (f"We are making an animated family series that teaches English idioms. Book {book} is called «{names.get(str(book), '')}». Its five lessons: {themes}.\n"
              f"From this cast pool choose exactly {CAST_SIZE} characters for this Book, so that their jobs and places fit the lessons' themes. Always include rosie. "
              f"Include at least 2 children or teens, at least 1 older person, and at least 1 animal.\nPool:\n{pool}\n"
              'Answer with JSON only: {"cast": ["rosie", ...]}')

    def check(o):
        c = o.get("cast") if isinstance(o, dict) else None
        if not isinstance(c, list) or len(set(c)) != CAST_SIZE or not all(x in POOL for x in c) or "rosie" not in c:
            return [f"cast must be {CAST_SIZE} different ids from the pool, including rosie"]
        return []
    obj, bad = ask(prompt, check, tries=4, max_tokens=800)
    if bad:  # dàn mặc định: Rosie + người nhà + vài nhân vật thường gặp
        return ["rosie", "arthur", "claire", "ben", "oscar", "june", "ivy", "leo", "maya", "biscuit", "marmalade", "joe"]
    return obj["cast"]


def colours_for(book, cast):
    """{nhân vật: (màu chính, màu phụ)}: trong một Book không ai trùng màu chính; mỗi Book chia một kiểu, chạy lại ra y như cũ."""
    main = random.Random(book).sample(COLOURS, len(cast))
    return {i: (main[k], NEUTRALS[(k + book) % len(NEUTRALS)]) for k, i in enumerate(cast)}


def make_outfits(book, cast):
    colour = colours_for(book, cast)
    base = "\n".join(f"- {i}: {POOL[i]['look']} | MAIN COLOUR: {colour[i][0]} | second colour: {colour[i][1]}" for i in cast)
    prompt = (f"For Book {book} of an animated family series every character wears a NEW outfit (clothes and accessories only). "
              "Each character has their OWN main colour, written after their description, so that nobody looks like anybody else: the biggest garment is exactly that main colour, "
              "smaller pieces may use the second colour or a simple pattern such as stripes, dots, checks or flowers. Do not use another character's main colour.\n"
              "The outfit must be clearly different from the one described below. Describe clothes only, never the face, head or hair of a person; for an animal change only the collar or add a bandana in its main colour.\n"
              "The grandfather «arthur» must always keep a flat tweed cap (in his main colour). Make clothes ordinary American everyday clothes, no text or logos on clothes, no costumes.\n"
              f"Characters and their current look:\n{base}\n"
              'Answer with JSON only: {"<id>": {"outfit": "the full new clothes and accessories, one sentence", "tag": "a short phrase to point at this character in a scene, '
              'starting with the, naming who they are (age, hair, key feature) and the main new garment with its main colour, under 16 words"}, ...} for every character.')

    def check(o):
        if not isinstance(o, dict):
            return ["not an object"]
        bad = []
        for i in cast:
            e = o.get(i)
            if not (isinstance(e, dict) and isinstance(e.get("outfit"), str) and isinstance(e.get("tag"), str)):
                bad.append(f"missing outfit and tag for {i}")
                continue
            if not e["tag"].lower().startswith(("the ", "a ", "an ")) or len(e["tag"].split()) > 18:
                bad.append(f"tag of {i} must start with 'the' and be under 18 words")
            if len(e["outfit"].split()) > 45:
                bad.append(f"outfit of {i} is too long")
            if re.search(r"\b(beard\w*|mou?stache\w*|glasses|spectacles|hair|haired)\b", e["outfit"].lower()):
                bad.append(f"outfit of {i} must describe clothes only: no beard, mustache, glasses or hair")
            if i == "arthur" and "cap" not in e["outfit"].lower():
                bad.append("arthur must wear a flat tweed cap")
            if colour[i][0] not in e["outfit"].lower() or colour[i][0] not in e["tag"].lower():
                bad.append(f"outfit and tag of {i} must both name the main colour {colour[i][0]}")
        return bad
    obj, bad = ask(prompt, check, tries=5, max_tokens=4000)
    if bad:
        raise RuntimeError("trang phục không đạt: " + "; ".join(bad))
    return {i: dict(outfit=obj[i]["outfit"].strip(), tag=obj[i]["tag"].strip()) for i in cast}


def film_prompt(book, cast, outfits, idiom, meaning, level, lesson_title):
    cast_lines = "\n".join(f"- {i}: {outfits[i]['tag']}" + (" (an animal: cannot speak)" if i in PETS else "") for i in cast)
    return f"""You write one 4-scene animated mini-film (8 seconds per scene) that teaches the English idiom «{idiom}» (meaning: {meaning}; level {level}) in the lesson «{lesson_title}».
Style: warm, funny, clear family animation set in everyday America (farmhouse, backyard, diner, grocery, school, soccer field, city street). Characters of Book {book}:
{cast_lines}

Choose a PAIR of two different characters from the cast (field pair, ids). Scenes 1 and 2 use that same pair. Scene 3 stays in the same place as scene 2 with the same two people. Scene 4 is a new place and may add ONE extra cast character (field extra, an id or null).
- Scene 1: a funny LITERAL picture of the words of the idiom (a silly physical gag a child can see). A character says one short sentence that contains the idiom exactly (hl).
- Scene 2: an ordinary real-life situation where the idiom's meaning applies; a character explains the meaning in plain everyday words, WITHOUT using the idiom's key word (core).
- Scenes 3 and 4: two different real-life situations where a character uses the idiom naturally (the line must contain core).
Rules: each spoken line has 2–{max_words(idiom)} words, simple. Describe only what the camera sees. NEVER write any visible text, signs, posters, letters, numbers, clocks or screens. Do not mention any person except through {{A}}, {{B}} and {{C}} (A = first of pair, B = second, C = extra in scene 4); never write man, woman, girl, boy, child, people, friend, customer, teacher, etc. Animals that are not in the cast may be named in action. For each scene give animals = the TOTAL number of animals visible in the picture, including any cast animal (0–3).
If extra is null, never write {{C}} anywhere. In scenes 1–3 only {{A}} and {{B}} exist. Never put any word in quotation marks and never describe anything that carries letters or a label (no label, sign, tag, cup with a name, price, newspaper). hl is only the idiom itself, not a full sentence. Hands: keep the actions simple (holding, pointing, waving); avoid fine hand work. The old grandfather always wears his cap.
For each scene give: place (starts with in/at/on, e.g. «in the sunny farmhouse kitchen»; omit for scene 3), action (what is visible, uses {{A}} and {{B}}, one sentence, the frame is a still picture), before (what happens in the first 3 silent seconds), speaker (A, B or C: a person, not an animal), line, after (reaction in the last 2 seconds), animals.
Also give hl (the idiom exactly as spoken in scene 1, inflected if needed), core (one distinctive word or short phrase from hl, lowercase, that scenes 3 and 4 also say), sense_en (the meaning in at most 5 words) and ask_en (the question that scene 1 asks about the literal picture, at most 8 words).
Answer with JSON only:
{{"pair": ["id","id"], "extra": null, "hl": "", "core": "", "sense_en": "", "ask_en": "", "shots": [{{"place": "", "action": "", "before": "", "speaker": "A", "line": "", "after": "", "animals": 0}}, ... 4 items]}}"""


def make_film(book, cast, outfits, idiom, meaning, level, title):
    obj, bad = ask(film_prompt(book, cast, outfits, idiom, meaning, level, title),
                   lambda o: validate_film(repair(o, cast, idiom), cast, idiom) if isinstance(o, dict) else ["not an object"], tries=9)
    return obj, bad


def build_book(book, only=None):
    names = json.load(open(os.path.join(HERE, "..", "syllabus", "module_names.json")))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"b{book:02d}.json")
    data = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    lessons = lessons_of(book)
    data.setdefault("book", book)
    data.setdefault("name", names.get(str(book), ""))
    save = lambda: (json.dump(data, open(path + ".tmp", "w", encoding="utf-8"), ensure_ascii=False, indent=1), os.replace(path + ".tmp", path))
    if not data.get("cast"):
        data["cast"] = pick_cast(book, lessons, names)
        save()
    if not data.get("outfits"):
        data["outfits"] = make_outfits(book, data["cast"])
        save()
    data.setdefault("films", {})
    data.setdefault("failed", {})
    for l in lessons:
        for i, idiom in enumerate(l["idioms"]):
            code = film_code(l["n"], i)
            if only and not code.startswith(f"bai{only}"):
                continue
            if code in data["films"]:
                continue
            f, bad = make_film(book, data["cast"], data["outfits"], idiom["i"], idiom["m"], idiom.get("level", 1), l["title"])
            if bad:
                data["failed"][code] = bad
                print("không đạt", code, idiom["i"], bad[:2], flush=True)
            else:
                data["films"][code] = render_film(f, data["cast"], book, data["outfits"], idiom["i"], idiom["m"])
                data["failed"].pop(code, None)
                print("xong", code, idiom["i"], flush=True)
            save()
    return data


def check_all():
    problems = 0
    for book, data in books.load().items():
        cast = data["cast"]
        for code, f in data["films"].items():
            if len(f["shots"]) != 4 or len(f["heads"]) != 4:
                print(book, code, "cần 4 cảnh và 4 heads")
                problems += 1
    print("kiểm xong", len(books.load()), "Book,", problems, "lỗi")
    return problems


if __name__ == "__main__":
    if sys.argv[1:2] == ["check"]:
        sys.exit(1 if check_all() else 0)
    n = int(sys.argv[1])
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    d = build_book(n, only)
    print("Book", n, ":", len(d["films"]), "phim,", len(d.get("failed", {})), "không đạt")
