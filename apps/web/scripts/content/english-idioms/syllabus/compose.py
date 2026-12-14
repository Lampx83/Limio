"""Ghép đề cương 6 cụm một bài thành chặng, bài, bài ôn và bài kiểm tra, từ khối của từng thành ngữ (harvest.py) và chữ mới (newtext.py).

    python3 compose.py <dump.json> manifest.json

Ra manifest cho apply-syllabus.ts: modules[].lessons[] {title, description, durationMin, contents: [html], quiz}, cùng course và intro.
"""
import copy
import html
import json
import random
import re
import sys
import uuid
from pathlib import Path

from newtext_rules import idiom_problems, lesson_problems
from parts import parts
from third_rules import add_example

HERE = Path(__file__).resolve().parent
EXAM_EVERY = 50
P = 'style="margin:.7rem 0;font-size:1.25rem;line-height:1.8"'
SMALL_CAPS = "font-size:1rem;font-weight:600;color:rgba(127,127,127,0.95);letter-spacing:.04em;text-transform:uppercase"
CHIP = "display:inline-block;padding:.2rem .6rem;border-radius:999px;border:1px solid rgba(127,127,127,0.32);font-size:1rem;color:rgba(127,127,127,0.95)"
BLUE, PURPLE, TEAL, GOLD = ("59,130,246", "40,118,245"), ("139,92,246", "138,91,246"), ("13,148,136", "12,141,129"), ("217,150,40", "165,113,29")
CELL = 'style="padding:.55rem .6rem;border-bottom:1px solid rgba(127,127,127,0.32);font-size:1.25rem;line-height:1.7;vertical-align:top"'
HEAD = 'style="padding:.55rem .6rem;text-align:left;font-size:1rem;font-weight:600;background:rgba(13,148,136,.10);border-bottom:2px solid rgba(13,148,136,.35)"'


def esc(text):
    return html.escape(text, quote=False)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def end_stop(text):
    return text.rstrip().rstrip(".")


# ── khối của một thành ngữ ────────────────────────────────────────────────────
def reword(block, meaning, also=()):
    """Thay nghĩa cũ bằng nghĩa Limio viết lại ở mọi chỗ khối đang dùng."""
    old, new, out = block["meaning"], end_stop(meaning), copy.deepcopy(block)
    forms = {old, esc(old), html.escape(old), esc(old).replace("'", "&#39;"), end_stop(old)}
    found = [f for f in forms if f in out["html"]]
    for form in sorted(found, key=len, reverse=True):
        out["html"] = out["html"].replace(form, esc(new))
    if not found:  # vài mục viết dòng định nghĩa khác chữ trong câu hỏi: thay cả dòng «tên — …»
        out["html"], lines = re.subn(r"(</strong> — )[^<]*(</p>)", lambda m: f"{m[1]}{esc(new)}.{m[2]}", out["html"], count=1)
        if not lines:
            raise ValueError(f"mục «{block['name']}» không hiện nghĩa cũ «{old}»")
    for key in ("situation", "check", "gap"):
        for field in ("prompt", "explanation"):
            for wording in (end_stop(old), *also):
                out[key][field] = out[key][field].replace(wording, new)
    out["meaning"] = new
    return out


def callout(kind, text):
    colour, label = (GOLD, "🚧 Common trap") if kind == "trap" else (PURPLE, "💡 Practice tip")
    return (f'<aside style="border-left:4px solid rgba({colour[0]},.6);background:rgba({colour[0]},.07);border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0">'
            f'<div style="font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgb({colour[0]});margin:0 0 .3rem">{label}</div>'
            f'<div style="font-size:1.25rem;line-height:1.8">{text}</div></aside>')


