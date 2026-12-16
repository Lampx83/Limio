"""Viết lại cảnh phim Book 2–35 bằng Qwen khi đề khó đạt (13/12/2026). Máy phim tự gọi khi một khung trượt hai lần cùng lý do hoặc từ 3 lần;
chạy tay trên 232 (dừng idiom-books-film trước) để xử lý hàng tồn. Lời thoại giữ nguyên; cảnh cũ lưu ở film["old_shots"].

  python3 doi_canh.py --kiem                       # liệt kê khung chưa đạt có đề phạm luật
  python3 doi_canh.py --kiem --apply               # viết lại và cho vẽ lại
  python3 doi_canh.py --nhat-ky ~/idiom-film/books-film.log --apply --toi-da 20     # khung đang trượt từ 3 lần
  python3 doi_canh.py --apply bai610d-den bai614d-den
"""
import json
import os
import re
import shutil
import sys

import book_gen
import book_plan
import book_rules
import books
import kiem_de

DUE = 3                                  # trượt lần thứ ba thì đổi đề
FRAMES = book_gen.FRAMES
STAMP = "truoc-doi-canh"


def split(key):
    code, part = key.rsplit("-", 1)
    return code, FRAMES.index(part) if part in FRAMES else None


def due(key, entry):
    """Đổi đề khi trượt từ DUE lần, hoặc hai lần liền cùng lý do (soat.same_reason); cảnh ba thì trước đó đã đổi ảnh mẫu (worker.frame_parts)."""
    i = split(key)[1]
    return i is not None and not entry.get("ok") and (entry.get("fails", 0) >= DUE or bool(entry.get("lap")) and i != 2)


def cast_of(film, i):
    """{A/B/C: id gốc} của cảnh i."""
    ids = list(film["shots"][0]["who"])
    third = film["shots"][3]["who"][2:3]
    return {k: books.base(w) for k, w in zip("ABC", ids + (third if i == 3 else []))}


def tags_of(film, i, outfits):
    return {k: outfits[w]["tag"] for k, w in cast_of(film, i).items()}


def children_of(film, i):
    return tuple(k for k, w in cast_of(film, i).items() if w not in books.PETS and int(book_plan.age(w)) < 13)


def marks(text, tags):
    for k, tag in sorted(tags.items(), key=lambda x: -len(x[1])):
        text = re.sub(re.escape(tag), "{%s}" % k, text, flags=re.I)
    return text


def fill(text, tags):
    return re.sub(r"\{([ABC])\}", lambda m: tags.get(m[1], m[0]), text)


def place_of(film, i):
    return film["shots"][1 if i == 2 else i]["img"].split(", ", 1)[0]


def render(film, i, new, tags):
    """Đề vẽ theo đúng khuôn book_gen.render_film. Trả (img, [số người, số con vật])."""
    cast = cast_of(film, i)
    pets = [books.PETS[w] for w in cast.values() if w in books.PETS]
    people = len(cast) - len(pets)
    action = fill(re.sub(r"^(?:in|at|on|inside|outside) (?:a|an|the) [^,{}]+, ", "", new["action"].strip().rstrip("."), flags=re.I), tags)       # nơi chốn đã ghi ở đầu đề
    if i == 2 and film["shots"][i].get("ref"):
        action = f"the same scene as the reference picture with the same {'two people' if people == 2 else 'person' if people == 1 else 'people'} and nobody else: {action}"
    img = f"{place_of(film, i)}, {action}; {book_gen.count_phrase(people, len(pets), tuple(pets))}"
    return img, [people, max(len(pets), int(new.get("animals") or 0))]


def toys_aside(text):
    """Bỏ con vật đồ chơi («a toy blue whale», «a teddy bear»): lời nhắc đã cho phép, máy soát cũng không bắt đúng số."""
    one = "(?:%s)" % "|".join(sorted(book_gen.ANIMAL_WORDS, key=len, reverse=True))
    toy = r"(?:toy|teddy|plush|stuffed|soft|rubber|wooden|inflatable|paper|balloon|cardboard|clay|painted)"
    return re.sub(rf"\b{toy}\s+(?:\w+\s+){{0,2}}?{one}\b|\b{one}\s+(?:toy|doll|plushie|statue|balloon)\b", " ", text.lower())


