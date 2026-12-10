"""Thay một số thành ngữ trên khoá đang chạy bằng cụm khác, sửa tại chỗ (giữ mã bài, mã câu hỏi và lượt làm cũ). Hàm thuần.

    python3 thay_cum.py <dump.json> patch.json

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


def new_section(body, head, end, entry):
    """Cả mục viết lại; giữ đúng khung ảnh và trình phát tiếng của mục cũ, chỉ đổi tệp."""
    old = body[head.end():end]
    figure = re.search(r"<figure\b.*?</figure>", old, re.S)
    sound = re.search(r"<p\b[^>]*>\s*<audio\b.*?</audio>\s*</p>", old, re.S)
    if not figure or not sound:
        raise ValueError(f"mục «{plain(head[3])}» thiếu ảnh hoặc tiếng")
    picture = re.sub(r"<figcaption\b.*?</figcaption>", "", figure[0], flags=re.S)
    picture = re.sub(r'\bsrc="[^"]*"', 'src="{{IMG:%s}}"' % entry["id"], picture)
    picture = re.sub(r'\balt="[^"]*"', lambda _: f'alt="{html.escape(entry["i"])}"', picture)
    audio = re.sub(r'\bsrc="[^"]*"', 'src="{{AUD:%s}}"' % entry["id"], sound[0])
    text = add_example(new_block(entry["i"], entry["m"], entry)["html"], entry["third"])
    title = f'<h3 id="muc-{head[1]}-{slug(entry["i"])}"{head[2]}>{head[1]}. {esc(entry["i"])}</h3>'
    return body[:head.start()] + title + picture + audio + text + body[end:]


def forms(text):
    seen = []
    for cased in (text, text[:1].upper() + text[1:]):
        for form in (cased, esc(cased), html.escape(cased), esc(cased).replace("'", "&#39;")):
            if form not in seen:
                seen.append(form)
    return seen


def rename_html(body, swap):
    """Đổi tên và nghĩa ở những chỗ khác trong trang (mục tiêu, đoán trước, bảng ôn). Nghĩa chỉ đổi khi đứng trọn một ô."""
    old_name, new_name, old_meaning, new_meaning = swap
    for form in forms(old_meaning):
        body = re.sub(r"(>)" + re.escape(form) + r"(\.?<)", lambda m: m[1] + esc(new_meaning) + m[2], body)
    body = body.replace(f"-{slug(old_name)}\"", f"-{slug(new_name)}\"")
    for form in forms(old_name):
        capital = form[:1].isupper() and not old_name[:1].isupper()
        body = body.replace(form, esc(new_name[:1].upper() + new_name[1:] if capital else new_name))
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
        return bool(quoted)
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
        pattern = re.compile(re.escape(old_name), re.I)
        prompt = pattern.sub(new_name, prompt)
        explanation = pattern.sub(new_name, explanation) if explanation else explanation
    options = [option(o, rename_label(o["label"], swaps), o["isCorrect"], o.get("misconceptionId")) for o in question["options"]]
    same = prompt == question["prompt"] and explanation == question.get("explanation") and all(a["label"] == b["label"] for a, b in zip(options, question["options"]))
    return None if same else {"id": question["id"], "prompt": prompt, "explanation": explanation, "options": options}


def fix_summary(body, points):
    rows = iter(points)
    return re.sub(r"(<li[^>]*>).*?(</li>)", lambda m: m[1] + esc(next(rows)) + m[2], body, flags=re.S)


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
        changed[item_id] = body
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
    entries = load("thay-the.json")
    pool = {x["id"]: x["i"] for x in load("pool.json")}
    old_names = {e["old"]: pool.get(e["old"], e.get("oldName")) for e in entries}
    patch = build(dump, entries, load("thay-the-bai.json"), old_names)
    Path(sys.argv[2]).write_text(json.dumps(patch, ensure_ascii=False, indent=1))
    print(f"thay {len(patch['replaced'])} cụm · {len(patch['content'])} khối · {len(patch['questions'])} câu hỏi · {len(patch['cards'])} thẻ · {len(patch['lessons'])} mô tả")
    print("không có trên khoá:", ", ".join(patch["absent"]) or "không")
    for title, name in leftovers(patch, dump, old_names):
        print("CÒN SÓT:", title, "→", name)


if __name__ == "__main__":
    main()
