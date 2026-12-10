"""Cho Qwen NHÌN từng tranh mực đang trên bài web: có đúng thành ngữ không, có chữ số, có gì không hợp trẻ em, có vẽ hỏng không.
(thầy 10/12/2026: «rà soát các ảnh mực khác có bị nhầm không»)

Chạy trên 232:  python3 soat_tranh.py --urls                      # in địa chỉ tranh; 232 không với tới limio.vn nên tải ở 224 rồi chép sang
               python3 soat_tranh.py <ra.json> <thư mục tranh>     # chạy lại được, tranh đã soát thì bỏ qua

Máy soát chỉ khoanh vùng: tranh bị đánh dấu phải có người xem lại trước khi vẽ lại.
"""
import json
import os
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "film")]
import build_xem  # noqa: E402
import soat  # noqa: E402


def question(name, meaning):
    return (f"This ink-and-watercolour drawing illustrates the English idiom «{name}» (meaning: {meaning}) in a course for children aged 6 and up.\n"
            "Look carefully and answer with JSON only:\n"
            '{"shows": "one short sentence saying what is in the picture",\n'
            ' "fits": true if a reasonable teacher would accept it as a picture of either the literal words or the meaning of this idiom, otherwise false,\n'
            ' "text": "letters, words or numbers visibly drawn in the picture, or empty string",\n'
            ' "unsuitable": "alcohol, smoking, weapons, blood, injury, death, nudity, pregnancy, romance or anything frightening for a young child, or empty string",\n'
            ' "broken": "obvious drawing mistakes such as extra arms, legs or heads or fused bodies, or empty string"}')


def pictures():
    for lesson in json.load(open(build_xem.LESSONS, encoding="utf-8")):
        number = re.match(r"Lesson (\d+) ·", lesson["title"])
        if not number or not lesson["module"].startswith("Book "):
            continue
        body = build_xem.lesson_parts(lesson)["body"]
        for k, (name, section) in enumerate(build_xem.read_sections(body or ""), 1):
            found = build_xem.parse_idiom(section)
            if found.get("picture"):
                yield f"{number[1]}.{k}", name, found.get("meaning") or "", found["picture"]


def main():
    if sys.argv[1] == "--urls":
        print("\n".join(p[3] for p in pictures()))
        return
    out_path, folder = sys.argv[1], sys.argv[2]
    done = json.load(open(out_path, encoding="utf-8")) if os.path.exists(out_path) else {}
    todo = [p for p in pictures() if done.get(p[0], {}).get("url") != p[3]]
    print("cần soát", len(todo), "tranh", flush=True)
    lock = threading.Lock()

    def one(item):
        code, name, meaning, url = item
        try:
            seen = soat.look(soat._jpeg(os.path.join(folder, os.path.basename(url))), question(name, meaning))
            if not isinstance(seen, dict) or "fits" not in seen:
                return
        except Exception as e:                                  # một tranh lỗi mạng thì lần chạy sau soát lại
            print("lỗi", code, type(e).__name__, flush=True)
            return
        with lock:
            done[code] = dict(name=name, url=url, **{k: seen.get(k) for k in ("shows", "fits", "text", "unsuitable", "broken")})
            with open(out_path + ".tmp", "w", encoding="utf-8") as f:
                json.dump(done, f, ensure_ascii=False, indent=1)
            os.replace(out_path + ".tmp", out_path)
            if len(done) % 100 == 0:
                print("đã soát", len(done), flush=True)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, todo))
    bad = {k: v for k, v in done.items() if v.get("fits") is False or v.get("text") or v.get("unsuitable") or v.get("broken")}
    print("XONG", len(done), "tranh;", len(bad), "tranh cần xem lại")


if __name__ == "__main__":
    main()