def new_block(name, meaning, text):
    """Khối cho cụm chưa có bài trên khoá: đủ chữ, chưa có ảnh và âm thanh (gắn sau bằng attach-idiom-media.ts)."""
    meaning = end_stop(meaning)
    examples = "".join(f'<li style="margin:.2rem 0">{esc(e)}</li>' for e in text["examples"])
    body = (f"<p {P}><strong>{esc(name)}</strong> — {esc(meaning)}.</p>"
            f"<p {P}><strong>Register:</strong> <em>{esc(text['register'])}</em></p>"
            f'<p {P}><strong>Examples</strong></p><ul style="margin:.7rem 0;padding-left:1.4rem;font-size:1.25rem;line-height:1.8">{examples}</ul>'
            + callout(text["tipKind"], esc(text["tip"])))
    right = text["isCorrect"]
    gap = text["gap"]
    return {"name": name, "meaning": meaning, "html": body,
            "situation": {"key": "", "type": "mcq", "prompt": f"Situation: '{text['situation']}' — Which idiom describes this best?",
                          "explanation": f"Answer: “{name}” — {meaning}.", "options": [{"label": name, "isCorrect": True}]},
            "check": {"key": "", "type": "true_false", "prompt": f"Does the sentence '{text['sentence']}' use the idiom '{name}' correctly?",
                      "explanation": f"{'Yes' if right else 'No'}: {text['why']} '{name}' means: {meaning}.",
                      "options": [{"label": "True", "isCorrect": right, **({} if right else {"misconception": "idiom-misuse"})},
                                  {"label": "False", "isCorrect": not right, **({"misconception": "idiom-misuse"} if right else {})}]},
            "gap": {"key": "", "type": "fill_in", "prompt": f"Fill in the missing part of the idiom (one word, no capital letters):\n{gap}",
                    "explanation": f"Full form: “{name}” — {meaning}.", "answers": [a.lower() for a in text["gapAnswers"]]}}


# ── câu hỏi ───────────────────────────────────────────────────────────────────
def choices(correct, wrong, position, misconception):
    options = [{"label": w, "isCorrect": False, "misconception": misconception} for w in wrong]
    options.insert(position % (len(options) + 1), {"label": correct, "isCorrect": True})
    return options


def matching(key, blocks):
    return {"key": key, "type": "matching", "prompt": "Match each idiom with its meaning.",
            "explanation": "Review the Quick review table to check each pair.",
            "pairs": [{"left": b["name"], "right": b["meaning"]} for b in blocks]}


def defined(check, block):
    """Lời giải thích cũ có chỗ viết «'X' means: X.» (lấy chính tên làm nghĩa): thay bằng nghĩa của mục."""
    name = block["name"]
    circular = rf"(['‘\"“]{re.escape(name)}['’\"”] means: ){re.escape(name)}(?=\.?\s*$)"
    return {**check, "explanation": re.sub(circular, lambda m: m[1] + block["meaning"].rstrip("."), check["explanation"])}


def plain(question):
    """Câu hỏi lấy lại từ khoá cũ có chỗ lưu mã HTML trong chữ thường: web hiện nguyên «&quot;»."""
    return {**question, **{k: html.unescape(question[k]) for k in ("prompt", "explanation") if question.get(k)}}


def lesson_quiz(n, title, blocks, tag="n"):
    names = [b["name"] for b in blocks]
    rng = random.Random(n)

    def named(question, key, j):
        wrong = rng.sample([x for x in names if x != names[j]], 3)
        return {**question, "key": key, "options": choices(names[j], wrong, n + j, "confusable-idiom")}

    questions = [matching(f"{tag}{n:03d}-match", blocks)]
    questions += [named(b["situation"], f"{tag}{n:03d}-s{j + 1}", j) for j, b in enumerate(blocks)]
    for j, b in enumerate(blocks):
        check = defined(b["check"], b)
        questions.append(named(check, f"{tag}{n:03d}-p{j + 1}", j) if check["type"] == "mcq" else {**check, "key": f"{tag}{n:03d}-t{j + 1}"})
    questions += [{**b["gap"], "key": f"{tag}{n:03d}-g{j + 1}"} for j, b in enumerate(blocks)]
    return {"title": f"Practice · Lesson {n}: {title}", "passThresholdPct": 70, "requireConfidence": False,
            "questions": [plain(q) for q in questions]}


