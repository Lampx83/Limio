"""Tách bản xuất khoá (auto/export.ts) thành một khối cho mỗi thành ngữ: mục trong bài và ba câu hỏi của nó.

Mã cụm l{n}-{k} = bài chủ đề «Lesson n ·», mục thứ k. Khối đi nguyên sang bài mới nên ảnh, âm thanh, phim, hộp nguồn gốc giữ đúng chủ.
"""
import html
import re

LESSON = re.compile(r"Lesson (\d+) ·")
HEADING = re.compile(r'<h3 id="muc-(\d)-[^"]*"[^>]*>\d\.\s*(.*?)</h3>', re.S)


def plain(text):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", text)).replace("’", "'").lower().split())


def sections(body):
    """{k: (tên, html của mục)}; mục cuối dừng trước tiêu đề h2 kế tiếp."""
    heads = list(HEADING.finditer(body))
    out = {}
    for n, head in enumerate(heads):
        end = heads[n + 1].start() if n + 1 < len(heads) else len(body)
        out[int(head[1])] = (html.unescape(re.sub(r"<[^>]+>", "", head[2])).strip(), body[head.end():end].split("<h2 ")[0])
    return out


def spec(question, codes):
    """Câu hỏi trong bản xuất → dạng QuestionSpec của packages/core-lms/scripts/import-course.ts."""
    options = sorted(question["options"], key=lambda o: o["orderIndex"])
    out = {"key": question["extra"]["manifestKey"], "type": question["type"], "prompt": question["prompt"], "explanation": question["explanation"]}
    if question["type"] == "fill_in":
        out["answers"] = [o["label"] for o in options if o["isCorrect"]]
    else:
        out["options"] = [{"label": o["label"], "isCorrect": o["isCorrect"],
                           **({"misconception": codes[o["misconceptionId"]]} if o.get("misconceptionId") else {})} for o in options]
    return out


def meanings(matching):
    sides = {}
    for o in matching["options"]:
        sides.setdefault(o["extra"]["pairKey"], {})[o["extra"]["side"]] = o["label"]
    return {plain(p["left"]): p["right"] for p in sides.values()}


def harvest(dump, pool, where=None):
    """→ ({mã cụm: khối}, [mã cụm không có bài đang chạy]). Mục mang tên khác với kho thì dừng.

    `where` = {mã cụm: (số bài, mục)} theo đề cương đang chạy; bỏ trống thì đọc theo mã cụm l{n}-{k} (khoá 4 cụm cũ)."""
    codes = {m["id"]: m["code"] for m in dump["misconceptions"]}
    lessons = {int(LESSON.match(l["title"])[1]): l for l in dump["lessons"] if not l["isHidden"] and LESSON.match(l["title"])}
    quizzes = {}
    for quiz in dump["quizzes"]:
        if not quiz["isHidden"] and quiz["lessonId"]:
            quizzes.setdefault(quiz["lessonId"], []).extend(quiz["questions"])
    blocks, missing, errors, cache = {}, [], [], {}
    for item in pool:
        if where is None:
            found = re.fullmatch(r"l(\d+)-(\d)", item["id"])
            at = (int(found[1]), int(found[2])) if found else None
        else:
            at = where.get(item["id"])
        lesson = lessons.get(at[0]) if at else None
        if not lesson:
            missing.append(item["id"])
            continue
        n, k = at
        if n not in cache:
            bodies = [c["payload"]["html"] for c in lesson["contentItems"]
                      if c["type"] == "richtext" and not c["isHidden"] and "muc-bon-thanh-ngu" in c["payload"]["html"]]
            questions = {}
            for q in quizzes.get(lesson["id"], []):
                key = re.fullmatch(r"[a-z]+0*\d+-(match|[stpg]\d)", (q.get("extra") or {}).get("manifestKey", ""))
                if key:
                    questions[key[1]] = q
            cache[n] = (sections(bodies[0]) if len(bodies) == 1 else {}, questions)
        parts, questions = cache[n]
        check = questions.get(f"p{k}") or questions.get(f"t{k}")
        if k not in parts or plain(parts[k][0]) != plain(item["i"]):
            errors.append(f"{item['id']}: kho ghi «{item['i']}», bài ghi «{parts.get(k, ('không có mục',))[0]}»")
            continue
        name, body = parts[k]
        meaning = meanings(questions["match"]).get(plain(name)) if "match" in questions else None
        if not (meaning and check and f"s{k}" in questions and f"g{k}" in questions):
            errors.append(f"{item['id']}: thiếu nghĩa hoặc câu hỏi")
            continue
        blocks[item["id"]] = {"name": name, "html": body, "meaning": meaning, "situation": spec(questions[f"s{k}"], codes),
                              "check": spec(check, codes), "gap": spec(questions[f"g{k}"], codes)}
    if errors:
        raise ValueError("không tách được:\n" + "\n".join(errors))
    return blocks, missing
