"""Phần thuần (không gọi mạng) của máy làm bài hát Lesson Book 2–35: viết đề cho Qwen, soát lời Qwen viết, soát lời máy hát.

Lời mẫu là lời Book 1 (song/lessons/book1-l*.txt): ba khổ bốn dòng, sau mỗi khổ một điệp khúc hai dòng giống hệt nhau, mỗi thành ngữ
nằm nguyên cụm trong một dòng. Máy hát (ACE-Step qua Vidgen) hay bỏ dòng, nên lời càng ngắn và đều thì càng dễ hát đủ.
"""
import difflib
import re

SLOT = {"someone", "something", "somebody", "one's", "someone's", "somebody's", "oneself", "one"}
CHIPS = {"Verse 1": [255, 138, 101], "Verse 2": [102, 187, 106], "Verse 3": [171, 117, 230], "Chorus": [38, 198, 218]}
LETTERS = "abcdef"


def norm(text):
    """Chữ thường, bỏ dấu câu, giữ nháy đơn: để so cụm hát với lời."""
    return " ".join(re.sub(r"[^a-z0-9' ]", " ", text.lower().replace("’", "'")).split())


def film_code(n, k):
    """Mã phim của thành ngữ thứ k (0–5) trong Lesson n toàn khoá: Lesson 6 → bai606a, Lesson 108 → bai708a."""
    return f"bai{600 + n}{LETTERS[k]}"


def book_of(n):
    """(số Book, số Lesson trong Book) của Lesson n toàn khoá."""
    return (n - 1) // 5 + 1, (n - 1) % 5 + 1


def song_id(n):
    book, j = book_of(n)
    return f"book{book}-l{j}"


def first_names(films):
    """Tên nhân vật có mặt trong các cảnh của Lesson: «maya_b2» → Maya. Rosie luôn đứng đầu."""
    names = ["Rosie"]
    for film in films:
        for shot in (film or {}).get("shots", []):
            for who in shot.get("who", []):
                name = who.split("_")[0].capitalize()
                if name not in names:
                    names.append(name)
    return names[:8]


def prompt(lesson, names, hints, trouble=()):
    """Đề viết lời. hints: {thành ngữ: câu thoại trong phim} để lời nhắc lại chuyện trong phim."""
    rows = "\n".join(f'{k + 1}. "{i["i"]}" = {i["m"]}' + (f'   (in the film someone says: "{hints[i["i"]]}")' if hints.get(i["i"]) else "")
                     for k, i in enumerate(lesson["idioms"]))
    again = (f"\nLast time the singer did not sing clearly: {', '.join(trouble)}. For each of these, put the idiom at the very START of its line "
             f"(nothing before it), keep that line to 4 to 7 words, and pick plain, common words to rhyme with it.\n") if trouble else ""
    return f"""Write a warm children's song for English learners. Theme of the lesson: {lesson["title"]}.
The song teaches these six idioms, in this order:
{rows}
{again}
Rules:
- Three verses of exactly 4 lines each (that is two couplets per verse, every line on its own row, never two lines on one row), and after each verse the SAME chorus of exactly 2 lines (copy it word for word each time).
- Each verse sings exactly two idioms, in the order above: verse 1 sings idioms 1 and 2, verse 2 sings 3 and 4, verse 3 sings 5 and 6.
- Each idiom must appear word for word, in one single line, with no word added inside it. If the idiom has "someone", "something" or
  "one's", put a real word there (my, her, Grandpa's, the...). Do not change the tense or the form of the other words.
- The chorus must NOT contain any of the six idioms. It is about the theme of the lesson.
- Every verse is two rhyming couplets: line 1 rhymes with line 2, and line 3 rhymes with line 4 (the last words end with the same sound,
  like bill/still, shape/tape, day/play). The idiom may end its line; then write the other line of the couplet to rhyme with it.
  The two chorus lines rhyme with each other too.
- Lines have 6 to 10 simple words, easy to sing slowly. No parentheses, no stage directions, no numbers, no quotation marks.
- You may use these characters by first name: {", ".join(names)}.

Answer in exactly this shape and nothing else (replace each <...> by one real song line; every verse has FOUR lines, the chorus TWO):
TITLE: a short song title of 2 to 5 words
SUNG: the six idioms exactly as they appear in your lyrics, in order, separated by " | "
[Verse 1]
<a line that sings idiom 1>
<a line that rhymes with the line above>
<a line that sings idiom 2>
<a line that rhymes with the line above>
[Chorus]
<chorus line 1>
<chorus line 2, rhyming with line 1>
[Verse 2]
<a line that sings idiom 3>
<a line that rhymes with the line above>
<a line that sings idiom 4>
<a line that rhymes with the line above>
[Chorus]
<the same chorus line 1>
<the same chorus line 2>
[Verse 3]
<a line that sings idiom 5>
<a line that rhymes with the line above>
<a line that sings idiom 6>
<a line that rhymes with the line above>
[Chorus]
<the same chorus line 1>
<the same chorus line 2>"""