def first_example(block):
    found = re.search(r"<ul[^>]*>\s*<li[^>]*>(.*?)</li>", block["html"], re.S)
    return html.unescape(re.sub(r"<[^>]+>", "", found[1])).strip() if found else ""


def meaning_question(key, block, pool, position, rng):
    others = list(dict.fromkeys(b["meaning"] for b in pool if b["meaning"] != block["meaning"]))
    example = first_example(block)
    prompt = (f'In the sentence: "{example}" — what does the idiom "{block["name"]}" mean?' if example
              else f'What does the idiom "{block["name"]}" mean?')
    return {"key": key, "type": "mcq", "prompt": prompt, "explanation": f'"{block["name"]}" = {block["meaning"]}.',
            "options": choices(block["meaning"], rng.sample(others, 3), position, "meaning-mixup")}


# ── trang bài ─────────────────────────────────────────────────────────────────
def goals(chips, items):
    lis = "".join(f'<li style="margin:.3rem 0">{i}</li>' for i in items)
    return ('<div style="display:flex;flex-wrap:wrap;gap:.45rem;margin:0 0 1rem">' + "".join(f'<span style="{CHIP}">{c}</span>' for c in chips) + "</div>"
            '<section aria-label="Lesson goals" style="border-left:4px solid rgba(59,130,246,.55);background:rgba(59,130,246,.06);border-radius:.35rem;padding:.9rem 1.1rem;margin:0 0 1.3rem">'
            f'<div style="{SMALL_CAPS};margin:0 0 .35rem">Lesson goals</div><p style="margin:0 0 .5rem;font-size:1.25rem;line-height:1.7">After this lesson, you can:</p>'
            f'<ul style="margin:0;padding-left:1.3rem;font-size:1.25rem;line-height:1.7">{lis}</ul></section>')


def badge(number, colour, size):
    return (f'<span style="display:inline-flex;align-items:center;justify-content:center;min-width:{size};height:{size};border-radius:.5rem;'
            f'background:rgba({colour[0]},.16);color:rgb({colour[1]});font-size:1.1rem;font-weight:700;flex:none">{number}</span>')


def heading(anchor, number, colour, text):
    return (f'<h2 id="{anchor}" style="font-size:1.7rem;margin:2.4rem 0 .9rem;scroll-margin-top:5rem;display:flex;align-items:center;gap:.65rem;'
            f'padding-bottom:.45rem;border-bottom:2px solid rgba({colour[0]},.38);color:rgb({colour[1]})">{badge(number, colour, "2rem")}<span>{text}</span></h2>')


def contents(entries):
    items = "".join(f'<li style="margin:.35rem 0;break-inside:avoid;display:flex;align-items:center;gap:.55rem">{badge(n, colour, "1.6rem")}'
                    f'<a href="#{anchor}" style="text-decoration:none">{text}</a></li>' for n, (anchor, colour, text) in enumerate(entries, 1))
    return ('<nav aria-label="Lesson contents" style="border:1px solid rgba(127,127,127,0.32);border-radius:.6rem;padding:.9rem 1.1rem;margin:0 0 1.4rem">'
            f'<div style="{SMALL_CAPS};margin:0 0 .5rem">In this lesson</div>'
            f'<ol style="margin:0;padding:0;list-style:none;font-size:1.25rem;line-height:1.6;column-width:19rem;column-gap:2rem">{items}</ol></nav>')


def table(headings, rows):
    head = "".join(f"<th {HEAD}>{h}</th>" for h in headings)
    body = "".join("<tr>" + "".join(f"<td {CELL}>{c}</td>" for c in row) + "</tr>" for row in rows)
    return f'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin:.7rem 0"><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'


