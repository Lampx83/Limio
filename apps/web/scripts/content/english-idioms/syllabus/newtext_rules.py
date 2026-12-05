"""Chữ mới (cụm chưa có khối trên khoá, mô tả và tổng kết từng bài) phải đủ, tiếng Anh, và không làm lộ đáp án."""
import re

VIET = re.compile(r"[ăâđêôơưàảãạằắẳẵặầấẩẫậèẻẽẹềếểễệìỉĩịòỏõọồốổỗộờớởỡợùủũụừứửữựỳỷỹỵ]", re.I)
STOP = {"one's", "someone", "someone's", "something", "oneself"}


def core(idiom):
    words = re.findall(r"[a-z']+", idiom.lower())
    long = [w for w in words if len(w) > 3 and w not in STOP]
    return long or [w for w in words if w not in STOP]


def uses(idiom, text):
    return any(w[:4] in text.lower() for w in core(idiom))


def words(text):
    return len(text.split())


def texts(value):
    return [value] if isinstance(value, str) else [t for v in value for t in texts(v)] if isinstance(value, list) else []


def idiom_problems(idiom, block):
    need = ("register", "examples", "tipKind", "tip", "situation", "sentence", "isCorrect", "why", "gap", "gapAnswers")
    missing = [k for k in need if k not in block or block[k] in ("", [], None)]
    if missing:
        return [f"thiếu {', '.join(missing)}"]
    out = []
    if any(VIET.search(t) for v in block.values() for t in texts(v)):
        out.append("còn chữ tiếng Việt")
    if len(block["examples"]) != 2 or not all(uses(idiom, e) for e in block["examples"]):
        out.append("cần đúng 2 ví dụ có dùng thành ngữ")
    if block["tipKind"] not in ("tip", "trap"):
        out.append("tipKind phải là tip hoặc trap")
    if not 8 <= words(block["tip"]) <= 60:
        out.append("mẹo nhớ dài 8–60 từ")
    if not 12 <= words(block["situation"]) <= 45:
        out.append("tình huống dài 12–45 từ")
    given = [w for w in core(idiom) if len(w) > 4 and re.search(r"\b" + re.escape(w[:5]), block["situation"].lower())]
    if given:
        out.append(f"tình huống lộ đáp án ({given[0]})")
    if not isinstance(block["isCorrect"], bool) or not uses(idiom, block["sentence"]):
        out.append("câu đúng/sai phải dùng thành ngữ và có isCorrect")
    if block["gap"].count("____") != 1:
        out.append("câu điền cần đúng một ____")
    mine = re.findall(r"[a-z']+", idiom.lower())
    if re.findall(r"[a-z']+", block["gap"].replace("____", str(block["gapAnswers"][0])).lower()) != mine:
        out.append("điền đáp án vào câu điền phải ra đúng thành ngữ")
    if any("'" in a or "’" in a or a.lower() not in mine for a in block["gapAnswers"]):
        out.append("đáp án điền phải là một từ của thành ngữ, không có dấu nháy")
    return out


def tidy_lesson(text):
    """Qwen hay viết hai ý tổng kết thành một đoạn: tách theo dấu hết câu, chỉ khi ra đúng hai câu."""
    if isinstance(text, dict) and isinstance(text.get("summary"), str):
        two = [s for s in re.split(r"(?<=[.!?])\s+", text["summary"].strip()) if s]
        if len(two) == 2:
            return {**text, "summary": two}
    return text


def lesson_problems(text):
    need = ("description", "summary", "speak", "sample")
    if any(not text.get(k) for k in need):
        return ["thiếu mô tả, tổng kết, đề nói hoặc câu mẫu"]
    out = []
    if any(VIET.search(t) for v in text.values() for t in texts(v)):
        out.append("còn chữ tiếng Việt")
    if not 8 <= words(text["description"]) <= 35 or re.search(r"\bfour\b", text["description"], re.I):
        out.append("mô tả dài 8–35 từ, không nói «four»")
    if len(text["summary"]) != 2 or not all(5 <= words(s) <= 45 for s in text["summary"]):
        out.append("tổng kết cần 2 ý, mỗi ý 5–45 từ")
    if not 6 <= words(text["speak"]) <= 45 or not 8 <= words(text["sample"]) <= 60:
        out.append("đề nói 6–45 từ, câu mẫu 8–60 từ")
    return out