def parse_answer(text):
    """(tiêu đề, [cụm hát], lời) hoặc None nếu không đúng dạng."""
    title = re.search(r"^TITLE:\s*(.+)$", text, re.M)
    sung = re.search(r"^SUNG:\s*(.+)$", text, re.M)
    body = text[text.find("[Verse 1]"):] if "[Verse 1]" in text else ""
    if not (title and sung and body):
        return None
    lyrics = "\n".join(line.rstrip() for line in body.strip().splitlines() if line.strip() != "").replace("\n[", "\n\n[")
    return title[1].strip().strip('"*'), [s.strip() for s in sung[1].split("|")], lyrics + "\n"


def sections(lyrics):
    out, cur = [], None
    for raw in lyrics.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.fullmatch(r"\[(.+)\]", line)
        if m:
            cur = [m[1], []]
            out.append(cur)
        elif cur:
            cur[1].append(line)
    return out


SOUNDS = [(r"(ow|oe|oh|ough|o)$", "O"), (r"(ay|ey|ai|eigh|ei|a)$", "A"), (r"(are|air|ere|ear|ayer)$", "AIR"),
          (r"(ee|ea|ie|y)$", "E"), (r"(ight|ite|ite)$", "ITE"), (r"(ue|ew|oo|ou)$", "OO")]


def tail(word):
    """Phần vần xấp xỉ của chữ: gom các cách viết cùng âm cuối (slow/joe, day/play, care/everywhere); còn lại lấy từ nguyên âm cuối trở đi."""
    w = re.sub(r"[^a-z]", "", word.lower())
    for pattern, sound in SOUNDS:
        if re.search(pattern, w):
            return sound
    if len(w) > 3 and w.endswith("e") and w[-2] not in "aeiouy":
        w = w[:-1]
    m = re.search(r"[aeiouy]+[^aeiouy]*$", w)
    return m[0] if m else w


def tails(word):
    """Các phần vần có thể của chữ: như tail(), thêm gom cách viết cùng âm (ai/a trước phụ âm, y trong chữ = i, cuối ie/igh/y = «ai» hoặc «i»)."""
    w = re.sub(r"[^a-z]", "", word.lower())
    out = {tail(w)}
    if re.search(r"(ie|igh|y|ye)$", w):
        out |= {"AI", "E"}
    core = w[:-1] if len(w) > 3 and w.endswith("e") and w[-2] not in "aeiouy" else w
    core = re.sub(r"ai", "a", core)
    core = re.sub(r"y", "i", core)
    m = re.search(r"[aeiou]+[^aeiou]*$", core)
    out.add(m[0] if m else core)
    return out


def last_word(line):
    words = norm(line).split()
    return re.sub(r"[^a-z]", "", words[-1]) if words else ""


def rhymes(a, b):
    """Hai dòng vần với nhau: chữ cuối giống phần vần xấp xỉ, hoặc ba chữ cái cuối trùng. Đủ cho lời thiếu nhi; không phải từ điển vần."""
    x, y = last_word(a), last_word(b)
    return bool(x and y and (x == y or tails(x) & tails(y) or x[-3:] == y[-3:]))


