"""Thay một số thành ngữ trên khoá đang chạy bằng cụm khác, sửa tại chỗ (giữ mã bài, mã câu hỏi và lượt làm cũ). Hàm thuần.

    python3 thay_cum.py <dump.json> patch.json [thay-the.json thay-the-bai.json]

dump.json do auto/export.ts xuất; thay-the.json là cụm mới, thay-the-bai.json là chữ cấp bài phải viết lại. patch.json đưa cho thay-cum.ts.
Chỗ ảnh và tiếng ghi {{IMG:mã}} / {{AUD:mã}}; thay-cum.ts tải tệp lên kho rồi điền đường dẫn.
"""
import html
import json
import re
import sys
import uuid
from pathlib import Path

from compose import esc, new_block, slug
from third_rules import add_example

HERE = Path(__file__).resolve().parent
HEADING = re.compile(r'<h3 id="muc-(\d)-[^"]*"([^>]*)>\d\.\s*(.*?)</h3>', re.S)


def plain(text):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", text)).replace("’", "'").lower().split())


def find_section(body, name):
    for head in HEADING.finditer(body):
        if plain(head[3]) == name.lower():
            after = re.compile(r'<h3 id="muc-\d-|<h2 ').search(body, head.end())
            return head, after.start() if after else len(body)
    return None


def meaning_in(section):
    found = re.search(r"</strong>\s*—\s*(.*?)</p>", section, re.S)
    if not found:
        raise ValueError("mục không có dòng nghĩa")
    return plain_keep(found[1]).rstrip(".")


def plain_keep(text):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", text)).split())


NEW_PICTURE = ('<figure style="margin:1rem 0"><img src="{{IMG:%s}}" alt="Illustration: %s" loading="lazy" style="max-width:100%%;max-height:60vh;'
               'width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);border-radius:.5rem;display:block;margin-inline:auto"></figure>')


def new_section(body, head, end, entry):
    """Cả mục viết lại; giữ đúng khung ảnh và trình phát tiếng của mục cũ, chỉ đổi tệp.

    Mục chưa có tranh (Book 34–35) hoặc đang chiếu phim của cụm cũ thì đặt khung tranh mới; phim mới gắn sau bằng video/place.ts."""
    old = body[head.end():end]
    figure = re.search(r"<figure\b.*?</figure>", old, re.S)
    sound = re.search(r"<p\b[^>]*>\s*<audio\b.*?</audio>\s*</p>", old, re.S)
    if not sound:
        raise ValueError(f"mục «{plain(head[3])}» thiếu tiếng")
    if figure and "<video" not in figure[0]:
        picture = re.sub(r"<figcaption\b.*?</figcaption>", "", figure[0], flags=re.S)
        picture = re.sub(r'\bsrc="[^"]*"', 'src="{{IMG:%s}}"' % entry["id"], picture)
        picture = re.sub(r'\balt="[^"]*"', lambda _: f'alt="{html.escape(entry["i"])}"', picture)
    else:
        picture = NEW_PICTURE % (entry["id"], html.escape(entry["i"]))
    line = re.search(r'(<p data-ipa="1"[^>]*>).*?(</p>)', old, re.S)
    ipa = line[1] + esc(entry["ipa"]) + line[2] if line and entry.get("ipa") else ""
    audio = re.sub(r'\bsrc="[^"]*"', 'src="{{AUD:%s}}"' % entry["id"], sound[0])
    text = add_example(new_block(entry["i"], entry["m"], entry)["html"], entry["third"])
    title = f'<h3 id="muc-{head[1]}-{slug(entry["i"])}"{head[2]}>{head[1]}. {esc(entry["i"])}</h3>'
    return body[:head.start()] + title + ipa + picture + audio + text + entry.get("history", "") + body[end:]


def forms(text):
    seen = []
    for cased in (text, text[:1].upper() + text[1:]):
        for form in (cased, esc(cased), html.escape(cased), esc(cased).replace("'", "&#39;")):
            if form not in seen:
                seen.append(form)
    return seen


OPEN, CLOSE = r"""(["“‘']|&quot;|&#39;|&#x27;)""", r"""([,.]?(?:["”’']|&quot;|&#39;|&#x27;))"""


