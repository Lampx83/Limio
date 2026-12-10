"""Chân dung cử động cho nhân vật Book 2–35 (thầy 10/12/2026: «phải làm cho tất cả các book»).

Khoá `fam-<id>_b<N>-c2` làm clip từ chân dung `nv_<id>_b<N>`. Người của Book 1 giữ nét diễn đã duyệt (worker.FAMILY_MOVE);
người chưa có thì lấy nét diễn theo lứa tuổi. Không tả quần áo: mỗi Book một bộ khác, chân dung đã mang sẵn.
"""
import re

from series_cast import SERIES

CAST = {c["id"]: c for c in SERIES}
FEMALE = re.compile(r"\b(girl|woman|grandmother|policewoman)\b", re.I)
PET_KIND = {"marmalade": "cat", "biscuit": "dog", "pepper": "parrot", "clover": "pony"}
MOVES = {
    "girl": "tilts the head with a curious look, eyes wide, then breaks into a big bright grin and nods happily",
    "boy": "raises the eyebrows high in surprise, then breaks into a wide toothy grin and nods eagerly",
    "woman": "turns the head a little to one side as if listening, then smiles warmly with the eyes crinkling and gives a friendly nod",
    "man": "raises one eyebrow thoughtfully, then breaks into a broad good-natured smile and gives a slow nod",
    "old woman": "closes the eyes contentedly, then opens them with a warm twinkle and a gentle knowing nod",
    "old man": "raises the bushy eyebrows with a twinkle as if remembering a funny story, then chuckles softly",
    "cat": "blinks slowly, the ears flick toward a sound, the head turns to look, then looks back calmly",
    "dog": "tilts the head to one side with the ears perked up, blinks, then pants happily",
    "parrot": "tilts the head quickly from one side to the other, ruffles the feathers and blinks",
    "pony": "flicks the ears, shakes the shaggy mane gently and blinks slowly",
}


def base_of(who):
    """rosie_b7 → rosie."""
    return re.sub(r"_b\d+$", "", who)


def kind_of(base):
    if base in PET_KIND:
        return PET_KIND[base]
    c = CAST[base]
    age, female = int(c["age"]), bool(FEMALE.search(c["look"]))
    if age < 18:
        return "girl" if female else "boy"
    return ("old " if age >= 60 else "") + ("woman" if female else "man")


def subject_of(base):
    kind = kind_of(base)
    return {"girl": "the girl", "boy": "the boy", "woman": "the woman", "man": "the man",
            "old woman": "the old woman", "old man": "the old man"}.get(kind, f"the {kind}")


def is_pet(base):
    return base in PET_KIND


def act_of(base, known):
    """Nét diễn: của chính người đó nếu Book 1 đã có, không thì theo loại."""
    return known.get(base) or MOVES[kind_of(base)]
