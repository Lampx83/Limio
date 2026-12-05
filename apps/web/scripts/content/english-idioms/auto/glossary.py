"""Nghĩa tiếng Việt của từng thành ngữ → đúng định nghĩa tiếng Anh đã có trong dữ liệu khoá (media/combined.json).
Dùng đè lên bản máy dịch: máy hay chép luôn thành ngữ vào nghĩa, làm bài nối cặp lộ đáp án. Hàm thuần."""


def glossary(combined):
    meanings = {}
    for entry in combined.values():
        for it in entry["lesson"]["idioms"]:
            idiom, vi, en = it["i"].strip(), it["v"].strip(), it["m"].strip().rstrip(".")
            if idiom.lower() not in en.lower():
                meanings.setdefault(vi, {})[en] = idiom
    out, used = {}, {}
    for found in meanings.values():
        for en in found:
            used[en] = used.get(en, 0) + 1
    for vi, found in meanings.items():
        if len(found) != 1 or used[next(iter(found))] > 1:
            continue                      # một câu Việt hai nghĩa, hoặc một định nghĩa cho hai câu Việt (đáp án sẽ trùng): để máy dịch
        (en, idiom), = found.items()
        out[vi] = en
        out[f"Đáp án: “{idiom}” — {vi}."] = f"Answer: “{idiom}” — {en}."
        out[f"Dạng đầy đủ: “{idiom}” — {vi}."] = f"Full form: “{idiom}” — {en}."
    return out