def rename_html(body, swap):
    """Đổi nghĩa ở ô chỉ có nghĩa; đổi tên ở chỗ cụm đứng như một cái tên: trọn một thẻ, trong ngoặc kép, trong danh sách mục tiêu.

    Câu văn thường giữ nguyên: cụm bỏ đi nhiều khi là chữ tiếng Anh bình thường («in a hurry», «take a risk»),
    còn «draw a line» nằm trong «draw a line in the sand» là một thành ngữ khác."""
    old_name, new_name, old_meaning, new_meaning = swap
    for form in forms(old_meaning):
        body = re.sub(r"(>)" + re.escape(form) + r"(\.?<)", lambda m: m[1] + esc(new_meaning) + m[2], body)
    if old_name.lower() == new_name.lower():
        return body
    body = body.replace(f"-{slug(old_name)}\"", f"-{slug(new_name)}\"")
    for form in forms(old_name):
        capital = form[:1].isupper() and not old_name[:1].isupper()
        new = esc(new_name[:1].upper() + new_name[1:] if capital else new_name)
        put = lambda m: m[1] + new + m[2]
        body = re.sub(r"(>\s*(?:\d\.\s*)?)" + re.escape(form) + r"(\.?\s*<)", put, body)
        body = re.sub(OPEN + re.escape(form) + CLOSE, put, body)
        body = re.sub(r"six idioms:[^<]*", lambda m: re.sub(r"(?<=[:,] )" + re.escape(form) + r"(?=, |\.|$)", lambda _: new, m[0]), body)
    return body


def rename_label(label, swaps):
    for old_name, new_name, old_meaning, new_meaning in swaps:
        if label.strip().lower() == old_name.lower():
            return new_name
        if label.strip().rstrip(".").lower() == old_meaning.lower():
            return new_meaning
    return label


def is_about(question, name):
    """Câu hỏi này hỏi về chính cụm đó (phải viết lại), không chỉ nhắc nó làm đáp án nhiễu."""
    text = f'{question["prompt"]} {question.get("explanation") or ""}'.replace("’", "'")
    quoted = re.search(r"[\"'“‘]" + re.escape(name) + r"[\"'”’]", text, re.I)
    right = [o["label"].strip().lower() for o in question["options"] if o["isCorrect"]]
    if question["type"] in ("fill_in", "true_false"):
        # vài câu cũ ghi tên cụm không ngoặc kép
        bare = re.search(r"the idiom " + re.escape(name) + r" correctly", text, re.I)
        return bool(quoted or bare)
    if question["type"] == "mcq":
        return right == [name.lower()] or bool(re.search(r'the idiom "' + re.escape(name) + r'" mean', question["prompt"], re.I))
    return False


def option(old, label, correct, misconception):
    return {"id": old["id"], "label": label, "isCorrect": correct, "misconceptionId": misconception}


def rewrite(question, entry, swaps):
    """Câu hỏi mới cho cụm mới, cùng dạng với câu cũ; giữ mã câu và mã đáp án."""
    block = new_block(entry["i"], entry["m"], entry)
    options = question["options"]
    wrong_tag = next((o.get("misconceptionId") for o in options if o.get("misconceptionId")), None)
    kept = [option(o, rename_label(o["label"], swaps), o["isCorrect"], o.get("misconceptionId")) for o in options]
    if question["type"] == "fill_in":
        new = block["gap"]
        kept = [option(o, entry["gapAnswers"][0].lower(), o["isCorrect"], o.get("misconceptionId")) for o in options]
        return {"prompt": new["prompt"], "explanation": new["explanation"], "options": kept}
    if question["type"] == "true_false":
        new = block["check"]
        kept = []
        for o in options:
            correct = (o["label"].lower() == "true") == entry["isCorrect"]
            kept.append(option(o, o["label"], correct, None if correct else wrong_tag))
        return {"prompt": new["prompt"], "explanation": new["explanation"], "options": kept}
    if re.search(r'the idiom ".*" mean', question["prompt"]):
        kept = [option(o, entry["m"] if o["isCorrect"] else rename_label(o["label"], swaps), o["isCorrect"], o.get("misconceptionId")) for o in options]
        return {"prompt": f'In the sentence: "{entry["examples"][0]}" — what does the idiom "{entry["i"]}" mean?',
                "explanation": f'"{entry["i"]}" = {entry["m"]}.', "options": kept}
    kept = [option(o, entry["i"] if o["isCorrect"] else rename_label(o["label"], swaps), o["isCorrect"], o.get("misconceptionId")) for o in options]
    key = (question.get("extra") or {}).get("manifestKey", "")
    prompt = f'Which idiom means “{entry["m"]}”?' if re.search(r"-p\d$", key) else block["situation"]["prompt"]
    return {"prompt": prompt, "explanation": block["situation"]["explanation"], "options": kept}


