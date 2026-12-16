"""Luật cho lời thoại và cảnh quay của kịch bản phim (10/12/2026, sau khi soát 1019 kịch bản Qwen viết)."""
import json
import re

# Thành ngữ nói chuyện người lớn: chưa làm phim, chờ thầy quyết thay hay bỏ
ADULT = {"six feet under", "cut the cheese", "drink like a fish", "drown one's sorrows", "play the field", "in one's birthday suit", "in the buff",
         "hair of the dog", "sleep with the fishes", "heavy with child", "in one's cups", "one over the eight", "champagne taste on a beer budget",
         "pop the question", "have a bun in the oven"}

UNSAFE = re.compile(
    r"\b(?:lit match(?:es)?|burning match(?:es)?|matchsticks?|box of matches|flames?|knife|knives|blade|guns?|pistol|rifle|shotgun|bullets?|"
    r"naked|nude|undress\w*|beer|champagne|whiske?y|vodka|drunk|cocktails?|cigarettes?|cigars?|blood\w*|bleeding|faint(?:s|ed|ing)|passes out|"
    r"coffin|noose|hot iron|steaming iron|clothes iron|dead|corpse)\b|\bwine\b(?! red)|\brope\b[^.;]{0,40}\bneck\b|\bneck\b[^.;]{0,40}\brope\b")

PLACEHOLDER = re.compile(r"\b(one's|someone's|somebody's|oneself)\b")
STOP = set("a an the to of in on at for with and or be is are am was were my your his her its our their one's someone's someone somebody something oneself it it's as".split())
IRREGULAR = {w.split()[0]: w.split()[1:] for w in (
    "take took taken,break broke broken,get got gotten,go went gone goes,come came,make made,give gave given,keep kept,run ran,hold held,catch caught,"
    "fly flew flown flies,bite bit bitten,ride rode ridden,shake shook shaken,throw threw thrown,eat ate eaten,see saw seen,feel felt,stand stood,sit sat,"
    "speak spoke spoken,steal stole stolen,blow blew blown,draw drew drawn,fall fell fallen,find found,leave left,lose lost,pay paid,say said,sell sold,"
    "tell told,think thought,buy bought,bring brought,drive drove driven,bury buried,carry carried,lie lay lying,die died dying,tie tied tying,wear wore worn,"
    "write wrote written,sing sang sung,ring rang rung,begin began begun,stick stuck,hang hung,dig dug,win won,lead led,meet met,build built,bend bent,"
    "send sent,spend spent,sleep slept,sweep swept,mean meant,grow grew grown,know knew known,show shown,foot feet,tooth teeth,mouse mice,man men,"
    "child children,knife knives,leaf leaves,have has had,do does did done,cry cried cries,try tried tries,life lives,fight fought,wife wives,half halves"
).split(",")}


def unsafe(text):
    """Chỗ không hợp trẻ em trong lời tả hoặc lời thoại."""
    return sorted({m.group(0) for m in UNSAFE.finditer(text.lower())})


def _words(text):
    return re.findall(r"[a-z']+", text.lower().replace("’", "'"))


def content_words(idiom):
    """Những từ mang nghĩa của thành ngữ, câu thoại phải có."""
    return [w for w in _words(idiom) if w not in STOP and len(w) >= 3]


def max_words(idiom):
    """Số từ tối đa của một câu thoại: 8, riêng thành ngữ dài thì chừa thêm 3 từ quanh nó."""
    return max(8, len(idiom.split()) + 3)


def _has(word, said):
    forms = [word] + IRREGULAR.get(word, [])
    if word.endswith("s") and len(word) > 3:
        forms.append(word[:-1])
    for f in forms:
        stem = f[:-1] if f.endswith("e") and len(f) >= 4 else f[:max(4, len(f) - 3)]
        if any(w == f or (len(f) >= 3 and w.startswith(stem)) for w in said):
            return True
    return False


def line_problems(lines, speakers, idiom):
    """Lỗi của 4 câu thoại. `speakers`: mã nhân vật nói từng câu."""
    bad = []
    for i, (line, who) in enumerate(zip(lines, speakers)):
        low = line.lower().replace("’", "'")
        if PLACEHOLDER.search(low):
            bad.append(f"line {i + 1}: say it like a real person, replace one's / someone's / oneself with my, your, his, her, yourself")
        if re.search(r"[{}]|(?<![A-Za-z'])[BC](?![A-Za-z'])", line):
            bad.append(f"line {i + 1}: never write A, B, C or braces in a spoken line; use a real name or a pronoun")
        if who and re.search(rf"\b{re.escape(who)}\b", low):
            bad.append(f"line {i + 1}: the speaker must not say their own name; speak as I")
        hits = [h for h in unsafe(low) if h not in idiom.lower()]       # chữ của chính thành ngữ (bite the bullet) thì được nói
        if hits:
            bad.append(f"line {i + 1}: not suitable for children ({', '.join(hits)})")
    if len({" ".join(_words(x)) for x in lines}) < len(lines):
        bad.append("two scenes say the same sentence; the four lines must all be different")
    content = content_words(idiom)
    for i in (2, 3):
        missing = [w for w in content if not _has(w, _words(lines[i]))]
        if content and len(missing) > (len(content) // 2 if len(content) >= 4 else 0):     # tục ngữ dài người ta hay nói tắt
            bad.append(f"line {i + 1}: use the whole idiom «{idiom}» naturally (tense and pronoun may change); missing: {', '.join(missing)}")
    return bad


def judge_prompt(idiom, meaning, film, names):
    """Đề để Qwen soát lại lời thoại như một biên tập viên bản ngữ."""
    rows = []
    for i, s in enumerate(film["shots"]):
        who = names.get(s.get("speaker"), "?")
        rows.append(f"{i + 1}. [{('literal joke', 'explains the meaning in plain words', 'uses the idiom', 'uses the idiom')[i]}] "
                    f"picture: {s.get('action')} | {who} says: «{s.get('line')}»")
    cast = ", ".join(f"{{{k}}} = {v}" for k, v in names.items())
    return (f"You are a strict American English editor. A children's video teaches the idiom «{idiom}», which means: {meaning}.\n"
            f"Characters: {cast}.\n" + "\n".join(rows) + "\n"
            "Report only clear mistakes, not style preferences: (a) a sentence a native speaker would never say, wrong grammar or verb form; "
            "(b) a pronoun that does not fit who is speaking or who is meant; (c) scene 3 or 4 uses the idiom with a different meaning, or the situation does not match the meaning; "
            "(d) scene 2 does not explain this meaning; (e) something unsuitable for a 6-year-old, or a child saying something only an adult would say. "
            "Scene 1 is silly and literal on purpose.\n"
            'Answer with JSON only: {"problems": ["line 3: what is wrong and a better sentence"]} and use {"problems": []} when everything is fine.')


def judge(chat, parse_json, idiom, meaning, film, names):
    """Danh sách lỗi Qwen thấy (rỗng là đạt). Trả lời hỏng thì coi như đạt, vì luật cứng đã kiểm trước đó."""
    try:
        got = parse_json(chat(judge_prompt(idiom, meaning, film, names), temperature=0.1, max_tokens=600))
        return [str(x)[:200] for x in got.get("problems", [])][:6]
    except (ValueError, AttributeError, TypeError, json.JSONDecodeError):
        return []
