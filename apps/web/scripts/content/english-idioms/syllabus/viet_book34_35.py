"""Chữ và đề cảnh cho cụm của Book mới (mặc định Book 34–35; đưa tên tệp Book khác), chưa lên web, để vẽ tranh mực và đọc tiếng. Chạy trên 232, chạy lại được:

    python3 viet_book34_35.py [book36.json]   # cạnh syllabus.json, newtext.json; ra <tên tệp Book>-media.json

Mỗi cụm: câu ví dụ theo đúng lời dặn và luật của newtext.py (cụm đã có trong newtext.json thì giữ), đề cảnh theo lời dặn của media/gen_media.py.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import newtext as nt
from qwenlib import ask_json

HERE = Path(__file__).resolve().parent
BOOK = sys.argv[1] if len(sys.argv) > 1 else "book34-35.json"
OUT = HERE / f"{Path(BOOK).stem}-media.json"


def scene_prompt(item, why=""):
    return ('Write ONE image prompt (English, 25-45 words) for an illustration of the idiom "%s" (meaning: %s).\n' % (item["i"], item["m"])
            + "Show a single simple, funny, easy-to-read scene: either the literal image of the idiom, or one clear figure acting out its meaning.\n"
            "One main subject (an object, animal or person) plus at most two small props; friendly expression; clean uncluttered composition.\n"
            "Rules: no text, no letters, no numbers, no signs, no speech bubbles, no words like caption/label/lettering/writing; no brand names; "
            "nothing violent or sexual; suitable for children (no weapons, alcohol, smoking, injury or death).\n"
            'Reply with JSON only: {"scene": "..."}' + (f"\nYour previous answer was rejected: {why}" if why else ""))


def scene_problems(got):
    words = str(got.get("scene", "")).split()
    return [] if 15 <= len(words) <= 60 else ["scene must be 25-45 words"]


def main():
    lessons = json.loads((HERE / "syllabus.json").read_text())["lessons"]
    wanted = {l["n"] for l in json.loads((HERE / BOOK).read_text())["lessons"]}
    items = [(l["n"], i) for l in lessons if l["n"] in wanted for i in l["idioms"]]
    path = HERE / "newtext.json"
    text = json.loads(path.read_text())
    out = json.loads(OUT.read_text()) if OUT.exists() else {}

    def one(pair):
        n, item = pair
        key = item["id"]
        if key in out:
            return key, out[key], text["idioms"].get(key)
        words = text["idioms"].get(key) or nt.ask(lambda why: nt.idiom_prompt(item, why), lambda g: nt.idiom_problems(item["i"], g))
        scene = nt.ask(lambda why: scene_prompt(item, why), scene_problems)
        if not (words and scene):
            return key, None, words
        return key, dict(id=key, lesson=n, i=item["i"], m=item["m"], examples=words["examples"], scene=scene["scene"].strip()), words

    bad = []
    with ThreadPoolExecutor(6) as pool:
        for key, entry, words in pool.map(one, items):
            if words:
                text["idioms"][key] = words
            if entry:
                out[key] = entry
                OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1))
            else:
                bad.append(key)
    path.write_text(json.dumps(text, ensure_ascii=False, indent=1))
    print(f"xong {len(out)}/{len(items)}; chưa đạt: {bad}")


if __name__ == "__main__":
    main()