def fix_question(question, changes):
    """changes: [(cụm mới, (tên cũ, tên mới, nghĩa cũ, nghĩa mới))]. Trả None nếu câu không đụng tới cụm nào."""
    swaps = [swap for _, swap in changes]
    for entry, swap in changes:
        if is_about(question, swap[0]):
            return {"id": question["id"], **rewrite(question, entry, swaps)}
    prompt, explanation = question["prompt"], question.get("explanation")
    for old_name, new_name, _, _ in swaps:
        # chỉ đổi tên đứng trong ngoặc kép: câu hỏi bài khác dùng cụm đó như chữ thường thì để nguyên
        pattern = re.compile(OPEN + re.escape(old_name) + CLOSE, re.I)
        put = lambda m: m[1] + new_name + m[2]
        prompt = pattern.sub(put, prompt)
        explanation = pattern.sub(put, explanation) if explanation else explanation
    options = [option(o, rename_label(o["label"], swaps), o["isCorrect"], o.get("misconceptionId")) for o in question["options"]]
    if question["type"] == "matching":
        side = lambda o: ((o.get("extra") or {}).get("side"), (o.get("extra") or {}).get("pairKey"))
        meanings = {side(o)[1]: entry["m"] for entry, swap in changes for o in question["options"]
                    if side(o)[0] == "left" and o["label"].strip().lower() == swap[0].lower()}
        for old, new in zip(question["options"], options):
            if side(old)[0] == "right" and side(old)[1] in meanings:
                new["label"] = meanings[side(old)[1]]
    same = prompt == question["prompt"] and explanation == question.get("explanation") and all(a["label"] == b["label"] for a, b in zip(options, question["options"]))
    return None if same else {"id": question["id"], "prompt": prompt, "explanation": explanation, "options": options}


def fix_summary(body, points):
    rows = iter(points)
    return re.sub(r"(<li[^>]*>).*?(</li>)", lambda m: m[1] + esc(next(rows)) + m[2], body, flags=re.S)


def fix_speak(body, task, sample):
    body = re.sub(r"(<strong[^>]*>3-minute challenge:</strong>\s*).*?(</div>)", lambda m: m[1] + esc(task) + m[2], body, count=1, flags=re.S)
    return re.sub(r"(suggestion:\s*<em[^>]*>).*?(</em>)", lambda m: m[1] + esc(sample) + m[2], body, count=1, flags=re.S)


def fix_match(body, entries):
    """Ô «Đoán trước» và bảng ôn: nghĩa ghép với cụm mới phải là nghĩa mới, kể cả khi chữ cũ ở đó khác dòng định nghĩa trong mục."""
    new = {e["i"].lower(): e["m"] for e in entries}

    def block(found):
        items, choices = found[1], found[2]
        for key, name in re.findall(r'<li data-key="(\w+)"[^>]*>(.*?)</li>', items, re.S):
            if (meaning := new.get(plain(name))) is not None:
                choices = re.sub(r'(<li data-key="%s"[^>]*>).*?(</li>)' % key, lambda m: m[1] + esc(meaning) + m[2], choices, count=1, flags=re.S)
        return items + choices

    body = re.sub(r"(<ol[^>]*data-match-items.*?</ol>)(\s*<ol[^>]*data-match-choices.*?</ol>)", block, body, flags=re.S)

    def row(found):
        cells = list(re.finditer(r"(<td[^>]*>)((?:(?!</td>).)*)</td>", found[0], re.S))
        out = found[0]
        for name, after in reversed(list(zip(cells, cells[1:]))):
            meaning = new.get(plain(name[2]))
            if meaning is not None and meaning.rstrip(".").lower() not in plain(after[2]):
                out = out[:after.start(2)] + esc(meaning) + out[after.end(2):]
        return out

    return re.sub(r"<tr[^>]*>.*?</tr>", row, body, flags=re.S)


def card(entry):
    return {"id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"limio:english-idioms:{entry['id']}")), "term": entry["i"], "meaning": entry["m"],
            "example": entry["examples"][0], "situation": entry["situation"], "audioUrl": "{{AUD:%s}}" % entry["id"]}


