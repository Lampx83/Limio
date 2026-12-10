"""Phim Book 2–35 (thầy 09/12/2026: «làm hết cho 33 book» — danh mục có 35 Book): kịch bản sinh bằng Qwen (book_gen.py), lưu ở books/bNN.json.

Book b gồm Lesson 5b-4 … 5b; Lesson n mang mã bai{600+n}, phim a–f theo thứ tự thành ngữ trong bài (như Book 1).
Mỗi Book có trang phục riêng: nhân vật `arthur` của Book 3 là `arthur_b3`, chân dung `nv_arthur_b3` (sửa ảnh từ chân dung gốc, chỉ đổi quần áo).

Tệp này chỉ đọc JSON và đăng ký vào các bảng sẵn có; không import series_cast/lessons (tránh vòng tròn), nên truyền bảng vào hàm.
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, "books")
VARIANT = re.compile(r"^(?P<base>[a-z]+)_b(?P<book>\d+)$")


def base(who):
    """"arthur_b3" → "arthur"; "arthur" → "arthur"."""
    m = VARIANT.match(who)
    return m.group("base") if m else who


def has(who_list, name):
    """Có nhân vật `name` (bản gốc hay bản trang phục riêng của một Book) trong danh sách."""
    return any(base(w) == name for w in who_list)


def load():
    """{số Book: dữ liệu} của mọi tệp books/bNN.json có sẵn."""
    out = {}
    if not os.path.isdir(DIR):
        return out
    for name in sorted(os.listdir(DIR)):
        m = re.fullmatch(r"b(\d+)\.json", name)
        if m:
            with open(os.path.join(DIR, name), encoding="utf-8") as f:
                out[int(m.group(1))] = json.load(f)
    return out


def shots_of(film):
    from voices import S
    return [S(s["who"], s["ref"], s["img"], s["before"], s["voice"], s["en"], "", s["after"]) for s in film["shots"]]


def add_films(lesson_films):
    """Thêm phim Book 2–35 vào LESSON_FILMS (cùng dạng Book 1)."""
    for data in load().values():
        for code, f in data.get("films", {}).items():
            lesson_films[code] = dict(idiom=f["idiom"], literal="", vi="", en=f["en"], hl=f["hl"], sense_en=f["sense_en"], ask_en=f["ask_en"],
                                      shots=shots_of(f))


def heads():
    """{phim: [(người, con vật) × 4 khung]} cho máy soát (soat.EXPECT)."""
    out = {}
    for data in load().values():
        for code, f in data.get("films", {}).items():
            out[code] = [tuple(h) for h in f["heads"]]
    return out


def register_cast(by_key, keep_only):
    """Đăng ký chân dung theo trang phục của từng Book: `nv_<id>_b<N>` sửa từ chân dung gốc `nv_<id>`."""
    for book, data in load().items():
        for who, o in data.get("outfits", {}).items():
            key = f"nv_{who}_b{book}"
            src = by_key.get("nv_" + who)
            if not src:
                continue
            by_key[key] = dict(id=f"{who}_b{book}", name=src["name"], voice=src.get("voice", ""), ref="nv_" + who, look=o["tag"], role=src.get("role", ""), age=src.get("age", ""))
            keep_only[f"{who}_b{book}"] = portrait_prompt(o["outfit"], pet=who in PETS)


PETS = ("biscuit", "marmalade", "pepper", "clover")


def portrait_prompt(outfit, pet=False):
    if pet:
        return (f"Keep exactly the same animal, the same face, fur or feathers, markings, body shape and art style. Change only the collar or accessory to: {outfit}. "
                "The same plain soft warm studio backdrop, the animal shown whole, facing the camera.")
    # Chỉ tả điều muốn thấy. Câu cũ «giữ nguyên râu và kính» áp cho mọi người, nên máy vẽ thêm râu, kính cho cả trẻ con và phụ nữ (thầy 10/12/2026)
    return (f"Keep exactly the same character as in the picture: the same face and head, the same hair, skin and age, the same body shape, pose and art style. "
            f"Change only the clothes to: {outfit}. "
            "The same plain soft warm studio backdrop, the character shown from head to knees, facing the camera.")
