"""Gom kho thành ngữ thành đề cương mới: 6 cụm một bài, theo chủ đề và độ khó của Limio.

Thầy chốt 05/12/2026: không để cấu trúc bài trùng chương trình đã tham khảo. Vì thế một bài không giữ hai cụm của
cùng một bài cũ trong chương trình đó, không quá hai cụm mượn từ chương trình đó, và thứ tự bài không đi theo thứ tự cũ.

Mỗi mục của kho: {id, qq, family, level}; `qq` là số bài cũ trong chương trình tham khảo (None = cụm Limio tự chọn),
`family` là nhóm tình huống, `level` 1 (thông dụng) … 3 (hiếm).
"""
import random
from collections import Counter

SIZE = 6
MAX_BORROWED = 2


def fits(lesson, item):
    if len(lesson) >= SIZE:
        return False
    if item["qq"] is None:
        return True
    borrowed = [x["qq"] for x in lesson if x["qq"] is not None]
    return len(borrowed) < MAX_BORROWED and item["qq"] not in borrowed


def _by_family(items, rng):
    """Xếp vừa khít trong từng nhóm tình huống; trả về (bài đủ, cụm còn dư)."""
    full, rest = [], []
    for family in sorted({i["family"] for i in items}):
        own = [i for i in items if i["family"] == family]
        rng.shuffle(own)
        own.sort(key=lambda i: i["level"])
        open_lessons = []
        for item in own:
            lesson = next((l for l in open_lessons if fits(l, item)), None)
            if lesson is None:
                lesson = []
                open_lessons.append(lesson)
            lesson.append(item)
            if len(lesson) == SIZE:
                full.append(lesson)
                open_lessons.remove(lesson)
        rest += [i for l in open_lessons for i in l]
    return full, rest


def _mix(full, rest, rng):
    """Gom phần dư của các nhóm thành bài đủ. Cụm mượn không còn chỗ thì đổi lấy một cụm tự chọn ở bài đã đủ."""
    bins = [[] for _ in range(len(rest) // SIZE)]
    waiting = sorted(rest, key=lambda i: (i["qq"] is None, i["level"], i["family"], i["id"]))
    while waiting:
        item = waiting.pop(0)
        choices = [b for b in bins if fits(b, item)]
        if choices:
            def distance(b):
                borrowed = sum(x["qq"] is not None for x in b) if item["qq"] is not None else 0
                level = sum(x["level"] for x in b) / len(b) if b else item["level"]
                return (borrowed, -sum(x["family"] == item["family"] for x in b), abs(level - item["level"]))
            min(choices, key=distance).append(item)
            continue
        swaps = [(lesson, other) for lesson in full for other in lesson
                 if other["qq"] is None and fits([x for x in lesson if x is not other], item)]
        if not swaps:
            raise ValueError(f"không xếp được {item['id']} mà vẫn giữ luật")
        lesson, other = min(swaps, key=lambda s: (s[1]["family"] != item["family"] and s[0][0]["family"] != item["family"], abs(s[1]["level"] - item["level"]), rng.random()))
        lesson[lesson.index(other)] = item
        waiting.append(other)
    return full + bins


def _theme(lesson):
    return min(Counter(x["family"] for x in lesson).items(), key=lambda kv: (-kv[1], kv[0]))[0]


def _order(lessons, rng):
    """Dễ trước khó sau; hai bài liền nhau (và cách một bài) tránh cùng nhóm tình huống."""
    waiting = sorted(lessons, key=lambda l: (sum(x["level"] for x in l) / len(l), rng.random()))
    out = []
    while waiting:
        recent = [_theme(l) for l in out[-2:]]
        pick = next((l for l in waiting if _theme(l) not in recent), None) \
            or next((l for l in waiting if _theme(l) not in recent[-1:]), waiting[0])
        waiting.remove(pick)
        out.append(pick)
    return out


def pack(items, seed=1):
    """Đề cương mới: danh sách {family, ids} theo thứ tự học; thứ tự cụm trong bài cũng được xáo."""
    if len(items) % SIZE:
        raise ValueError(f"kho {len(items)} cụm không chia hết cho {SIZE}")
    rng = random.Random(seed)
    lessons = _order(_mix(*_by_family(items, rng), rng), rng)
    out = []
    for lesson in lessons:
        theme = _theme(lesson)
        rng.shuffle(lesson)
        out.append({"family": theme, "ids": [x["id"] for x in lesson]})
    return out


def _ranks(values):
    order = sorted(range(len(values)), key=values.__getitem__)
    ranks = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        for k in range(i, j + 1):
            ranks[order[k]] = (i + j) / 2
        i = j + 1
    return ranks


def _correlation(a, b):
    a, b = _ranks(a), _ranks(b)
    ma, mb = sum(a) / len(a), sum(b) / len(b)
    top = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    bottom = (sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b)) ** 0.5
    return top / bottom if bottom else 0.0


def metrics(lessons, items):
    """Đo xem đề cương mới còn giống chương trình tham khảo đến đâu."""
    by = {i["id"]: i for i in items}
    same, borrowed, old, new = 0, 0, [], []
    for position, lesson in enumerate(lessons):
        taken = [by[i]["qq"] for i in lesson["ids"] if by[i]["qq"] is not None]
        borrowed = max(borrowed, len(taken))
        same = max([same, *Counter(taken).values()])
        old += taken
        new += [position] * len(taken)
    return {"lessons": len(lessons), "max_same_old_lesson": same, "max_borrowed_per_lesson": borrowed,
            "order_correlation": round(_correlation(old, new), 3) if old else 0.0}
