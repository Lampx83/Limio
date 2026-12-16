"""Cảnh CHƯA VẼ mà ý chính ảnh tĩnh không tả được thì viết lại trước khi vẽ (thầy 13/12/2026, từ đợt người chê).

Qwen chỉ liệt kê cảnh nghi vấn (không chặn bằng từ khoá: 1708/4080 cảnh dính từ khoá mà phần lớn vẫn vẽ được). Đề mới do người viết:
hai lượt thử để Qwen tự viết lại, kể cả có vòng so đề cũ với đề mới, phần lớn đề được nhận vẫn tệ hơn đề cũ. Chạy trên 232:

  python3 loc_canh.py liet-ke 200     # chấm 200 khung sắp vẽ, in các cảnh nghi vấn
  python3 loc_canh.py ap de.json      # {khung: {action, before, after, animals}}: kiểm, dừng máy phim, ghi, bật lại
"""
import json
import os
import subprocess
import sys
import time

import book_gen
import doi_canh
import kiem_de

KINDS = {
    "small": "the main idea is carried by a small hand-held object (coin, card, photo, button, ticket) that is hard to see",
    "pour": "the main idea is pouring a liquid from one thing into another",
    "mouth": "the main idea is a mouth movement such as whispering, blowing or tasting",
    "chase": "the main idea is eating, catching, throwing or chasing something that moves",
    "string": "the main idea needs string, yarn or rope wrapped around a person",
    "paw": "an animal has to hold or carry something as if it had hands",
}
BATCH = 12
STATE = "loc-canh.json"
SERVICE = "idiom-books-film"


def part_of(key):
    return key.rsplit("-", 1)[-1]


def undrawn(keys, st):
    """Khung phim bài (không chân dung, clip) chưa có ảnh và không có ảnh đang chờ về, giữ thứ tự vẽ."""
    return [k for k in keys if k.startswith("bai") and part_of(k) in doi_canh.FRAMES
            and not (st.get(k) or {}).get("file") and not (st.get(k) or {}).get("img")]


def row(key, film, data):
    code, i = doi_canh.split(key)
    body = kiem_de.body_of(film["shots"][i]["img"], i)
    return dict(key=key, idiom=film["idiom"], meaning=film.get("en", ""), line=film["shots"][i]["en"],
                picture=doi_canh.marks(body, doi_canh.tags_of(film, i, data["outfits"])))


def judge_prompt(rows):
    kinds = "\n".join(f"- {k}: {v}" for k, v in KINDS.items())
    scenes = "\n".join(f"{r['key']} | idiom «{r['idiom']}» ({r['meaning']}) | line: {r['line']} | picture: {r['picture']}" for r in rows)
    return ("A child looks at ONE still picture and must understand the main idea of the scene. Below are picture descriptions. "
            "Report only the pictures whose MAIN IDEA would be lost for one of these reasons:\n" + kinds +
            "\nA small object or a cup that is only a side detail does not count: report a picture only when the idea itself depends on it. "
            "Something drawn giant, huge or very large is easy to see: never report it as small. "
            "Most pictures are fine.\n\nScenes:\n" + scenes +
            '\n\nAnswer with JSON only, one entry per reported picture, for example {"bai999a-F": "pour"}. Answer {} when all are fine.')


def parse_judged(obj, keys):
    return {k: v for k, v in (obj or {}).items() if k in keys and v in KINDS} if isinstance(obj, dict) else {}


def from_answers(answers, find=None):
    """({khung: {why, old, new}}, {khung: lỗi}) từ đề viết tay {khung: {action, before, after, animals}}, qua đúng bộ kiểm của doi_canh."""
    find, out, bad = find or doi_canh.find, {}, {}
    for key, new in answers.items():
        code, i = doi_canh.split(key)
        found = find(code)
        if not found or i is None:
            bad[key] = ["không có phim hay khung này"]
            continue
        _, data, film = found
        problems = doi_canh.check_answer(film, i, new, doi_canh.tags_of(film, i, data["outfits"]), film["idiom"])
        if problems:
            bad[key] = problems
        else:
            out[key] = dict(why="người soát: ý chính phải nhìn thấy được trong ảnh tĩnh", old=film["shots"][i]["img"], new=new)
    return out, bad


