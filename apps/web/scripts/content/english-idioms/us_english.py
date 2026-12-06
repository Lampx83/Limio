"""Chuyển chữ và mô tả của Book 1 sang kiểu Mỹ (thầy chốt 06/12/2026: English Idioms đặt ở nước Mỹ).

Chỉ sửa CHỮ trong nguồn (kịch bản phim, hồ sơ nhân vật, hội thoại, nội dung sách). KHÔNG dựng lại ảnh, phim, sách đã có,
và không đẩy lên prod / 232: việc đó chờ thầy quyết (xem `us_english.md`).

  python3 us_english.py            # ghi đè các tệp trong DANH_SACH, in bảng đếm
  python3 us_english.py --dry      # chỉ đếm, không ghi

Hai nhóm luật:
  CHUNG  — chính tả Mỹ (neighbour→neighbor…), áp cho mọi tệp nội dung dạy.
  PHIM   — từ vựng đời sống Anh→Mỹ trong MÔ TẢ cảnh/nhân vật (jumper→sweater, pavement→sidewalk…), chỉ áp cho film/*.py
           và talk/nha-rosie. KHÔNG áp cho nhãn từ vựng «British/American» của thành ngữ trong nội dung sách.
Giữ nguyên: tên chú chó «Biscuit», thành ngữ «mum's the word», «spill the tea» (đều dùng tốt ở Mỹ).
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def _case(src: str, dst: str) -> str:
    if src.isupper() and len(src) > 1:
        return dst.upper()
    if src[:1].isupper():
        return dst[:1].upper() + dst[1:]
    return dst


def _w(pattern: str, repl: str, flags=re.I):
    rx = re.compile(pattern, flags)
    return (rx, lambda m, r=repl: _case(m.group(0), r))


# Chính tả Mỹ — an toàn cho mọi tệp.
CHUNG = [
    _w(r"neighbour", "neighbor"),
    _w(r"colour", "color"),
    _w(r"(?<!Everyday )favourite", "favorite"),  # tên Book «Everyday Favourites» là tên công khai (module prod, trang giới thiệu): chờ thầy quyết
    _w(r"honour", "honor"),
    _w(r"recognis", "recogniz"),
    _w(r"realis(?=e|ed|es|ing|ation)", "realiz"),
    _w(r"organis(?=e|ed|es|ing|ation)", "organiz"),
    _w(r"\bgrey(?=\b|ing|ish)", "gray"),
    _w(r"\bcosy\b", "cozy"),
    _w(r"\bcentre\b", "center"),
    _w(r"\bprogramme\b", "program"),
    _w(r"\bpyjamas\b", "pajamas"),
    _w(r"\bmummy\b", "mommy"),
    # «mum» đơn lẻ → mom, trừ thành ngữ «mum's the word».
    (re.compile(r"\b[Mm]um\b(?!'s the word)"), lambda m: "Mom" if m.group(0)[0] == "M" else "mom"),
]

# Từ vựng đời sống trong mô tả cảnh / nhân vật.
PHIM = [
    _w(r"\bBlack British\b", "Black American", 0),
    (re.compile(r"\bBritish\b"), lambda m: "American"),
    _w(r"\bjumper\b", "sweater"),
    _w(r"\btrainers\b", "sneakers"),
    _w(r"\bdungarees\b", "overalls"),
    _w(r"\bwellington boots\b", "rubber boots"),
    _w(r"\bwellingtons?\b", "rubber boots"),
    _w(r"\ba plaster on\b", "a bandage on"),
    _w(r"\bfringe\b", "bangs"),
    _w(r"\bbraces\b", "suspenders"),
    _w(r"\bwaistcoat\b", "vest"),
    _w(r"\btrouser suit\b", "pantsuit"),
    _w(r"\btracksuit jacket\b", "track jacket"),
    _w(r"\bfootball boots\b", "soccer cleats"),
    _w(r"\bfootball shirt\b", "soccer jersey"),
    _w(r"\bfootball team\b", "soccer team"),
    _w(r"\ba football\b", "a soccer ball"),
    _w(r"\bthe football\b", "the soccer ball"),
    _w(r"\bfootball\b", "soccer ball"),
    _w(r"\bgreengrocer\b", "produce seller"),
    _w(r"\bblack London-style taxi\b", "yellow taxi"),
    _w(r"\bLondon-style taxi\b", "yellow taxi"),
    _w(r"\bdouble-decker bus\b", "city bus"),
    _w(r"\bpavement\b", "sidewalk"),
    _w(r"\btorch\b", "flashlight"),
    _w(r"\bcrisps\b", "chips"),
    _w(r"\bhigh-visibility vest\b", "safety vest"),
    _w(r"\bpolice hat\b", "police cap"),
    _w(r"\bEnglish cottage kitchen\b", "American farmhouse kitchen"),
    _w(r"\bEnglish cottage garden\b", "American backyard garden"),
    _w(r"\bEnglish cottages\b", "American farmhouses"),
    _w(r"\bwarm cottage kitchen\b", "warm farmhouse kitchen"),
    _w(r"\bbirthday tea\b", "birthday party"),
    _w(r"\bmiss tea\b", "miss dinner"),
    # Món ăn «biscuit» → cookie. KHÔNG đụng "biscuit" làm khoá nhân vật (S(["biscuit"], …)) hay tên chó «Biscuit».
    _w(r"plate of biscuits", "plate of cookies", 0),
    _w(r"heart-shaped biscuit", "heart-shaped cookie", 0),
    _w(r"giant heart biscuit", "giant heart cookie", 0),
    _w(r"\bsmall flat kitchen\b", "small apartment kitchen"),
    _w(r"\ba flat kitchen\b", "an apartment kitchen"),
    _w(r"\ba bright flat,", "a bright apartment,"),
    _w(r"\bcottage\b", "farmhouse"),
]

FILM_FILES = [
    "film/series_cast.py",
    "film/voices.py",
    "film/lessons.py",
    "film/book1.py",
    "talk/talk.json",
    "nha-rosie.json",
]
CHUNG_ONLY_FILES = [
    "book/source/book1.json",
    "syllabus/newtext_fixes.json",
]


def apply(text: str, rules) -> tuple[str, int]:
    n = 0
    for rx, fn in rules:
        text, k = rx.subn(fn, text)
        n += k
    return text, n


def main() -> int:
    dry = "--dry" in sys.argv
    total = 0
    for rel in FILM_FILES + CHUNG_ONLY_FILES:
        p = HERE / rel
        if not p.exists():
            print(f"{rel}: không có tệp")
            continue
        old = p.read_text(encoding="utf-8")
        rules = CHUNG + PHIM if rel in FILM_FILES else CHUNG
        new, n = apply(old, rules)
        total += n
        print(f"{rel}: {n} chỗ")
        if n and not dry:
            p.write_text(new, encoding="utf-8")
    print("tổng", total, "(dry)" if dry else "")
    return 0


if __name__ == "__main__":
    sys.exit(main())