def check_answer(film, i, new, tags, idiom):
    if not (isinstance(new, dict) and all(isinstance(new.get(k), str) and new[k].strip() for k in ("action", "before", "after"))):
        return ["answer with JSON: action, before, after, animals"]
    bad = []
    needed = set(cast_of(film, i))
    for k, form in (("action", "what is visible"), ("before", "first 3 silent seconds"), ("after", "reaction in the last 2 seconds")):
        if form in new[k].lower():
            bad.append(f"{k}: you copied the placeholder text; write what really happens in this scene")
    for k in ("action", "before", "after"):
        plain = re.sub(r"\{[ABC]\}", "Zed", new[k])
        if set(re.findall(r"\{([A-Z])\}", new[k])) - needed:
            bad.append(f"{k}: only {', '.join('{%s}' % x for x in sorted(needed))} exist in this scene")
        if book_rules.unsafe(plain):
            bad.append(f"{k}: not suitable for children ({', '.join(book_rules.unsafe(plain))})")
        if book_gen.banned(plain):
            bad.append(f"{k}: forbidden words {book_gen.banned(plain)}: people are only {{A}}, {{B}}, {{C}}, and nothing carries writing")
    for k in sorted(needed):
        if new["action"].count("{%s}" % k) != 1:
            bad.append("the action must name {%s} exactly once" % k)
    if len(new["action"].split()) > 40:
        bad.append("the action must be under 40 words")
    cast = cast_of(film, i)
    own = {w for k in needed if cast[k] in books.PETS for w in books.PET_WORDS[books.PETS[cast[k]]].split()}          # «{B} the parrot»
    animals = set(book_gen.words(toys_aside(new["action"]))) & book_gen.ANIMAL_WORDS - own
    if animals and not animals & set(book_gen.words(idiom)):
        bad.append(f"remove the extra animals {sorted(animals)}; an animal character is only referred to as {{A}}, {{B}} or {{C}}")
    if not bad:
        img = render(film, i, new, tags)[0]
        bad = kiem_de.scene_problems(img, tags, i, children_of(film, i))
        risk = kiem_de.hazard(dict(img=img, before=fill(new["before"], tags), after=fill(new["after"], tags)), tags, i, children_of(film, i))
        if risk:
            bad.append(f"a child could get hurt ({', '.join(risk)}) in the action, before or after: children sit or stand on the floor or ground, "
                       "away from anything hot, sharp, high or heavy, and nothing is held above them")
    if re.search(r"\b(?:while|as)\s+\{[ABC]\}", new["action"]):
        bad.append("write one shared action in one main clause: no «while» or «as» joining two separate actions")
    return bad


