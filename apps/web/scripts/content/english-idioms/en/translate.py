"""Dựng bản tiếng Anh 100% của bài mở đầu và Bài 1 từ nội dung đang chạy (thầy, 04/12/2026: khoá sẽ có người học quốc tế).

  python3 translate.py <dump.json xuất từ DB> <thư mục ra>

Chỉ thay chữ: ảnh, video, audio, data-watch-key, data-match, id mục và mã câu hỏi giữ nguyên. Mỗi chuỗi cần thay phải có
trong nội dung gốc, thiếu là dừng; còn sót chữ tiếng Việt cũng dừng. Ra: <ra>/en.json cho apply-en.ts.
Video, phụ đề, ảnh bìa mới để chỗ trống {{...}}, apply-en.ts tải tệp lên rồi điền.
"""
import json
import os
import re
import sys

import text_en

VIET = re.compile("[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]", re.I)
# tên riêng, từ mượn hợp lệ trong tiếng Anh
ALLOWED = ("café",)


def leftovers(value):
    """Những đoạn còn chữ tiếng Việt (bỏ qua thuộc tính id/href vì đó là mã mục, không hiện cho người đọc)."""
    text = re.sub(r'\s(?:id|href)="#?muc-[^"]*"', "", value)
    for word in ALLOWED:
        text = text.replace(word, "")
    return [text[max(0, m.start() - 40): m.end() + 40] for m in VIET.finditer(text)]


def swap(html, pairs, where):
    """Thay lần lượt từng (cũ, mới); cũ dài thay trước để không bị cụm ngắn cắt vụn."""
    for old, new in sorted(pairs, key=lambda p: -len(p[0])):
        if old not in html:
            raise SystemExit(f"{where}: không còn đoạn «{old[:70]}»")
        html = html.replace(old, new)
    return html


def media(html, where):
    """Đổi video, phụ đề, ảnh bìa của bốn phim thành ngữ sang chỗ trống để điền tệp tiếng Anh."""
    for key in ("bai001a", "bai001b", "bai001c", "bai001d"):
        block = re.search(r'<video [^>]*data-watch-key="%s"[\s\S]*?</video>' % key, html)
        if not block:
            raise SystemExit(f"{where}: không thấy video {key}")
        new = block.group(0)
        for pattern, slot in ((r'(\sposter=")[^"]+', "poster"), (r'(\ssrc=")[^"]+(?=" style)', "video"), (r'(<track [^>]*src=")[^"]+', "vtt")):
            new, n = re.subn(pattern, r"\g<1>{{%s:%s}}" % (slot, key), new, count=1)
            if n != 1:
                raise SystemExit(f"{where}: video {key} thiếu {slot}")
        html = html.replace(block.group(0), new)
    return html


def build(dump):
    lessons = {x["id"]: x for x in dump["lessons"]}
    out = {"lessons": [], "quizzes": [], "misconceptions": text_en.MISCONCEPTIONS}
    for lesson_id, spec in text_en.LESSONS.items():
        source = lessons[lesson_id]
        items = {i["id"][:8]: i for i in source["items"]}      # text_en khai mục theo 8 ký tự đầu của id
        changed = []
        for item_id, pairs in spec["html"].items():
            where = f"{spec['title']} / {item_id[:8]}"
            html = swap(items[item_id]["payload"]["html"], pairs, where)
            if 'data-watch-key="bai001a"' in html:
                html = media(html, where)
            left = leftovers(html)
            if left:
                raise SystemExit(f"{where}: còn tiếng Việt: {left[:5]}")
            changed.append({"id": items[item_id]["id"], "from": items[item_id]["payload"]["html"], "payload": {**items[item_id]["payload"], "html": html}})
        for item_id, payload in spec.get("videos", {}).items():
            changed.append({"id": items[item_id]["id"], "from": items[item_id]["payload"]["url"], "payload": {**items[item_id]["payload"], **payload}})
        out["lessons"].append({"id": lesson_id, "fromTitle": source["title"], "title": spec["title"], "description": spec["description"], "items": changed})
        for quiz in source["quizzes"] or []:
            if quiz["id"] in text_en.QUIZZES:
                out["quizzes"].append(translate_quiz(quiz, text_en.QUIZZES[quiz["id"]]))
    visible = json.dumps({"l": [[x["title"], x["description"]] for x in out["lessons"]], "q": [[q["title"], [[x["prompt"], x["explanation"], [o["label"] for o in x["options"]]] for x in q["questions"]]] for q in out["quizzes"]], "m": out["misconceptions"]}, ensure_ascii=False)
    if leftovers(visible):
        raise SystemExit(f"tên bài hoặc quiz còn tiếng Việt: {leftovers(visible)[:5]}")
    return out


def translate_quiz(quiz, spec):
    questions = []
    for q in quiz["questions"]:
        key = q["extra"]["manifestKey"]
        new = spec["questions"][key]
        prompt = new["prompt"]
        if "<img" in q["prompt"]:
            image = re.search(r'<img [^>]*>', q["prompt"]).group(0).replace('alt="Tranh gợi ý"', 'alt="Picture clue"')
            prompt = f"<p>{prompt}</p><p>{image}</p>"
        options = []
        for o in q["options"]:
            if o["label"] in new.get("options", {}):
                options.append({"id": o["id"], "from": o["label"], "label": new["options"][o["label"]]})
        if len(options) != len(new.get("options", {})):
            raise SystemExit(f"câu {key}: lựa chọn cần đổi không khớp")
        questions.append({"id": q["id"], "key": key, "fromPrompt": q["prompt"], "prompt": prompt, "explanation": new["explanation"], "options": options})
    if len(questions) != len(spec["questions"]):
        raise SystemExit(f"quiz {quiz['id']}: số câu không khớp")
    return {"id": quiz["id"], "title": spec["title"], "questions": questions}


if __name__ == "__main__":
    dump_path, out_dir = sys.argv[1:3]
    with open(dump_path, encoding="utf-8") as f:
        result = build(json.load(f))
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "en.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    print("viết", os.path.join(out_dir, "en.json"), "—", len(result["lessons"]), "bài,", sum(len(q["questions"]) for q in result["quizzes"]), "câu")
