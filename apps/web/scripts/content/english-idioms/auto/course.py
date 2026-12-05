"""Từ bản xuất khoá (export.ts) và bộ nhớ dịch, dựng danh sách thay đổi theo từng đơn vị đăng: mỗi bài (kèm quiz của bài),
quiz cấp khoá, tên module, tên và mô tả khoá. Nội dung đang ẩn không đụng tới. Hàm thuần, không gọi mạng.

  python3 course.py <dump.json> <memory.json> <changes.json> [<videos-vi.json>]
"""
import json
import os
import sys

from glossary import glossary
from segments import apply_field, apply_html, collect_field, collect_html


def fields(dump):
    """Mọi trường chữ đang hiện: (khoá đơn vị, tên đơn vị, bảng, id, trường, giá trị, là html)."""
    lessons = [l for l in dump["lessons"] if not l["isHidden"]]
    quizzes = [q for q in dump["quizzes"] if not q["isHidden"]]
    mis = {m["id"]: m for m in dump["misconceptions"]}

    def quiz_fields(unit, name, quiz):
        yield unit, name, "quiz", quiz["id"], "title", quiz["title"], False
        yield unit, name, "quiz", quiz["id"], "description", quiz.get("description"), False
        for q in quiz["questions"]:
            for field in ("prompt", "explanation", "learningObjective"):
                yield unit, name, "question", q["id"], field, q.get(field), False
            for o in q["options"]:
                yield unit, name, "option", o["id"], "label", o["label"], False
                m = mis.get(o.get("misconceptionId"))
                if m:
                    for field in ("name", "description"):
                        yield unit, name, "misconception", m["id"], field, m[field], False

    for lesson in lessons:
        unit, name = f"lesson:{lesson['id']}", lesson["title"]
        yield unit, name, "lesson", lesson["id"], "title", lesson["title"], False
        yield unit, name, "lesson", lesson["id"], "description", lesson.get("description"), False
        for item in lesson["contentItems"]:
            if item["type"] == "richtext" and not item["isHidden"]:
                yield unit, name, "contentItem", item["id"], "html", item["payload"].get("html"), True
        for quiz in quizzes:
            if quiz["lessonId"] == lesson["id"]:
                yield from quiz_fields(unit, name, quiz)
    for quiz in quizzes:
        if not quiz["lessonId"]:
            yield from quiz_fields(f"quiz:{quiz['id']}", quiz["title"], quiz)
    for m in dump["modules"]:
        yield f"module:{m['id']}", m["title"], "module", m["id"], "title", m["title"], False
    course = dump["course"]
    for field in ("title", "description"):
        yield f"course:{course['id']}", course["title"], "course", course["id"], field, course[field], False


def sources(dump):
    """Các chuỗi cần máy dịch, theo thứ tự xuất hiện trong khoá, không trùng."""
    found = {}
    for *_, value, is_html in fields(dump):
        if value:
            found.update(dict.fromkeys(collect_html(value) if is_html else collect_field(value)))
    return list(found)


def videos_vi(dump):
    """Số video đang hiện còn phụ đề tiếng Việt (video giải thích cũ, chưa dựng lại bằng tiếng Anh)."""
    return sum(i["type"] == "video" and not i["isHidden"] and i["payload"].get("captionLang") == "vi"
               for l in dump["lessons"] if not l["isHidden"] for i in l["contentItems"])


def duplicate_answers(dump, translated):
    """Câu hỏi nào có hai đáp án vốn khác nhau nhưng dịch xong lại giống nhau."""
    for quiz in dump["quizzes"]:
        for q in quiz["questions"]:
            seen = {}
            for o in q["options"]:
                new = translated.get(("option", o["id"]), o["label"]).strip().lower()
                if new in seen and seen[new] != o["label"].strip().lower():
                    yield q["id"], new
                seen[new] = o["label"].strip().lower()


def revealing_pairs(dump, translated):
    """Câu nối cặp nào có ô nghĩa chứa luôn thành ngữ của chính cặp đó."""
    for quiz in dump["quizzes"]:
        for q in quiz["questions"]:
            sides = {}
            for o in q["options"]:
                extra = o.get("extra") or {}
                if extra.get("pairKey"):
                    sides.setdefault(extra["pairKey"], {})[extra.get("side")] = translated.get(("option", o["id"]), o["label"]).strip().lower()
            for pair in sides.values():
                if pair.get("left") and pair["left"] in pair.get("right", ""):
                    yield q["id"], pair["left"]


def units(dump, tm):
    out, translated = {}, {}
    for unit, name, table, id_, field, value, is_html in fields(dump):
        if not value:
            continue
        new, missing = (apply_html if is_html else apply_field)(value, tm)
        if new == value and not missing:
            continue
        u = out.setdefault(unit, {"key": unit, "name": name, "changes": [], "missing": [], "problem": "", "options": []})
        u["missing"] += [s for s in missing if s not in u["missing"]]
        if table == "option":
            translated[(table, id_)] = new
            u["options"].append(id_)
        if not any(c["table"] == table and c["id"] == id_ and c["field"] == field for c in u["changes"]):
            u["changes"].append({"table": table, "id": id_, "field": field, "from": value, "to": new})
    owner = {o["id"]: q["id"] for quiz in dump["quizzes"] for q in quiz["questions"] for o in q["options"]}
    clashes = {q: f"đáp án trùng nhau sau khi dịch ở câu {q}: «{a}»" for q, a in duplicate_answers(dump, translated)}
    clashes.update({q: f"nghĩa chứa luôn thành ngữ, lộ đáp án, ở câu {q}: «{a}»" for q, a in revealing_pairs(dump, translated)})
    for u in out.values():
        bad = sorted({owner[o] for o in u.pop("options") if owner[o] in clashes})
        if bad:
            u["problem"] = clashes[bad[0]]
        u["ready"] = not u["missing"] and not u["problem"]
    return list(out.values())


if __name__ == "__main__":
    dump = json.load(open(sys.argv[1], encoding="utf-8"))
    tm = json.load(open(sys.argv[2], encoding="utf-8"))
    here = os.path.dirname(os.path.abspath(__file__))
    combined = os.path.join(here, "..", "media", "combined.json")
    if os.path.exists(combined):
        tm.update(glossary(json.load(open(combined, encoding="utf-8"))))
    overrides = os.path.join(here, "overrides.json")      # câu sửa tay, thắng mọi nguồn khác
    if os.path.exists(overrides):
        tm.update(json.load(open(overrides, encoding="utf-8")))
    result = units(dump, tm)
    json.dump(result, open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False)
    if len(sys.argv) > 4:
        json.dump(videos_vi(dump), open(sys.argv[4], "w"))
    print(f"{len(result)} đơn vị còn tiếng Việt, {sum(u['ready'] for u in result)} đã đủ bản dịch, {sum(bool(u['problem']) for u in result)} vướng đáp án trùng")