def guess_first(n, blocks):
    order = list(range(len(blocks)))
    rng = random.Random(500 + n)
    while order == sorted(order):
        rng.shuffle(order)
    ol = 'style="margin:.7rem 0;list-style:{};padding-left:1.6rem;font-size:1.25rem;line-height:1.8"'
    items = "".join(f'<li data-key="m{j + 1}"><strong>{esc(b["name"])}</strong></li>' for j, b in enumerate(blocks))
    options = "".join(f'<li data-key="m{j + 1}">{esc(blocks[j]["meaning"])}</li>' for j in order)
    return (f"<p {P}><strong>Quick guess:</strong> match each phrase with a meaning, then click Check.</p>"
            f'<div data-match="1"><ol data-match-items="1" {ol.format("decimal")}>{items}</ol>'
            f'<ol type="A" data-match-choices="1" {ol.format("upper-alpha")}>{options}</ol></div>'
            f"<p {P}>You don't need to be right — guessing wrong often helps you remember better than reading the answer directly.</p>")


def situation_text(prompt):
    """Câu tình huống trong câu hỏi, bỏ chữ «Situation:», lời hỏi cuối và cặp nháy bọc ngoài."""
    text = re.sub(r"\s*(—\s*)?Which idiom[^?]*\?\s*$", "", re.sub(r"^Situation:\s*", "", html.unescape(prompt)), flags=re.I).strip()
    return re.sub(r"^[\"'“‘]\s*|\s*[\"'”’]$", "", text)


