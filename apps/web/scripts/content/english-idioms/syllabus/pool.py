"""Lập kho thành ngữ từ khoá hiện tại → pool.json. Chạy: python3 pool.py

Bài 1–50 theo danh mục chương trình đã tham khảo (qq = số bài cũ); bài 51 trở đi do Limio chọn (qq = null).
Trùng dạng chuẩn thì giữ một.
"""
import json
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "qwen")]
from build import load_lessons  # noqa: E402
from dedupe_lib import norm  # noqa: E402


#: cách nói khác của một cụm đã có trong kho (mã bỏ → mã giữ); dedupe_lib.norm không bắt được
VARIANTS = {"l164-4": "l34-1",   # have butterflies in one's stomach
            "l93-1": "l32-1",    # dress to kill
            "l159-4": "l20-4",   # light at the end of the tunnel
            "l197-2": "l26-3",   # put one's heart into
            "l204-4": "l41-2",   # sit on the fence
            "l142-1": "l19-2",   # turn the tide
            "l158-3": "l124-2",  # cut a swathe
            "l90-2": "l77-3"}    # like a cat on hot bricks

#: cụm thêm để kho chia hết cho 6; chưa có nội dung bài, soạn cùng đợt dựng lại khoá
EXTRA = [("tough cookie", "a strong, determined person who does not give up easily"),
         ("bad apple", "one dishonest or troublesome person in a group"),
         ("a blessing in disguise", "something that looks like bad luck at first but ends up helping you"),
         ("the last straw", "one more small problem that finally makes you lose your patience"),
         ("cut corners", "to save time or money by skipping what ought to be done properly"),
         ("the elephant in the room", "an obvious problem that everyone notices but nobody wants to mention"),
         ("a dime a dozen", "so common that it is worth very little"),
         ("easier said than done", "simple to suggest but hard to actually carry out"),
         ("a wild goose chase", "a long, tiring search that was never likely to find anything"),
         ("a long shot", "an attempt or guess with only a small chance of success")]


def collect():
    old = load_lessons()
    own = json.loads((HERE.parent / "qwen" / "numbered.json").read_text())
    rows = [(n, les, True) for n, les in sorted(old.items())]
    rows += [(int(n), v["lesson"], False) for n, v in sorted(own.items(), key=lambda kv: int(kv[0]))]
    items, seen, dropped = [], {}, []
    # định nghĩa viết lại vì bản cũ trùng hay quá giống chữ của chương trình đã tham khảo (05/12/2026)
    rewritten = json.loads((HERE / "new_meanings.json").read_text())
    for n, lesson, borrowed in rows:
        for k, it in enumerate(lesson["idioms"], 1):
            if f"l{n}-{k}" in VARIANTS:
                dropped.append((it["i"], f"l{n}-{k}", VARIANTS[f"l{n}-{k}"]))
                continue
            key = norm(it["i"])
            if key in seen:
                dropped.append((it["i"], f"l{n}-{k}", seen[key]))
                continue
            seen[key] = f"l{n}-{k}"
            items.append({"id": f"l{n}-{k}", "i": it["i"], "m": rewritten.get(f"l{n}-{k}", it["m"]), "qq": n if borrowed else None})
    for k, (name, meaning) in enumerate(EXTRA, 1):
        assert norm(name) not in seen, name
        items.append({"id": f"moi-{k}", "i": name, "m": meaning, "qq": None})
    return items, dropped


if __name__ == "__main__":
    items, dropped = collect()
    (HERE / "pool.json").write_text(json.dumps(items, ensure_ascii=False, indent=1))
    print(f"{len(items)} cụm ({sum(i['qq'] is not None for i in items)} mượn, {sum(i['qq'] is None for i in items)} tự chọn); dư khi chia 6: {len(items) % 6}")
    print("bỏ vì trùng:", dropped)