def build(dump, entries, lesson_text, old_names):
    """old_names: {mã cụm cũ: tên cũ}. Chỉ đụng bài đang hiện. Cụm không có trên khoá (Book chưa đăng) nằm trong «absent»."""
    shown = {m["id"] for m in dump["modules"] if not m["isHidden"]}
    lessons = [l for l in dump["lessons"] if l["moduleId"] in shown and not l["isHidden"]]
    bodies = {c["id"]: c["payload"]["html"] for l in lessons for c in l["contentItems"] if c["type"] == "richtext" and not c["isHidden"]}
    changed = dict(bodies)
    changes, cards, absent, touched = [], [], [], {}
    for entry in entries:
        name = old_names[entry["old"]]
        home = None
        for lesson in lessons:
            for item in lesson["contentItems"]:
                if item["id"] in changed and (found := find_section(changed[item["id"]], name)):
                    home = (lesson, item["id"], found)
        if not home:
            absent.append(entry["id"])
            continue
        lesson, item_id, (head, end) = home
        meaning = meaning_in(changed[item_id][head.end():end])
        changed[item_id] = new_section(changed[item_id], head, end, entry)
        changes.append((entry, (name, entry["i"], meaning, entry["m"])))
        cards.append({"lessonId": lesson["id"], "oldTerm": name, "card": card(entry)})
        touched[int(re.match(r"Lesson (\d+)", lesson["title"])[1])] = lesson
    for item_id, body in changed.items():
        for _, swap in changes:
            if any(form in body for form in forms(swap[0])):
                body = rename_html(body, swap)
        changed[item_id] = fix_match(body, [e for e, _ in changes]) if body != bodies[item_id] else body
    descriptions = []
    for n, text in lesson_text.items():
        lesson = touched.get(int(n))
        if not lesson:
            continue
        if text.get("description"):
            descriptions.append({"id": lesson["id"], "description": text["description"]})
        if text.get("summary"):
            item = next(c["id"] for c in lesson["contentItems"] if c["id"] in changed and 'aria-label="Lesson summary"' in changed[c["id"]])
            changed[item] = fix_summary(changed[item], text["summary"])
        if text.get("speak"):
            item = next(c["id"] for c in lesson["contentItems"] if c["id"] in changed and changed[c["id"]].startswith('<h2 id="muc-noi-thu-viet-thu"'))
            changed[item] = fix_speak(changed[item], text["speak"], text["sample"])
    ids = {l["id"] for l in lessons}
    questions = [fixed for quiz in dump["quizzes"] if quiz["lessonId"] in ids and not quiz["isHidden"]
                 for q in quiz["questions"] if (fixed := fix_question(q, changes))]
    return {"content": [{"id": k, "html": v, "was": bodies[k]} for k, v in changed.items() if v != bodies[k]], "questions": questions,
            "lessons": descriptions, "cards": cards, "absent": absent, "replaced": [e["id"] for e, _ in changes]}


def leftovers(patch, dump, old_names):
    """Tên cũ còn sót trong chữ sau khi vá."""
    new = {c["id"]: c["html"] for c in patch["content"]}
    fixed = {q["id"]: q for q in patch["questions"]}
    shown = {m["id"] for m in dump["modules"] if not m["isHidden"]}
    lessons = [l for l in dump["lessons"] if l["moduleId"] in shown and not l["isHidden"]]
    texts = [(l["title"], new.get(c["id"], c["payload"].get("html", ""))) for l in lessons for c in l["contentItems"] if c["type"] == "richtext" and not c["isHidden"]]
    ids = {l["id"]: l["title"] for l in lessons}
    texts += [(ids[z["lessonId"]], json.dumps(fixed.get(q["id"], q), ensure_ascii=False))
              for z in dump["quizzes"] if z["lessonId"] in ids and not z["isHidden"] for q in z["questions"]]
    return sorted({(title, name) for title, text in texts for name in old_names.values() if name.lower() in plain(text)})


def main():
    load = lambda name: json.loads((HERE / name).read_text())
    dump = json.loads(Path(sys.argv[1]).read_text())
    entries = load(sys.argv[3] if len(sys.argv) > 3 else "thay-the.json")
    pool = {x["id"]: x["i"] for x in load("pool.json")}
    old_names = {e["old"]: e.get("oldName") or pool[e["old"]] for e in entries}
    patch = build(dump, entries, load(sys.argv[4] if len(sys.argv) > 4 else "thay-the-bai.json"), old_names)
    Path(sys.argv[2]).write_text(json.dumps(patch, ensure_ascii=False, indent=1))
    print(f"thay {len(patch['replaced'])} cụm · {len(patch['content'])} khối · {len(patch['questions'])} câu hỏi · {len(patch['cards'])} thẻ · {len(patch['lessons'])} mô tả")
    print("không có trên khoá:", ", ".join(patch["absent"]) or "không")
    gone = {e["old"]: old_names[e["old"]] for e in entries if old_names[e["old"]].lower() != e["i"].lower()}
    for title, name in leftovers(patch, dump, gone):
        print("CÒN SÓT:", title, "→", name)


if __name__ == "__main__":
    main()
