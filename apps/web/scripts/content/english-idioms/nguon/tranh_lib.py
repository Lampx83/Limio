"""Phần thuần của tranh.py: tên tệp, luật đề tranh, lời nhắc Qwen, chọn thành ngữ cần tranh (có test)."""
import re

FIRST_LESSON = 6                                   # Lesson 1–5 (Book 1) đã có tranh sách lật làm tay
MIN_WORDS, MAX_WORDS = 14, 60
TEXTY = re.compile(r"\b(text|texts|letter|letters|word|words|sign|signs|signboard|caption|label|labels|writing|written|lettering|logo|banner|poster|newspaper headline|headline|title|number|numbers|speech bubble|receipt|receipts|document|documents|menu|ticket|tickets|diary|manuscript|handwritten|handwriting|inscription|newspaper|newspapers|calendar|certificate|scroll)\b", re.I)
KID = re.compile(r"\b(child|children|kid|kids|boy|girl|toddler|baby|infant|schoolchild|schoolchildren|pupil|pupils)\b", re.I)
DANGER = re.compile(r"\b(fire|flame|flames|oven|stove|knife|knives|cliff|climb|climbs|climbing|river|sea|ocean|lake|pond|drown|traffic|road|ladder|roof|ice|thin ice|bridge|edge|hot|boiling|storm|cart|horse|horses|machine|tool|saw|axe|blade)\b", re.I)


def key(idiom):
    return idiom.lower().replace("’", "'").replace("‘", "'").strip()


def slug(lesson, idiom):
    return f"{lesson:03d}-" + re.sub(r"[^a-z0-9]+", "-", key(idiom).replace("'", "")).strip("-")


STYLE_LEAD = re.compile(r"^\s*(a|an|the)?\s*(calm\s+|simple\s+|friendly\s+|loose\s+)*(hand[- ]drawn\s+|hand[- ]painted\s+)?(ink\s*(and|&)\s*water\s?colou?r|water\s?colou?r\s*(and|&)\s*ink|ink|water\s?colou?r)\s+(illustration|scene|painting|drawing|sketch|image|picture)\s*(of|showing|:|,|-)?\s*", re.I)


def clean_scene(scene):
    """Bỏ lời mở đầu «A hand-drawn ink and watercolour illustration of» (kiểu tranh đã thêm ở sau), viết hoa lại chữ đầu."""
    out = STYLE_LEAD.sub("", scene.strip()).strip()
    return out[:1].upper() + out[1:] if out else out


def scene_problems(scene):
    """Lý do một đề tranh không dùng được; [] nếu dùng được. Đề phải là một câu mô tả cảnh, không chữ, không trẻ em gần chỗ nguy hiểm."""
    if not scene or not scene.strip() or scene.lstrip().startswith(("{", "[")):
        return ["no scene text"]
    out = []
    n = len(scene.split())
    if n < MIN_WORDS or n > MAX_WORDS:
        out.append(f"the scene has {n} words; write {MIN_WORDS} to {MAX_WORDS}")
    if TEXTY.search(scene):
        out.append("the scene mentions text, letters, signs, labels or numbers; nothing written may appear in the picture")
    if KID.search(scene) and DANGER.search(scene):
        out.append("a child must not be shown near anything dangerous (fire, oven, knife, water, height, road, ice, animals, tools); use an adult or a safe, calm scene")
    return out


def scene_prompt(idiom, meaning, origin, faults=None):
    text = "\n".join(origin["paragraphs"])
    if origin["kind"] == "history":
        job = ("This page tells where or when the phrase came from. Draw ONE moment that the text itself states (an object, an activity, a place, a period). "
               "Show ONLY what the text says: do not add people, events or details it does not mention; if it names a person, draw an unnamed person in clothes of that time. "
               "If the text says the origin is uncertain, draw the plain everyday thing the old words talk about.")
    else:
        job = ("This page explains the picture the words make in the reader's mind. Draw that literal picture of the words (not the abstract meaning): "
               "one clear everyday scene with the real objects the words name.")
    notes = ("\n\nYour last picture was rejected for these faults, so make a clearly different scene that avoids them:\n- " + "\n- ".join(faults)) if faults else ""
    return (f"Write ONE image prompt (English, {MIN_WORDS + 6} to 45 words) for a hand-drawn ink and watercolour illustration that will sit above this short page "
            f"about the idiom «{idiom}» (meaning: {meaning}).\n\nPAGE:\n{origin['title']}\n{text}\n\n{job}\n"
            "Rules: one main subject plus at most two small props; real, believable, everyday scene (no fantasy, no talking animals, no giant objects); "
            "calm and friendly; no text, letters, numbers, signs, labels or speech bubbles; never show a child in or near anything dangerous; nothing violent or sexual; "
            "no real person's face or name.\n"
            f"Output only the prompt text, one line, no quotes.{notes}")


def items(idioms, data):
    """Thành ngữ cần tranh: từ Lesson 6 và có trang nguồn gốc. [{slug, lesson, idiom, meaning, origin}]"""
    out = []
    for lesson, idiom, meaning in idioms:
        entry = data.get(key(idiom)) or {}
        if lesson >= FIRST_LESSON and entry.get("origin"):
            out.append({"slug": slug(lesson, idiom), "lesson": lesson, "idiom": idiom, "meaning": meaning, "key": key(idiom), "origin": entry["origin"]})
    return out


FATAL_TYPES = ("body", "text")


def fatal(faults):
    """Lỗi làm hỏng tranh đặt trên hộp: sai cơ thể (thừa/thiếu tay, chân) và chữ vẽ vào hình. Lỗi «logic»/«objects»/«fantasy» của máy soát bỏ qua:
    tranh này vẽ hình ảnh trong chữ chứ không phải cảnh có nhân quả, máy khắt khe đã loại cả 14/14 tranh đầu (16/12/2026)."""
    return [f for f in faults if f.get("type") in FATAL_TYPES]
