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


#: hai cụm thêm để kho chia hết cho 6; chưa có nội dung bài, soạn cùng đợt dựng lại khoá
EXTRA = [("tough cookie", "a strong, determined person who does not give up easily"),
         ("bad apple", "one dishonest or troublesome person in a group")]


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