def unrhymed(secs):
    """[(a, b)] các cặp dòng liền nhau (1–2, 3–4) mà không vần."""
    return [(a, b) for name, lines in secs if len(lines) in (2, 4) for a, b in zip(lines[::2], lines[1::2]) if not rhymes(a, b)]


def matches_idiom(idiom, sung):
    """Cụm hát giữ nguyên mọi chữ của thành ngữ (chỗ someone/something/one's thay bằng chữ khác)."""
    pattern = r"\s+".join(r"[a-z']+(?:\s+[a-z']+)?" if w in SLOT else re.escape(w) for w in norm(idiom).split())
    return re.fullmatch(pattern, norm(sung)) is not None


def lyric_problems(lesson, title, sung, lyrics):
    """Lỗi của lời Qwen viết, viết cho Qwen đọc để sửa."""
    problems, idioms = [], lesson["idioms"]
    if len(sung) != len(idioms):
        return [f"SUNG must list exactly {len(idioms)} idioms separated by |"]
    secs = sections(lyrics)
    names = [s[0] for s in secs]
    if names != ["Verse 1", "Chorus", "Verse 2", "Chorus", "Verse 3", "Chorus"]:
        problems.append("the sections must be exactly Verse 1, Chorus, Verse 2, Chorus, Verse 3, Chorus")
        return problems
    for name, lines in secs:
        want = 2 if name == "Chorus" else 4
        if len(lines) != want:
            problems.append(f"{name} must have exactly {want} lines, it has {len(lines)}")
        for line in lines:
            if not 5 <= len(line.split()) <= 11:
                problems.append(f"the line «{line}» must have 6 to 10 words")
            if re.search(r"[^\x20-\x7e’]", line) or re.search(r"[()\"0-9]", line):
                problems.append(f"the line «{line}» must use plain letters only, no digits, parentheses or quotation marks")
    bad = unrhymed(secs)
    if len(bad) > 2:                                       # chấp nhận tối đa 2 cặp lệch: bộ lọc vần chỉ xấp xỉ
        problems.append("these couplets do not rhyme, change the end of the line that is not the idiom: " + "; ".join(f"«{a}» / «{b}»" for a, b in bad[:4]))
    choruses = [tuple(norm(x) for x in lines) for name, lines in secs if name == "Chorus"]
    if len(set(choruses)) > 1:
        problems.append("the three choruses must be word for word the same")
    for k, (idiom, phrase) in enumerate(zip(idioms, sung)):
        verse = secs[(k // 2) * 2][1]
        if not matches_idiom(idiom["i"], phrase):
            problems.append(f'SUNG {k + 1} «{phrase}» is not the idiom "{idiom["i"]}" word for word')
        elif not any(norm(phrase) in norm(line) for line in verse):
            problems.append(f'the idiom «{phrase}» must appear word for word in one line of Verse {k // 2 + 1}')
    chorus = " ".join(choruses[0]) if choruses else ""
    for phrase in sung:
        if norm(phrase) in chorus:
            problems.append(f"the chorus must not contain the idiom «{phrase}»")
    if not 2 <= len(title.split()) <= 6:
        problems.append("TITLE must have 2 to 5 words")
    return problems


def config(lesson, n, title, sung, films):
    """Cấu hình cho karaoke.py / lesson_bg.py (cùng khuôn lessons/book1-l*.json)."""
    book, j = book_of(n)
    return {"title": title, "subtitle": f"English Idioms · Book {book} · Lesson {j}", "chips": CHIPS,
            "idioms": [{"sung": s, "film": films[k], "idiom": i["i"], "meaning": i["m"]} for k, (i, s) in enumerate(zip(lesson["idioms"], sung))]}


def missing(sung, heard):
    """Cụm hát không nằm nguyên trong lời máy nghe được (máy hát hay bỏ dòng). Chịu số nhiều/«'s» để không loại oan."""
    text = norm(heard)
    words = text.split()
    out = []
    for phrase in sung:
        p = norm(phrase)
        if p in text:
            continue
        n = len(p.split())
        best = max((difflib.SequenceMatcher(a=p, b=" ".join(words[i:i + n])).ratio() for i in range(max(1, len(words) - n + 1))), default=0)
        if best < 0.9:
            out.append(phrase)
    return out