def rewrite_shot(film, i, outfits, reasons, ask=None, anew=False):
    """Đổi cảnh i của một phim (sửa tại chỗ). `ask(prompt, check)` → (câu trả lời, lỗi còn lại). Trả False nếu Qwen không viết đạt."""
    ask = ask or (lambda prompt, check: book_gen.ask(prompt, check, tries=12, max_tokens=800))
    tags, shot = tags_of(film, i, outfits), film["shots"][i]
    cast = cast_of(film, i)
    who = "\n".join("- {%s} = %s%s" % (k, tags[k], " (an animal: it cannot speak)" if cast[k] in books.PETS else "") for k in cast)
    origin = next((o for o in film.get("old_shots", []) if o["i"] == i), shot)          # viết lại lần nữa vẫn đi từ ý gốc
    role = (f"It is the FIRST scene: a funny LITERAL picture of the words of the idiom, and the learner is then asked «{film.get('ask_en', '')}». "
            "The object or gesture that comes from the idiom's words MUST stay clearly visible." if i == 0 else
            "It shows the idiom's meaning in an ordinary real-life situation. Keep the same situation and the same key object, so that the spoken line still makes sense.")
    prompt = (f"A children's animated mini-film teaches the English idiom «{film['idiom']}» (meaning: {film.get('en', '')}). "
              f"One scene must be rewritten because the image model keeps failing to draw it. {role}\nCharacters:\n{who}\nPlace: {place_of(film, i)}\n"
              f"Spoken line (do not change it): {shot['en']}\n"
              + ("The old picture was unsafe for a child: do NOT reuse it. Invent a new calm picture at floor level that shows the same idea.\n" if anew else
                 f"Original description: {marks(kiem_de.body_of(origin['img'], i).split(', ', 1 if i != 2 else 0)[-1], tags)}\n") +
              (f"The reference picture it is drawn from shows: {marks(kiem_de.body_of(film['shots'][1]['img'], 1), tags)}\n"
                 "Every big thing in that picture is still there unless your action says what fills its place: name it (or what replaces it), "
                 "otherwise the image model turns it into a second copy of a character.\n" if i == 2 and shot.get("ref") else "") +
              f"Why it failed: {'; '.join(reasons) or 'too hard to draw'}\n"
              "KEEP the original idea and its key object; change only what makes it impossible to draw. "
              f"{book_gen.PICTURE_RULE} {book_gen.CLIP_RULE} Rules: one single moment (no sequence); "
              "name every character exactly once with {A}, {B}, {C}; when there are several, one shared action that connects them, "
              "in one main clause, never two separate actions joined by «while» or «as»; nobody else in the picture, not even in the background; no other animals (a toy is fine); "
              "a few simple objects; hands do simple things; children stay safely on the floor or ground, far from stoves, ovens, fire, sharp tools, heights, water and traffic, with nothing held above them; no climbing, ladders, planks or high shelves for anyone; use toys or soft things instead of anything risky; "
              "nothing with writing or numbers; under 40 words.\n"
              'Answer with JSON only: {"action": "what is visible", "before": "the first 3 silent seconds", "after": "the reaction in the last 2 seconds", "animals": total animals in the picture}')
    new, bad = ask(prompt, lambda o: check_answer(film, i, o, tags, film["idiom"]))
    if bad or new is None:
        return False
    new = dict(new, **{k: books.mark_bare(new[k]) for k in ("action", "before", "after")})       # «A and B» trần → {A}, {B}
    img, head = render(film, i, new, tags)
    film.setdefault("old_shots", []).append(dict(i=i, heads=film["heads"][i], why=reasons, **shot))
    shot.update(img=img, before=fill(new["before"], tags), after=fill(new["after"], tags))
    film["heads"][i] = head
    return True


def held(data=None):
    """{khung: [chữ nguy hiểm]} cho mọi cảnh phim sách đang bị giữ vì có trẻ em."""
    out = {}
    for d in (data or books.load()).values():
        for code, f in d.get("films", {}).items():
            for i, shot in enumerate(f["shots"]):
                why = kiem_de.hazard(shot, tags_of(f, i, d["outfits"]), i, children_of(f, i))
                if why: out[f"{code}-{FRAMES[i]}"] = why
    return out


def find(code):
    """(đường dẫn, dữ liệu Book, phim) của một mã bài; None nếu không phải phim Book 2–35."""
    path = os.path.join(books.DIR, f"b{(int(code[3:6]) - 601) // 5 + 1:02d}.json")
    if not os.path.exists(path):
        return None
    data = json.load(open(path, encoding="utf-8"))
    return (path, data, data["films"][code]) if code in data.get("films", {}) else None


# Nơi hay bị vẽ thêm biển chữ méo → nơi trơn cùng nghĩa (thử nền hội chợ 13/12: đổi nơi sạch 9/10, đề cũ 1/10)
PLAIN_PLACES = {
    "at the county fair": "on a grassy field beside plain striped tents and balloons",
    "at the outdoor fruit market": "on a grassy yard beside a wooden table piled with fresh fruit",
    "in a bright grocery store aisle": "in a home pantry with plain jars and baskets of fruit",
    "in a small warm bakery": "in a cozy home kitchen with fresh bread on a wooden table",
    "at the neighborhood diner": "in a cozy home dining nook with a checkered tablecloth",
    "at the bus stop on a sunny street": "on a sunny grassy country lane",
    "on a quiet city sidewalk": "on a quiet garden path beside a low white fence",
    "in a bicycle repair shop": "in a tidy garage with plain bare walls",
    "in the cozy public library": "in a cozy reading room with soft armchairs",
}


