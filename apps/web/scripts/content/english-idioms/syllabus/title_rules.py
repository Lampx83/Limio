"""Tên bài của đề cương mới phải cụ thể, ngắn, không lặp khuôn, không ghép chữ từ chính các thành ngữ của bài."""
import re
from collections import Counter

FILLER = re.compile(r"\b(idioms?|lessons?|phrases?|master(ing)?|managing|navigating|fixing|guide|daily)\b|\d", re.I)
SMALL = {"a", "an", "the", "and", "or", "of", "to", "in", "on", "with", "for", "your", "when", "how", "at", "by", "as", "is",
         "it", "you", "after", "before", "around", "from", "into", "up", "out", "down", "over", "under", "off", "not", "no",
         "one", "one's", "someone", "someone's", "something", "be", "have", "get", "who", "that", "this", "my"}
#: một từ hình ảnh được quay lại trong tối đa chừng này tên bài
REPEAT = 3


def words(title):
    return re.findall(r"[a-z']+", title.lower())


LOWER = {"a", "an", "the", "and", "or", "of", "to", "in", "on", "with", "for", "at", "by", "as", "from"}


def title_case(title):
    parts = title.split()
    return " ".join(w.lower() if 0 < k < len(parts) - 1 and w.lower() in LOWER else w[:1].upper() + w[1:] for k, w in enumerate(parts))


def stem(word):
    if word.endswith("ing") and len(word) > 5:
        word = word[:-3]
        return word[:-1] if word[-1] == word[-2] else word
    if word.endswith("s") and not word.endswith("ss") and len(word) > 3:
        return word[:-1]
    return word


def content(title):
    return [stem(w) for w in words(title) if w not in SMALL]


def overused(used):
    counts = Counter(w for t in used for w in set(content(t)))
    return sorted(w for w, n in counts.items() if n >= REPEAT)


def title_ok(title, used, banned=(), idioms=()):
    own = words(title)
    if not 2 <= len(own) <= 6 or "," in title or FILLER.search(title):
        return False
    if own in [words(b) for b in banned]:
        return False
    if sum(words(u)[:1] == own[:1] for u in used) >= REPEAT:
        return False
    core = content(title)
    if len(core) != len(set(core)) or set(core) & set(overused(used)):
        return False
    if len(set(core) & {w for i in idioms for w in content(i)}) > 1:
        return False
    for other in used:
        theirs = set(content(other))
        if core and theirs and len(set(core) & theirs) / len(set(core) | theirs) >= 0.5:
            return False
    return True


def apply_fixes(lessons, fixes):
    """Tên đã soát tay (title_fixes.json, khoá là số bài) thay cho tên Qwen viết gượng; trùng tên hay lạc số bài thì dừng."""
    unknown = set(fixes) - {str(l["n"]) for l in lessons}
    if unknown:
        raise ValueError(f"không có bài số {', '.join(sorted(unknown))}")
    out = [{**l, "title": fixes.get(str(l["n"]), l["title"])} for l in lessons]
    twice = [t for t, n in Counter(l["title"].lower() for l in out).items() if n > 1]
    if twice:
        raise ValueError("tên bài bị trùng: " + ", ".join(l["title"] for l in out if l["title"].lower() in twice))
    return out
