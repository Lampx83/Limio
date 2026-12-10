"""Nguyên văn câu lệnh gửi cho mô hình ở từng bước, lấy bằng CHÍNH HÀM của dây chuyền (thầy 10/12/2026: «sao lại trích, cần đầy đủ chứ»).

Chạy trên 232:  python3 cau_lenh.py            → in JSON {bước: [[tên, chữ], …]} (build_xem.py gọi và đưa vào d/index.json)

Mỗi câu là một ví dụ thật (thành ngữ đầu của Book 2, nhân vật Rosie). Không gọi mô hình nào: hàm gọi bị thay bằng hàm chỉ ghi lại câu hỏi.
"""
import ast
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
os.environ.setdefault("FILM_OUT", os.path.expanduser("~/idiom-film/out-b"))
os.environ.setdefault("IMAGES_VIA", "vidgen")
sys.path.insert(0, os.path.join(ROOT, "film"))


class Caught(Exception):
    pass


def caught(call, swap):
    """Chạy `call` sau khi `swap(giả)` cắm hàm giả vào chỗ gọi mô hình; trả câu đầu tiên nó nhận được."""
    seen = []

    def fake(prompt, *a, **k):
        seen.append(prompt)
        raise Caught

    swap(fake)
    try:
        call()
    except Caught:
        pass
    return seen[0]


def source(path, names):
    """Lấy riêng vài hàm, hằng trong một tệp mà không chạy cả tệp (tệp đó cần mạng hoặc khoá lúc nạp)."""
    tree = ast.parse(open(os.path.join(ROOT, path), encoding="utf-8").read())
    keep = [n for n in tree.body
            if (isinstance(n, ast.FunctionDef) and n.name in names)
            or (isinstance(n, ast.Assign) and any(getattr(t, "id", None) in names for t in n.targets))]
    space = {"os": os, "re": __import__("re")}
    exec(compile(ast.Module(body=keep, type_ignores=[]), path, "exec"), space)
    return space


def script_prompts():
    import book_gen
    import book_plan
    import book_rules
    data = json.load(open(os.path.join(book_gen.OUT, "b02.json"), encoding="utf-8"))
    lesson = book_gen.lessons_of(2)[0]
    idiom = lesson["idioms"][0]
    slot = book_plan.plan_for(2, data["cast"])[0]
    real_ask = book_gen.ask
    outfits = caught(lambda: book_gen.make_outfits(2, data["cast"]), lambda f: setattr(book_gen, "ask", f))
    book_gen.ask = real_ask
    film = book_gen.film_prompt(2, data["outfits"], idiom["i"], idiom["m"], idiom.get("level", 1), lesson["title"], slot)
    done = next(iter(data["films"].values()))
    ids = []
    for s in done["shots"]:
        ids += [w.split("_")[0] for w in s["who"] if w.split("_")[0] not in ids]
    names = dict(zip("ABC", ids))
    letter = {v: k for k, v in names.items()}

    def speaker(s):                                             # con vật không nói: lấy người đầu tiên trong cảnh
        people = [w.split("_")[0] for w in s["who"] if w.split("_")[0] not in book_gen.PETS]
        return letter.get(people[0] if people else "", "A")

    shots = [dict(action=s.get("img", ""), line=s.get("en", ""), speaker=speaker(s)) for s in done["shots"]]
    judge = book_rules.judge_prompt(done.get("idiom", idiom["i"]), idiom["m"], {"shots": shots}, names)
    return [["1. Viết trang phục (Qwen, một lần cho mỗi Book) · ví dụ Book 2", outfits],
            [f"2. Viết kịch bản (Qwen, mỗi thành ngữ một lần) · ví dụ «{idiom['i']}»", film],
            ["3. Soát lại lời thoại (Qwen đóng vai biên tập viên)", judge]]


def picture_prompts():
    import books
    import worker
    worker.b64 = lambda path: "(ảnh)"
    data = json.load(open(os.path.join(os.environ.get("BOOKS_DIR", os.path.join(ROOT, "film", "books")), "b02.json"), encoding="utf-8"))
    code = sorted(data["films"])[0]
    name = data["films"][code].get("idiom", code)

    def refs(paths):
        return ", ".join(os.path.splitext(os.path.basename(p))[0] for p in paths)

    prompt, pics = worker.frame_parts("nv_rosie_b2")
    portraits = [["Gửi Vidgen (Qwen-Image-Edit) · ví dụ Rosie, Book 2", prompt],
                 ["Gửi kèm", f"khổ hd, 1 ảnh, ảnh mẫu: {refs(pics)} (chân dung gốc)"],
                 ["Cấm vẽ — chỉ Book 1 gửi, Book 2–35 không gửi", worker.NEG_TOON]]
    frames = []
    for n, part in enumerate(("den", "F", "T", "P"), 1):
        prompt, pics = worker.frame_parts(f"{code}-{part}")
        frames.append([f"Cảnh {n} · ví dụ «{name}» · ảnh kèm: {refs(pics)}", prompt])
    clips = []
    for n in range(1, 5):
        body = worker.body_for(f"{code}-c{n}", {})
        clips.append([f"Clip cảnh {n} (LTX) · ví dụ «{name}» · {body.get('seconds')} giây, kèm ảnh đầu cảnh", body["prompt"]])
    body = worker.body_for("fam-rosie_b2-c2", {})
    live = [[f"Gửi LTX · ví dụ Rosie, Book 2 · {body.get('seconds')} giây, kèm chân dung", body["prompt"]]]
    return portraits, frames, clips, live