def move_to_plain_place(film, i, passed):
    """Đổi nơi chốn của cảnh i cùng cả nhóm dựng chung một ảnh gốc; trả chỉ số cảnh đã đổi. Trong nhóm đã có khung được nhận
    (`passed(j)`) thì thôi: đổi một mình khung này sẽ lệch nền."""
    shots = film["shots"]
    root = FRAMES.index(shots[i]["ref"]) if shots[i].get("ref") else i
    group = [root] + [j for j, s in enumerate(shots) if s.get("ref") == FRAMES[root]]
    place = shots[root]["img"].split(",")[0]
    new = PLAIN_PLACES.get(place.lower())
    if not new or any(passed(j) for j in group):
        return []
    changed = [j for j in group if shots[j]["img"].split(",")[0] == place]
    for j in changed:
        shots[j]["img"] = new + shots[j]["img"][len(place):]
    return changed


def save_book(path, data):
    if not os.path.exists(f"{path}.{STAMP}"):
        shutil.copy2(path, f"{path}.{STAMP}")
    with open(path + ".moi", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".moi", path)


def plain_place(key, passed):
    """(phim, chỉ số cảnh đã đổi sang nơi trơn) cho khung `key`; `passed(mã khung)`. Ghi vào books/bNN.json khi có đổi."""
    code, i = split(key)
    found = find(code) if i is not None else None
    if not found:
        return None, []
    path, data, film = found
    changed = move_to_plain_place(film, i, lambda j: passed(f"{code}-{FRAMES[j]}"))
    if changed:
        save_book(path, data)
    return film, changed


def rewrite(key, reasons, ask=None, anew=False):
    """Viết lại cảnh của khung `key` trong books/bNN.json. Trả phim mới, hoặc None."""
    code, i = split(key)
    found = find(code) if i is not None else None
    if not found:
        return None
    path, data, film = found
    if not rewrite_shot(film, i, data["outfits"], reasons, ask, anew):
        return None
    save_book(path, data)
    return film


def flagged():
    """[(khung, lý do)] của mọi đề phạm luật."""
    out = []
    for _, data in sorted(books.load().items()):
        for code, film in data["films"].items():
            for i, shot in enumerate(film["shots"]):
                why = kiem_de.scene_problems(shot["img"], tags_of(film, i, data["outfits"]), i, children_of(film, i))
                if why:
                    out.append((f"{code}-{FRAMES[i]}", why))
    return out


def stuck(log):
    """[(khung, lý do lần cuối)] trượt từ DUE lần trong nhật ký, nặng nhất trước."""
    fails = {}
    with open(log, encoding="utf-8", errors="replace") as f:
        for line in f:
            m = re.match(r"^soát (\S+?-(?:den|F|T|P)) (.+)$", line.strip())
            if m and m[2] != "đạt":
                fails.setdefault(m[1], []).append(m[2])
    return [(k, v[-1].split("; ")) for k, v in sorted(fails.items(), key=lambda x: -len(x[1])) if len(v) >= DUE]


def main(argv):
    import fix_ab
    import worker
    apply = "--apply" in argv
    opt = lambda name, default=None: argv[argv.index(name) + 1] if name in argv else default
    keys = [a for i, a in enumerate(argv) if re.match(r"^bai\w+-(den|F|T|P)$", a)]
    todo = [(k, []) for k in keys]
    if "--kiem" in argv:
        todo = flagged()
    if "--nhat-ky" in argv:
        todo = stuck(os.path.expanduser(opt("--nhat-ky")))
    todo = [(k, why) for k, why in todo if not worker.soat.passed(k, worker.verdicts, worker.md5)][:int(opt("--toi-da", 100000))]
    print(len(todo), "khung cần viết lại:", " ".join(k for k, _ in todo[:12]), "…" if len(todo) > 12 else "", flush=True)
    if not apply:
        return
    done = []
    for n, (key, why) in enumerate(todo, 1):
        try:
            if rewrite(key, why):
                done.append(key)
                print(n, "viết lại", key, flush=True)
            else:
                print(n, "chưa viết được", key, flush=True)
        except (RuntimeError, OSError, KeyError, ValueError) as e:
            print(n, "lỗi", key, type(e).__name__, str(e)[:200], flush=True)
    if done:
        fix_ab.redraw(done, STAMP)


if __name__ == "__main__":
    main(sys.argv[1:])