def apply(proposals, st, verdicts, seeds, find=None, rewrite=None, step=None, seed=None):
    """Ghi đề mới vào sách (máy phim phải đang dừng). Khung đã vẽ hay đề đã đổi từ lúc chấm thì bỏ qua. Trả số khung đã ghi."""
    find, rewrite = find or doi_canh.find, rewrite or doi_canh.rewrite
    if step is None:
        import soat
        step, seed = soat.STEP, soat.SEED
    n = 0
    for key, p in proposals.items():
        code, i = doi_canh.split(key)
        entry = st.get(key) or {}
        found = find(code)
        if entry.get("file") or entry.get("img") or not found or found[2]["shots"][i]["img"] != p["old"]:
            continue
        if not rewrite(key, [p["why"]], ask=lambda prompt, check, new=p["new"]: (dict(new), check(new))):
            continue
        if key in st:                                   # đã từng gửi vẽ: hạt giống mới để hàng đợi không trả lại việc đề cũ
            st.pop(key); seeds[key] = seeds.get(key, seed) + step
        verdicts.pop(key, None)
        n += 1
    return n


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def dump(path, obj):
    with open(path + ".moi", "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(path + ".moi", path)


def judge(keys, find_data):
    flagged = {}
    for at in range(0, len(keys), BATCH):
        chunk = keys[at:at + BATCH]
        rows = [row(k, find_data(doi_canh.split(k)[0])["films"][doi_canh.split(k)[0]], find_data(doi_canh.split(k)[0])) for k in chunk]
        try:
            flagged.update(parse_judged(book_gen.parse_json(book_gen.chat(judge_prompt(rows), temperature=0.1, max_tokens=600)), chunk))
        except (RuntimeError, OSError, ValueError) as e:
            print("chưa chấm được đợt", chunk[0], type(e).__name__, str(e)[:160], flush=True)
    return flagged


def main(argv):
    import book_keys
    out_dir = os.environ.get("FILM_OUT") or os.path.expanduser("~/idiom-film/out-b")
    path = lambda name: os.path.join(out_dir, name)
    mode = argv[0]
    if mode == "liet-ke":
        cache = {}

        def find_data(code):
            if code not in cache:
                cache[code] = doi_canh.find(code)[1]
            return cache[code]

        state = load(path(STATE), {"judged": [], "log": []})
        done = set(state["judged"])
        todo = [k for k in undrawn(book_keys.all_keys(clips=False), load(path("film.json"), {})) if k not in done][:int(argv[1])]
        flagged = judge(todo, find_data)
        print("chấm", len(todo), "khung, nghi vấn", len(flagged), flush=True)
        for k, kind in flagged.items():
            r = row(k, find_data(doi_canh.split(k)[0])["films"][doi_canh.split(k)[0]], find_data(doi_canh.split(k)[0]))
            print(f"{k} {kind} | {r['idiom']} ({r['meaning']}) | {r['line']} | {r['picture']}", flush=True)
        state["judged"] += todo
        state["log"].append(dict(at=time.strftime("%Y-%m-%d %H:%M"), judged=len(todo), flagged=sorted(flagged)))
        dump(path(STATE), state)
        return
    assert mode == "ap", "dùng: loc_canh.py liet-ke N | ap đề-viết-tay.json"
    proposals, bad = from_answers(load(argv[1], {}))
    for k, problems in bad.items():
        print("đề chưa đạt", k, "; ".join(problems)[:300], flush=True)
    if not proposals:
        return
    subprocess.run(["systemctl", "--user", "stop", SERVICE], check=True)
    try:
        import worker
        st, verdicts, seeds = load(worker.ST, {}), load(worker.SOAT, {}), load(worker.SEEDS, {})
        n = apply(proposals, st, verdicts, seeds)
        if n:
            dump(worker.ST, st); dump(worker.SOAT, verdicts); dump(worker.SEEDS, seeds)
    finally:
        subprocess.run(["systemctl", "--user", "start", SERVICE], check=True)
    print("đã ghi", n, "/", len(proposals), "khung (khung đã vẽ hay đề đã đổi thì bỏ qua)", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
