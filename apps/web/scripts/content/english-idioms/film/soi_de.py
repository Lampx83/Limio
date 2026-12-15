"""Qwen đọc từng đề khung chưa đạt, kê người không thuộc dàn (15/12/2026: «points to a coach … ; exactly two people» vẽ mãi vẫn thừa người).
Bộ lọc theo từ khoá (kiem_de) sót: «two other characters», «a coach». Chạy trên 232:

  python3 soi_de.py                # liệt kê
  python3 soi_de.py --apply        # viết lại các khung bị bắt (dừng idiom-books-film trước)
"""
import concurrent.futures
import json
import os
import re
import sys

import book_gen
import books
import doi_canh
import kiem_de


# Qwen kê cả con vật và đồ vật vào «người» (lượt soi 15/12/2026)
NOT_PERSONS = book_gen.ANIMAL_WORDS | books.OTHER_ANIMALS | {"ball", "balls", "shirt", "shadow", "force"}


def question(body, tags):
    cast = "\n".join(f"- {k}: {t}" for k, t in tags.items())
    return ("A picture for a children's film is described below. The ONLY characters in it are:\n" + cast +
            f"\nDescription: «{body}»\n"
            "Does the description put any OTHER person in the picture: someone who is none of these characters (for example a coach, a crowd, "
            "two other characters)? Toys, dolls, statues, drawings and snowmen are not persons. «the girl» or «the woman» meaning one of the "
            "listed characters is not another person.\n"
            'Answer with JSON only: {"others": [the exact words of the description naming each other person, or nothing]}')


def others(body, tags, answer):
    """Những cụm Qwen kê mà đúng là có trong đề và không trỏ tới nhân vật nào."""
    found = answer.get("others") if isinstance(answer, dict) else None
    if not isinstance(found, list):
        return []
    said = lambda text: {w for w in re.findall(r"[a-z]+", text.lower()) if w not in ("a", "an", "the")}
    return [p for p in found if isinstance(p, str) and p.strip() and p.lower() in body.lower()
            and not said(p) & NOT_PERSONS and not any(said(p) <= said(t) for t in tags.values())]


def scan():
    """[(khung, [người thừa])] của mọi khung phim sách chưa đạt."""
    import soat
    import worker
    todo = []
    for _, data in sorted(books.load().items()):
        for code, film in data["films"].items():
            for i, shot in enumerate(film["shots"]):
                key = f"{code}-{doi_canh.FRAMES[i]}"
                if not soat.passed(key, worker.verdicts, worker.md5):
                    todo.append((key, kiem_de.body_of(shot["img"], i), doi_canh.tags_of(film, i, data["outfits"])))

    def one(item):
        key, body, tags = item
        try:
            answer = book_gen.ask(question(body, tags), lambda o: [], tries=2, max_tokens=200)[0]
        except (RuntimeError, OSError, ValueError) as e:
            print("lỗi", key, type(e).__name__, str(e)[:120], flush=True)
            return key, None
        return key, others(body, tags, answer)

    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        out = list(pool.map(one, todo))
    print(f"đã soi {len(todo)} đề chưa đạt, lỗi {sum(1 for _, p in out if p is None)}", flush=True)
    return [(k, p) for k, p in out if p]


def main(argv):
    found = scan()
    print(len(found), "đề nhắc người ngoài dàn", flush=True)
    for key, people in found:
        print("THỪA", key, people, flush=True)
    if "--apply" not in argv:
        return
    import fix_ab
    done = []
    for key, people in found:
        try:
            film = doi_canh.rewrite(key, [f"someone who is not in the cast was described ({', '.join(people)}), so an extra person was drawn: "
                                          "only the listed characters may appear"])
        except (RuntimeError, OSError, KeyError, ValueError) as e:
            print("lỗi", key, type(e).__name__, str(e)[:160], flush=True)
            continue
        print("viết lại" if film else "chưa viết được", key, flush=True)
        if film:
            done.append(key)
    fix_ab.redraw(done, "truoc-soi-de")


if __name__ == "__main__":
    main(sys.argv[1:])
