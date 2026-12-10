"""Sửa riêng chỗ trượt luật của một kịch bản thay vì bắt Qwen viết lại cả bài, và nói bằng tiếng Việt vì sao kịch bản còn trượt
(thầy 10/12/2026: «sao lại dừng?», «khi dừng nó phải có lý do»). Luật giữ nguyên: câu mới vẫn phải qua `rules`.
"""
import collections
import re

import book_rules

SPEECH = r"(?:say|shout|yell|whisper|ask|think|exclaim|cheer|call|reply|answer)(?:s|ed|ing)?"
QUOTED = r"(?:\"[^\"]*\"|“[^”]*”|(?<![A-Za-z}])'[^']*?'(?![A-Za-z]))"
# (dấu hiệu trong lỗi, cách nói cho người đọc); lỗi đầu tiên của mỗi kịch bản quyết định nó vào nhóm nào
KINDS = (
    (r"câu thoại phải 2–\d+ từ", "câu thoại dài quá số từ cho phép"),
    (r"two scenes say the same", "hai cảnh nói trùng một câu"),
    (r"chữ lõi", "cảnh giải nghĩa lại dùng chính thành ngữ"),
    (r"nguyên hl|phải dùng thành ngữ|use the whole idiom|^hl ", "câu thoại không nói đúng thành ngữ"),
    (r"từ cấm", "lời tả cảnh có chữ trong hình hoặc người ngoài dàn"),
    (r"not suitable", "cảnh không hợp trẻ em"),
    (r"not valid JSON", "Qwen trả lời sai định dạng"),
)


def span_of(idiom, line):
    """Đoạn của câu thoại chính là thành ngữ (đã chia động từ); câu không nói đủ thành ngữ thì None."""
    content = book_rules.content_words(idiom)
    tokens = [(m.start(), m.end(), m.group(0).lower()) for m in re.finditer(r"[A-Za-z'’]+", line)]
    if not content or not all(book_rules._has(w, [t[2] for t in tokens]) for w in content):
        return None
    hits = [t for t in tokens if any(book_rules._has(w, [t[2]]) for w in content)]
    return line[hits[0][0]:hits[-1][1]]


def strip_quotes(text):
    """Dấu ngoặc kép trong lời tả hình làm máy vẽ chèn chữ: bỏ hẳn lời nói trong ngoặc, còn tên đồ vật thì chỉ bỏ dấu."""
    text = re.sub(rf"(\b{SPEECH})\b,?:?\s*{QUOTED}", r"\1", text, flags=re.I)
    text = re.sub(QUOTED, lambda m: m.group(0)[1:-1], text)
    return re.sub(r"\s{2,}", " ", text).strip()


def target(problem, lines):
    """(số thứ tự cảnh từ 0, ô) mà một lỗi chỉ tới; lỗi không gắn với ô nào thì None."""
    if problem.startswith("two scenes say the same"):
        seen = set()
        for i, line in enumerate(lines):
            key = " ".join(book_rules._words(line))
            if key in seen:
                return i, "line"
            seen.add(key)
        return None
    m = re.match(r"cảnh (\d) (action|before|after): ", problem) or re.match(r"cảnh (\d): thiếu (action|before|after)", problem)
    if m:
        return int(m[1]) - 1, m[2]
    m = re.match(r"(cảnh|line) (\d)\b", problem)
    if m and (m[1] == "line" or "câu thoại" in problem or "chữ lõi" in problem):
        return int(m[2]) - 1, "line"
    return None


def options(answer):
    """Các phương án Qwen đưa, mỗi dòng một cái, bỏ số thứ tự và ngoặc bao ngoài."""
    out = []
    for raw in answer.splitlines():
        t = re.sub(r"^\s*(?:\d+[.)]|[-*•])\s*", "", raw).strip()
        t = re.sub(r"^[\"“«]+|[\"”»]+$", "", t).strip()
        if t and not t.endswith(":"):
            out.append(t)
    return out


def prompt_for(film, idiom, meaning, i, key, problems):
    shots = film["shots"]
    notes = "\n- ".join(problems)
    if key != "line":
        who = "{A}, {B} and {C}" if i == 3 else "{A} and {B}"
        return (f"This is part of the description of one still picture in a children's cartoon: «{shots[i].get(key, '')}»\n"
                f"It has these problems:\n- {notes}\n"
                f"Rewrite it as one short sentence. The only people are {who}: write them exactly like that, never by name, and mention no other person. "
                "No writing, signs, letters, numbers, clocks, screens, menus or quotation marks. Nothing dangerous.\n"
                "Give 4 different options, one per line, nothing else.")
    said = "\n".join(f"{n + 1}. {s.get('line', '')}" for n, s in enumerate(shots))
    use = f"It uses the whole idiom «{idiom}» naturally inside a longer or shorter sentence (tense and pronoun may change)."
    need = (f"It must say the idiom «{idiom}» as one piece.",
            f"It explains the meaning in plain everyday words and must NOT contain «{film.get('core', '')}».", use, use)[i]
    return (f"A children's video teaches the English idiom «{idiom}» (meaning: {meaning}). The four spoken lines are:\n{said}\n"
            f"In scene {i + 1} the picture shows: {shots[i].get('action', '')}\n"
            f"Rewrite ONLY line {i + 1}. {need} Use 2 to {book_rules.max_words(idiom)} words and count them. "
            "It must be different from the other three lines (change the beginning or who it is said to). Natural American English a child can follow. "
            "Never say «one's» or «someone's».\n"
            f"Problems with the current line:\n- {notes}\n"
            "Give 6 different options, one per line, nothing else.")


def fix(chat, film, idiom, meaning, rules, rounds=4):
    """Sửa từng ô bị lỗi: Qwen đưa vài phương án, lấy phương án đầu tiên qua luật. Trả (kịch bản, lỗi còn lại)."""
    for shot in film.get("shots", []):
        for key in ("action", "before", "after"):
            if isinstance(shot.get(key), str):
                shot[key] = strip_quotes(shot[key])
    lines = lambda: [str(s.get("line", "")) for s in film["shots"]]
    bad = rules(film)
    for turn in range(rounds):
        spots = list(dict.fromkeys(t for t in (target(p, lines()) for p in bad) if t))
        if not spots:
            break
        for spot in spots:
            current = rules(film)
            mine = [p for p in current if target(p, lines()) == spot]
            if not mine:
                continue
            i, key = spot
            old = film["shots"][i].get(key, "")
            for candidate in options(chat(prompt_for(film, idiom, meaning, i, key, mine), temperature=0.8 + 0.05 * turn, max_tokens=500)):
                film["shots"][i][key] = candidate
                now = rules(film)
                if len(now) < len(current) and not any(target(p, lines()) == spot for p in now):
                    break
            else:
                film["shots"][i][key] = old
        bad = rules(film)
        if not bad:
            break
    return film, bad


def summary(failed):
    """{mã phim: [lỗi]} → một câu tiếng Việt nói còn bao nhiêu kịch bản trượt và vì sao."""
    count = collections.Counter(next((label for pattern, label in KINDS if re.search(pattern, probs[0])), "lỗi khác")
                                for probs in failed.values() if probs)
    if not count:
        return ""
    return f"{sum(count.values())} kịch bản chưa đạt: " + ", ".join(f"{label} ({n})" for label, n in count.most_common(4))