def flashcards(n, blocks, lesson_ids):
    """Bảng từ của bài: thẻ lật ngay trong bài và lịch ôn giãn cách của khoá (/learn/<khoá>/flashcards). Mã thẻ cố định theo mã thành ngữ để tiến độ ôn không mất khi nhập lại."""
    items = []
    for key, b in zip(lesson_ids, blocks):
        item = {"id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"limio:english-idioms:{key}")), "term": b["name"], "meaning": b["meaning"]}
        if example := first_example(b):
            item["example"] = example
        if story := situation_text(b["situation"]["prompt"]):
            item["situation"] = story
        if sound := re.search(r'<audio\b[^>]*\bsrc="([^"]+)"', b["html"]):
            item["audioUrl"] = html.unescape(sound[1])
        items.append(item)
    return {"type": "vocab_list", "payload": {"title": f"Flashcards · Lesson {n}", "items": items}}


def summary(points):
    lis = "".join(f'<li style="margin:.3rem 0">{esc(p)}</li>' for p in points)
    return ('<section aria-label="Lesson summary" style="border-left:4px solid rgba(34,139,110,.55);background:rgba(34,139,110,.06);border-radius:.35rem;padding:.9rem 1.1rem;margin:1.6rem 0 1.3rem">'
            f'<div style="{SMALL_CAPS};margin:0 0 .35rem">Summary</div><ul style="margin:0;padding-left:1.3rem;font-size:1.25rem;line-height:1.7">{lis}</ul></section>')


HOW_MANY = {4: "four", 5: "five", 6: "six"}           # bài thường sáu cụm; Book 36 «Extra» có bài năm và bài bốn


def topic_lesson(lesson, blocks, text, tag="n"):
    n = lesson["n"]
    count = HOW_MANY[len(blocks)]
    quiz = lesson_quiz(n, lesson["title"], blocks, tag)
    names = ", ".join(esc(b["name"]) for b in blocks)
    kinds = {b["check"]["type"] for b in blocks}
    aims = [f"Explain the meaning of the {count} idioms: {names}.", "Identify which idiom fits a given situation."]
    aims += ["Look at a picture and name the correct idiom."] if "mcq" in kinds else []
    aims += ["Tell a correct use of an idiom from a wrong one."] if "true_false" in kinds else []
    aims += ["Remember the exact form (without adding or removing words) when speaking and writing."]
    sections = "".join(
        f'<h3 id="muc-{k}-{slug(b["name"])}" style="font-size:1.42rem;margin:1.5rem 0 .4rem;scroll-margin-top:5rem;border-left:3px solid rgba(139,92,246,.55);'
        f'padding-left:.6rem;color:rgb(138,91,246)">{k}. {esc(b["name"])}</h3>{b["html"]}' for k, b in enumerate(blocks, 1))
    body = (contents([("muc-doan-truoc-1-phut", BLUE, "Guess first (1 minute)"), ("muc-bon-thanh-ngu", PURPLE, f"{count.capitalize()} idioms"),
                      ("muc-on-nhanh", TEAL, "Quick review"), ("muc-noi-thu-viet-thu", GOLD, "Try speaking, try writing")])
            + heading("muc-doan-truoc-1-phut", 1, BLUE, "Guess first (1 minute)") + guess_first(n, blocks)
            + heading("muc-bon-thanh-ngu", 2, PURPLE, f"{count.capitalize()} idioms") + sections
            + heading("muc-on-nhanh", 3, TEAL, "Quick review"))
    speak = (heading("muc-noi-thu-viet-thu", 4, GOLD, "Try speaking, try writing")
             + callout("tip", f"<strong>3-minute challenge:</strong> {esc(text['speak'])}")
             + f"<p {P}>Write or say your answer first, then compare it with the suggestion: <em>{esc(text['sample'])}</em></p>")
    cards = flashcards(n, blocks, [i["id"] for i in lesson["idioms"]])
    return {"title": f"Lesson {n} · {lesson['title']}", "description": text["description"], "durationMin": 30,
            "contents": [goals(["30 minutes", "4 parts", f"{len(quiz['questions'])} review questions"], aims), body, cards, speak, summary(text["summary"])],
            "quiz": quiz}


def review_lesson(c, group, earlier, prefix=""):
    """group, earlier: danh sách (bài, [khối])."""
    rng = random.Random(7000 + c)
    flat = [b for _, blocks in group for b in blocks]
    questions = [matching(f"{prefix}r{c:02d}-match", rng.sample(flat, 6))]
    for lesson, blocks in group:
        for k in sorted(rng.sample(range(len(blocks)), 2)):
            questions.append(meaning_question(f"{prefix}r{c:02d}-b{lesson['n']:03d}{k + 1}", blocks[k], flat, len(questions), rng))
    for lesson, blocks in sorted(rng.sample(earlier, min(6, len(earlier))), key=lambda x: x[0]["n"]):
        questions.append(meaning_question(f"{prefix}r{c:02d}-x{lesson['n']:03d}", rng.choice(blocks), flat, len(questions), rng))
    questions += [{**rng.choice(blocks)["gap"], "key": f"{prefix}r{c:02d}-g{lesson['n']:03d}"} for lesson, blocks in group]
    spaced = " and keep earlier idioms alive" if earlier else ""
    body = (heading("muc-cach-on-bai-nay", 1, BLUE, "How to review this lesson")
            + f"<p {P}>Take the quiz <strong>first</strong>, then check the reference table. The quiz mixes idioms from this book"
            + (" with idioms from earlier books (spaced repetition)" if earlier else "")
            + " and asks how confident you are — answer honestly: guessing right is different from knowing for sure.</p>"
            + callout("tip", "<strong>What if you get one wrong?</strong> Reopen the lesson with that idiom, read the examples aloud, then make a sentence of your own. Retake the quiz a day later.")
            + heading("muc-bang-tra-nhanh", 2, TEAL, f"Quick reference: the {len(flat)} idioms of Book {c}")
            + table(["Lesson", "Idiom", "Meaning"], [[f"{lesson['n']} · {esc(lesson['title'])}", f"<strong>{esc(b['name'])}</strong>", esc(b["meaning"])]
                                                     for lesson, blocks in group for b in blocks]))
    aims = [f"Recall the meanings of the {len(flat)} idioms in Book {c} without looking.", "Tell apart idioms that are easy to confuse."]
    aims += ["Keep idioms from earlier books through spaced repetition."] if earlier else []
    return {"title": f"Book {c} review", "description": f"Review the {len(flat)} idioms of Book {c}{spaced}.", "durationMin": 25,
            "contents": [goals(["25 minutes", "2 parts", f"{len(questions)} review questions"], aims), body],
            "quiz": {"title": f"Book {c} review", "passThresholdPct": 80, "requireConfidence": True, "questions": questions}}


def mastery_test(scope, prefix=""):
    first, last = scope[0][0]["n"], scope[-1][0]["n"]
    rng = random.Random(9000 + last)
    flat = [b for _, blocks in scope for b in blocks]
    questions = [meaning_question(f"{prefix}f{last:03d}-m{lesson['n']:03d}", rng.choice(blocks), flat, k, rng) for k, (lesson, blocks) in enumerate(scope)]
    judged = [(lesson, [b for b in blocks if b["check"]["type"] == "true_false"]) for lesson, blocks in scope]
    judged = [x for x in judged if x[1]]
    questions += [{**rng.choice(blocks)["check"], "key": f"{prefix}f{last:03d}-t{lesson['n']:03d}"} for lesson, blocks in rng.sample(judged, min(10, len(judged)))]
    questions += [{**rng.choice(blocks)["gap"], "key": f"{prefix}f{last:03d}-g{lesson['n']:03d}"} for lesson, blocks in rng.sample(scope, min(10, len(scope)))]
    name = f"Mastery test · Lessons {first}–{last}"
    body = (heading("muc-bai-kiem-tra", 1, BLUE, "What this test measures")
            + f"<p {P}>{len(questions)} questions spread over lessons {first}–{last}: meanings in context, right or wrong use, and the missing part of an idiom.</p>"
            + table(["Score", "What it means"], [["90% or more", "Mastered: you recognise, recall and use these idioms."],
                                                 ["80–89%", "Solid: revisit the lessons you missed, then try again."],
                                                 ["Below 80%", "Go back to the review lesson of your weakest book, then retake the test."]]))
    return {"title": name, "description": f"A {len(questions)}-question test covering lessons {first}–{last}.", "durationMin": 40,
            "contents": [goals(["40 minutes", f"{len(questions)} review questions"], ["Show that you remember the meaning and exact form of the idioms from every book."]), body],
            "quiz": {"title": name, "passThresholdPct": 80, "requireConfidence": True, "questions": questions}}


COURSE_DESCRIPTION = ("<p>A self-study course on common English idioms. Every lesson brings together six idioms around one kind of situation, with the meaning, "
                      "examples, a memory tip or common trap, and 19 practice questions with answers straight away. Lessons come in books of five; each book "
                      "ends with a mixed review that brings back earlier idioms, and every 50 lessons there is a mastery test. For learners with a basic "
                      "English foundation who want to understand and use idioms naturally, without a teacher. Lessons start with the most common and easiest idioms.</p>")


def compose(lessons, blocks, text, tag="n"):
    """`tag` đứng đầu mã câu hỏi; mỗi lần dựng lại khoá dùng một chữ mới để bản nhập không lẫn với bản cũ."""
    prefix = "" if tag == "n" else tag
    modules, done, examined = [], [], 0
    for c, group in enumerate(parts(lessons), 1):
        pairs = [(lesson, [blocks[i["id"]] for i in lesson["idioms"]]) for lesson in group]
        out = [topic_lesson(lesson, bs, text["lessons"][str(lesson["n"])], tag) for lesson, bs in pairs]
        out.append(review_lesson(c, pairs, list(done), prefix))
        done += pairs
        last = group[-1]["n"]
        if last // EXAM_EVERY > examined // EXAM_EVERY or last == lessons[-1]["n"]:
            out.append(mastery_test([x for x in done if x[0]["n"] > examined], prefix))
            examined = last
        modules.append({"title": f"Book {c}: {text['modules'][str(c)]}", "description": f"Lessons {group[0]['n']}–{last} · {6 * len(group)} idioms.", "lessons": out})
    return {"course": {"description": COURSE_DESCRIPTION}, "modules": modules}


# ── chữ mới đã soát tay ───────────────────────────────────────────────────────
def reviewed(idioms, fixes, pool, missing):
    """Chữ Qwen viết + chỗ sửa tay (newtext_fixes.json); cụm nào còn phạm luật thì dừng."""
    out = {k: dict(v) for k, v in idioms.items()}
    for key, patch in fixes.items():
        out.setdefault(key, {}).update(patch)
    names = {i["id"]: i["i"] for i in pool}
    bad = [f"{k} «{names[k]}»: {'; '.join(p)}" for k in missing if (p := idiom_problems(names[k], out.get(k, {})))]
    if bad:
        raise ValueError("chữ mới chưa đạt:\n" + "\n".join(bad))
    return out


def reviewed_lessons(lessons, fixes):
    """Chữ cấp bài Qwen viết + chỗ sửa tay (lesson_fixes.json); bài nào còn phạm luật thì dừng."""
    out = {k: dict(v) for k, v in lessons.items()}
    for key, patch in fixes.items():
        out.setdefault(key, {}).update(patch)
    bad = [f"bài {k}: {'; '.join(p)}" for k, v in out.items() if (p := lesson_problems(v))]
    if bad:
        raise ValueError("chữ cấp bài chưa đạt:\n" + "\n".join(bad))
    return out


# ── bài mở đầu: sửa tại chỗ ───────────────────────────────────────────────────
SOURCES = ("About the sources</strong> The list of idioms was compiled from several reference sources, including the programme <em>Topic Conversation for Idioms</em> "
           "by QQEnglish. The selection, grouping, order, explanations and questions are Limio's own; some phrases are given in their standard form or with a note on regional use.")
INTRO_CHANGES = [("grouped by topic, four idioms to a topic", "six to a lesson, each lesson built around one kind of situation"),
                 ("How to study a lesson (about 20 minutes)", "How to study a lesson (about 30 minutes)"),
                 ("look at the four idioms", "look at the six idioms"),
                 ("Study each idiom (8 minutes)", "Study each idiom (12 minutes)"),
                 ("Practice (7 minutes):</strong> 13 questions", "Practice (11 minutes):</strong> 19 questions"),
                 ("5 topic lessons (20 idioms) and 1 review lesson", "5 lessons (30 idioms) and 1 review lesson"),
                 (" (Lesson 12):", ":")]


def intro(body):
    for old, new in INTRO_CHANGES:
        if old not in body:
            raise ValueError(f"bài mở đầu không còn đoạn «{old}»")
        body = body.replace(old, new)
    body, count = re.subn(r"About the sources</strong>.*?(?=</div>)", lambda _: SOURCES, body, count=1, flags=re.S)
    if not count:
        raise ValueError("bài mở đầu không còn đoạn ghi nguồn")
    return body


BOOK_WORDS = [("Each part", "Each book"), ("every 10 parts", "every 10 books"), ("block of 10 parts", "block of 10 books"), ("earlier parts", "earlier books")]


def books_intro(body):
    """Bài mở đầu đang chạy gọi nhóm 5 bài là «part»; đổi sang «book». Chạy lại được; mất đoạn thì dừng."""
    for old, new in BOOK_WORDS:
        if old in body:
            body = body.replace(old, new)
        elif new not in body:
            raise ValueError(f"bài mở đầu không còn đoạn «{old}»")
    return body


def build(dump, folder=HERE):
    from harvest import harvest
    load = lambda name: json.loads((folder / name).read_text())
    pool, syllabus, text, reworded = load("pool.json"), load("syllabus.json"), load("newtext.json"), load("new_meanings.json")
    blocks, missing = harvest(dump, pool)
    also = load("old_phrasings.json")  # cách nói cũ còn nằm trong câu giải thích
    text["idioms"] = reviewed(text["idioms"], load("newtext_fixes.json"), pool, missing)
    text["lessons"] = reviewed_lessons(text["lessons"], load("lesson_fixes.json"))
    for item in pool:
        if item["id"] in missing:
            blocks[item["id"]] = new_block(item["i"], item["m"], text["idioms"][item["id"]])
        elif item["id"] in reworded:
            blocks[item["id"]] = reword(blocks[item["id"]], reworded[item["id"]], also.get(item["id"], ()))
    out = compose(syllabus["lessons"], blocks, text)
    start = next(l for l in dump["lessons"] if not l["isHidden"] and l["title"].startswith("Start here"))
    items = [c for c in start["contentItems"] if c["type"] == "richtext" and not c["isHidden"] and "About the sources" in c["payload"]["html"]]
    out["intro"] = {"lessonId": start["id"], "contentItemId": items[0]["id"], "from": items[0]["payload"]["html"], "html": intro(items[0]["payload"]["html"]),
                    "description": "Who this course is for, what an idiom is, how to study a lesson, and the road ahead."}
    out["noMedia"] = missing
    return out


def rebuild(dump, pool, current, lessons, text, tag, third=None):
    """Dựng lại khoá đang chạy theo đề cương `lessons`: khối từng thành ngữ tách từ chính các bài đang hiện (đề cương
    `current`), nên ảnh, âm thanh, phim, hộp nguồn gốc đi theo thành ngữ. Bài mở đầu chỉ đổi chữ «part» thành «book»."""
    from harvest import harvest
    where = {i["id"]: (l["n"], k) for l in current for k, i in enumerate(l["idioms"], 1)}
    blocks, missing = harvest(dump, pool, where)
    if missing:
        raise ValueError(f"không thấy trên khoá đang chạy: {', '.join(missing)}")
    if third is not None:
        for key, block in blocks.items():
            block["html"] = add_example(block["html"], third[key])
    out = compose(lessons, blocks, text, tag)
    start = next(l for l in dump["lessons"] if not l["isHidden"] and l["title"].startswith("Start here"))
    item = next(c for c in start["contentItems"] if c["type"] == "richtext" and not c["isHidden"] and "About the sources" in c["payload"]["html"])
    out["intro"] = {"lessonId": start["id"], "contentItemId": item["id"], "from": item["payload"]["html"], "html": books_intro(item["payload"]["html"]),
                    "description": start["description"]}
    out["noMedia"] = [k for k, b in blocks.items() if "<img" not in b["html"] or "<audio" not in b["html"]]
    return out


if __name__ == "__main__":
    if "--from" in sys.argv:  # compose.py <dump.json> manifest.json --from syllabus-đang-chạy.json --tag e
        load = lambda name: json.loads((HERE / name).read_text())
        text = load("newtext.json")
        text["lessons"] = reviewed_lessons(text["lessons"], load("lesson_fixes.json"))
        text["modules"] = load("module_names.json")  # tên 33 cuốn đã soát tay
        current = json.loads(Path(sys.argv[sys.argv.index("--from") + 1]).read_text())["lessons"]
        manifest = rebuild(json.loads(Path(sys.argv[1]).read_text()), load("pool.json"), current, load("syllabus.json")["lessons"], text,
                           sys.argv[sys.argv.index("--tag") + 1], load("third.json"))
    else:
        manifest = build(json.loads(Path(sys.argv[1]).read_text()))
    Path(sys.argv[2]).write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    lessons = [l for m in manifest["modules"] for l in m["lessons"]]
    print(f"{len(manifest['modules'])} chặng · {len(lessons)} bài · {sum(len(l['quiz']['questions']) for l in lessons)} câu hỏi · {len(manifest['noMedia'])} cụm chưa có ảnh/âm → {sys.argv[2]}")