def creation_prompts():
    """Câu tạo ra từng nhân vật LẦN ĐẦU (bộ chân dung gốc, mọi Book sau chỉ thay quần áo trên ảnh này)."""
    import worker
    from series_cast import SERIES
    worker.b64 = lambda path: "(ảnh)"
    rows = []
    for c in SERIES:
        how = "tách từ cảnh phim thử số 21" if c["ref"] else "vẽ mới từ chữ"
        rows.append([f"{c['name']} · {how}", worker.body_for("nv_" + c["id"], {})["prompt"]])
    try:
        rows.append(["Cảnh gốc mà Grandpa Arthur và Rosie được tách ra", worker.body_for("opt21-den", {})["prompt"]])
    except Exception as e:                                      # thiếu cảnh gốc thì vẫn còn câu của từng người
        print("không lấy được cảnh gốc:", type(e).__name__, file=sys.stderr)
    rows.append(["Cấm vẽ (gửi kèm)", worker.NEG_TOON])
    return rows


def web_prompts():
    nt = source("syllabus/newtext.py", {"idiom_prompt", "lesson_prompt"})
    lesson = json.load(open(os.path.join(ROOT, "syllabus", "syllabus.json"), encoding="utf-8"))["lessons"][5]
    idiom = lesson["idioms"][0]
    return [[f"Cho từng thành ngữ (Qwen) · ví dụ «{idiom['i']}»", nt["idiom_prompt"](idiom, "")],
            [f"Cho cả bài (Qwen) · ví dụ bài «{lesson['title']}»", nt["lesson_prompt"](lesson, "")]]


def ink_prompts():
    gm = source("media/gen_media.py", {"STYLE", "NEG", "scene_prompt"})
    item = json.load(open(os.path.join(ROOT, "syllabus", "book34-35-media.json"), encoding="utf-8"))["b34-1"]
    ask = caught(lambda: gm["scene_prompt"](item["i"], item["m"]), lambda f: gm.__setitem__("chat", f))
    return [[f"1. Nhờ Qwen nghĩ cảnh · ví dụ «{item['i']}»", ask],
            ["2. Gửi Vidgen vẽ (Qwen-Image) = cảnh Qwen vừa nghĩ + câu phong cách", f"{item['scene']}, {gm['STYLE']}"],
            ["Cấm vẽ (gửi kèm) · khổ 16:9, chất lượng medium", gm["NEG"]]]


def tip_prompts():
    tg = source("ipa/tips_gen.py", {"SHOTS", "ORIGIN_WORDS", "problems", "make"})
    ask = caught(lambda: tg["make"]("break the ice", "to make people feel relaxed when they first meet",
                                    ["He told a joke to break the ice.", "A game is a good way to break the ice."]),
                 lambda f: tg.__setitem__("chat", f))
    return [["Nhờ Qwen viết mẹo nhớ · ví dụ «break the ice»", ask]]


def song_prompts():
    path = os.path.expanduser("~/vidgen-render/music/songs/43c5036a7a684d0eab9c3922e1d8840b/req.json")
    r = json.load(open(path, encoding="utf-8"))
    return [[f"Kiểu nhạc gửi ACE-Step · {r['duration']} giây, nhịp {r['bpm']}, tiếng {r['vocal_language']}", r["caption"]],
            ["Lời bài hát gửi kèm", r["lyrics"]]]


def collect():
    out, errors = {}, []

    def add(keys, make):
        try:
            got = make()
            for k, v in zip(keys, got if len(keys) > 1 else [got]):
                out[k] = v
        except Exception as e:                                  # một bước lỗi không làm mất các bước khác
            errors.append(f"{'/'.join(keys)}: {type(e).__name__} {e}")

    add(["script"], script_prompts)
    add(["portraits", "frames", "clips", "live"], picture_prompts)
    add(["creation"], creation_prompts)
    add(["web"], web_prompts)
    add(["pictures"], ink_prompts)
    add(["ipa"], tip_prompts)
    add(["song"], song_prompts)
    for line in errors:
        print("câu lệnh lỗi —", line, file=sys.stderr)
    return out


if __name__ == "__main__":
    print(json.dumps(collect(), ensure_ascii=False))
