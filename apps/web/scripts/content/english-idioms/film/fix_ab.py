"""Sửa đề đã lưu trong books/bNN.json còn chữ A/B/C trần hoặc quên tả một nhân vật (13/12/2026), và cho vẽ lại đúng những khung bị đổi. Chạy trên 232, dừng
idiom-books-film trước. Tệp kịch bản và trạng thái cũ được chép sang tên khác; khung cũ do soat.sweep cất sang .bo<hạt giống>.

  python3 fix_ab.py                     # chỉ liệt kê
  python3 fix_ab.py --apply             # sửa mọi Book
  python3 fix_ab.py --apply bai609a     # chỉ một phim
"""
import json
import os
import re
import shutil
import sys

import book_gen
import books

LETTER = re.compile(r"\{([ABC])\}")
SHORT = re.compile(r" (?:in|with|wearing) ")
BOTH = re.compile(r"\b(?:both characters|both friends|the two friends|both of them)\b", re.I)


def fill(text, tags):
    """Thay chữ trần bằng nhãn nhân vật. «C» ở cảnh không có người thứ ba thì coi là B."""
    return LETTER.sub(lambda m: tags.get(m.group(1), tags["B"]), books.mark_bare(text))


def fix_img(img, tags, members):
    """Đề vẽ đã lưu → đề đúng: nhãn thay chữ, bỏ «while … stands nearby» nối thừa, thú của dàn nêu một lần, không đếm thú nền."""
    out = fill(img, tags)
    if "A" in tags and "B" in tags and BOTH.search(out):
        for tag in (tags["A"], tags["B"]):
            out = out.replace(f", while {tag} stands nearby", "")
        out = BOTH.sub(f"{tags['A']} and {tags['B']}", out, count=1)
    shorts = [SHORT.split(t)[0].lower() for t in tags.values()]
    for tag in set(tags.values()):
        clause = f", while {tag} stands nearby"
        while clause in out and out.lower().count(tag.lower()) > 1:
            out = out.replace(clause, "", 1)
        short = SHORT.split(tag)[0]
        if clause in out and short != tag and shorts.count(short.lower()) == 1:   # Qwen gọi tắt «The grandfather»: vẫn là người đó
            rest = out.replace(clause, "")
            found = re.search(rf"\b{re.escape(short)}\b(?! (?:in|with|wearing) )", rest, re.I)
            if found:
                out = rest[:found.start()] + tag + rest[found.end():]
    pets = [books.PETS[books.base(w)] for w in members if books.base(w) in books.PETS]
    for k, w in zip("ABC", members):
        noun = books.PETS.get(books.base(w))
        if noun and k in tags:
            out = re.sub(re.escape(f"{tags[k]} the {noun}") + r"(?!['’\w])", lambda m: tags[k], out)     # «the pony's nose» là sở hữu, giữ nguyên
    head, sep, count = out.rpartition("; exactly ")
    if sep:
        people = count.split(" and ")[0]
        animals = f" and {book_gen.WORDS[len(pets)]} {pets[0] if len(set(pets)) == 1 else 'animal'}{'' if len(pets) == 1 else 's'}" if pets else ""
        out = f"{head}{sep}{people}{animals}"
    return out


def fix_film(film, outfits):
    """Sửa tại chỗ một phim; trả chỉ số các cảnh có đề vẽ đổi (kèm cờ đổi câu tả clip)."""
    shots = film["shots"]
    pair = shots[0]["who"]
    third = shots[3]["who"][2] if len(shots[3]["who"]) == 3 else None
    changed = []
    for i, s in enumerate(shots):
        members = s["who"] or pair
        ids = dict(zip("ABC", list(pair) + ([third] if third and i == 3 else [])))
        tags = {k: outfits[books.base(w)]["tag"] for k, w in ids.items()}
        new = {"img": fix_img(s["img"], tags, members), "before": fill(s["before"], tags), "after": fill(s["after"], tags)}
        new["img"] = books.name_missing(new["img"], s["who"], outfits)
        diff = [k for k in new if new[k] != s[k]]
        if diff:
            s.update(new)
            changed.append((i, "img" in diff))
    return changed


def main():
    apply = "--apply" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("-")]
    stamp = "truoc-chu-ab"
    frames = []
    for name in sorted(os.listdir(books.DIR)):
        m = re.fullmatch(r"b(\d+)\.json", name)
        if not m:
            continue
        path = os.path.join(books.DIR, name)
        data = json.load(open(path, encoding="utf-8"))
        dirty = False
        for code, film in data.get("films", {}).items():
            if only and code not in only:
                continue
            for i, img_changed in fix_film(film, data["outfits"]):
                dirty = True
                if img_changed:
                    frames.append(f"{code}-{book_gen.FRAMES[i]}")
        if dirty and apply:
            if not os.path.exists(f"{path}.{stamp}"):
                shutil.copy2(path, f"{path}.{stamp}")
            with open(path + ".moi", "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            os.replace(path + ".moi", path)
    print(len(frames), "khung đổi đề:", " ".join(frames[:12]), "…" if len(frames) > 12 else "")
    if apply and frames:
        redraw(frames, stamp)


def redraw(keys, stamp):
    """Khung đổi đề: hạt giống mới (kéo theo khung dựng từ nó), bỏ kết quả soát và lỗi cũ để máy làm lại."""
    import worker
    soat = worker.soat
    for path in (worker.ST, worker.SEEDS, worker.SOAT):
        if os.path.exists(path) and not os.path.exists(f"{path}.{stamp}"):
            shutil.copy2(path, f"{path}.{stamp}")
    have = {k for k in worker.st if worker.st[k].get("file")}
    keys = [k for k in keys if not soat.passed(k, worker.verdicts, worker.md5)]   # ảnh đã soát đạt thì giữ, không tốn GPU vẽ lại
    for key in keys:
        entry = worker.st.get(key) or {}
        if entry and not entry.get("file"):
            worker.st.pop(key)                       # đang chờ ảnh theo đề cũ, hay đang nghỉ vì lỗi: gửi lại theo đề mới
        if key in have:
            soat._redraw(worker.verdicts, worker.seeds, key, have, include_self=True)
        worker.verdicts.pop(key, None)
    worker.save()
    worker.save(worker.SEEDS, worker.seeds)
    worker.save(worker.SOAT, worker.verdicts)
    print("đã đặt vẽ lại", len(keys), "khung")


if __name__ == "__main__":
    main()
