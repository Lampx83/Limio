"""Mặt, tóc, râu của từng nhân vật người, chép từ chân dung (không phải từ `look` cũ: chân dung vẽ ra có chỗ khác lời tả).

Mũ ông Joe thay theo Book (JOE_HATS); mũ ông Arthur thì Book nào cũng có. Áo thì lời tả cảnh đã ghi.
Lời tả cảnh chỉ gọi người bằng dáng và áo («the doctor in a sky blue lab coat»), không nói nam hay nữ, tóc râu ra sao, nên máy vẽ
hay ghép áo người này với mặt người kia (27/12/2026: vẽ lại 6 khung sai người, 5 khung vẫn lẫn).
"""
import re

import books

FACES = {
    "rosie": "a seven-year-old girl with short curly brown hair",
    "arthur": "a man of seventy-two with a short white beard, short grey hair and a flat cap",
    "june": "a small round grandmother with fluffy white hair in a bun and half-moon glasses",
    "pennington": "a thin woman of sixty-three with tall purple hair and pointed turquoise glasses",
    "joe": "a big man of sixty-one with a bushy white beard, a white mustache and {hat}",
    "oscar": "a nine-year-old boy with brown skin, black curly hair and big round glasses",
    "tilly": "an eight-year-old girl with white-blonde hair in one high white-blonde ponytail",
    "alfie": "a tiny four-year-old boy with ginger curls and blue eyes",
    "grace": "a woman of thirty-five with strawberry blonde hair in one long braid of the same colour over her shoulder",
    "nina": "a petite woman of twenty-nine with dark brown hair in a bun, a pencil in the bun and big round glasses",
    "dani": "a woman of thirty-one with dark brown hair in a ponytail",
    "ivy": "an eleven-year-old girl with orange-red hair in two short braids",
    "marcus": "a Black man of thirty-six with very short black hair and a full black beard",
    "jasper": "a fifteen-year-old boy with messy black hair falling over one eye",
    "pike": "a man in his fifties with a broad square face, swept-back salt-and-pepper hair and a grey mustache, no beard",
    "ben": "a broad man of forty with short ginger hair and a ginger beard",
    "amara": "a Black woman of forty-four with short curly silver-black hair and red glasses",
    "harper": "a woman in her fifties with smooth silver hair in a low bun",
    "dalton": "a tall Black man of forty-seven with a short grey beard and glasses pushed up on his short hair",
    "leo": "a lanky young man of twenty-three with messy dark blond hair and a clean-shaven long face",
    "penny": "a woman of thirty-three with a smooth orange-red bob",
    "claire": "a woman in her late thirties with chestnut brown hair in a ponytail and side bangs",
    "maya": "a young Black woman of twenty-two with long black braids tied in a high bun",
    "hobbs": "a short round man of fifty-eight with thin grey hair, a big grey mustache and a grey beard",
}

JOE_HATS = {"joe_b9": "a yellow flat cap", "joe_b27": "a cream headscarf", "joe_b35": "a brown flat cap"}


def tie(img, who, numbered):
    """Chèn mặt mũi ngay sau lần đầu cảnh gọi tên từng người: «the doctor in a sky blue lab coat (reference picture 1, a Black woman…)».
    Không viết thành câu riêng: cả cụm tả lặp lần hai thì máy vẽ người đó thành hai (books.once).
    `numbered`: ảnh mẫu là các chân dung xếp đúng thứ tự `who`, không phải khung trước."""
    for n, w in enumerate(who, 1):
        face, tag = FACES.get(books.base(w)), books.TAGS.get(w)
        if not face or not tag: continue
        face = face.replace("{hat}", JOE_HATS.get(w, "a wide straw hat"))
        note = f" ({f'reference picture {n}, ' if numbered and n <= 3 else ''}{face})"
        img = re.sub(re.escape(tag) + r"(?!['\w])", lambda m: m.group(0) + note, img, count=1, flags=re.I)
    return img
