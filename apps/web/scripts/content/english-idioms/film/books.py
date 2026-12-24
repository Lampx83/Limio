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
PETS = {"biscuit": "dog", "marmalade": "cat", "pepper": "parrot", "clover": "pony"}

# Chữ A/B/C đứng trần trong lời tả là chỗ của nhân vật mà Qwen quên ngoặc nhọn (13/12/2026: thành người thừa trong tranh).
# «A» còn là mạo từ: chỉ coi là nhân vật khi sau nó không phải danh từ, tính từ (dấu câu, liên từ, giới từ, động từ, trạng từ).
BARE = re.compile(r"(?<![A-Za-z{\-'’])([ABC])(?![A-Za-z}\-])")
AFTER_NAME = set("and or who while to with at in on from by off up is was a an the alone together dropped drop dance jump walk stand sit feel laugh smile fall see think look run go win lose try know cry relax".split())
ADJECTIVE_LY = set("curly early friendly lovely ugly silly holly lonely chilly woolly prickly".split())
NOUN_S = set("bus glass dress compass grass cactus canvas gas pants scissors jeans stairs".split())


def mark_bare(text):
    """«A holds … while B holds …» → «{A} holds … while {B} holds …»; mạo từ «A gust», «A small dog» giữ nguyên."""
    def swap(m):
        if m.group(1) == "A":
            found = re.match(r"\s+([a-z]+(?:-[a-z]+)*)", text[m.end():])
            nxt = found.group(1) if found else None
            verb = nxt and (nxt in AFTER_NAME or nxt.endswith("ing") or nxt.endswith("ly") and nxt not in ADJECTIVE_LY
                            or nxt.endswith("s") and "-" not in nxt and nxt not in NOUN_S)
            if nxt and not verb:
                return "A"
        return "{%s}" % m.group(1)
    return BARE.sub(swap, text)


def base(who):
    """"arthur_b3" → "arthur"; "arthur" → "arthur"."""
    m = VARIANT.match(who)
    return m.group("base") if m else who


def has(who_list, name):
    """Có nhân vật `name` (bản gốc hay bản trang phục riêng của một Book) trong danh sách."""
    return any(base(w) == name for w in who_list)


def name_missing(img, who, outfits):
    """Lời tả phải gọi đủ mọi nhân vật trong `who`: thiếu một người mà vẫn đếm đủ thì máy vẽ chép thêm người khác (13/12/2026, bai606d-P)."""
    head, sep, count = img.rpartition("; exactly ")
    if not sep:
        head, count = img, ""
    extra = []
    for w in who:
        tag = outfits[base(w)]["tag"]
        if tag.lower() in head.lower():
            continue
        noun = re.split(r" (?:in|with|wearing) ", tag)[0].split()[-1]
        short = re.search(rf"\bthe {re.escape(noun)}\b(?![\w'’])(?! (?:in|with|wearing) )", head, re.I)       # gọi tắt «The grandfather»
        if short:
            head = head[:short.start()] + tag + head[short.end():]
            continue
        verb = {"dog": "sits close by", "cat": "sits close by", "parrot": "perches close by", "pony": "stands close by"}.get(PETS.get(base(w)))
        extra.append(f"and {tag} {verb or 'stands close by and smiles'}")
    if extra:
        head = f"{head.rstrip(' .')}, {', '.join(extra)}"
    return head + sep + count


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


# Máy vẽ biến «phồng má», «chu môi» thành cái mõm (13/12/2026): thay bằng cử chỉ giữ nguyên hình miệng, cho cả ảnh lẫn clip
MOUTH = ((re.compile(r"\bpuff(s|ing)? (?:out )?(?:(?:his|her|their|its) )?cheeks(?: out)?", re.I), {None: "breathe out", "s": "breathes out", "ing": "breathing out"}),
         (re.compile(r"\bpout(s|ing)?\b", re.I), {None: "frown", "s": "frowns", "ing": "frowning"}))


def calm_mouth(text):
    for pattern, forms in MOUTH:
        text = pattern.sub(lambda m: forms[m.group(1) and m.group(1).lower()], text)
    return text


# Câu thoại phải vang lên ngay đầu clip; lời tả bảo nín thở hay lặng lẽ thì LTX để nhân vật im tới giây 5–8 (24/12/2026: bai617b-c4 trượt 43 lần)
BREATH = re.compile(r"\b(?:hold|take)(s?) (?:(?:a|an|his|her|their|its|one) )?(?:deep |long |big )?breath\b", re.I)
SILENTLY = re.compile(r"\s*\bsilently\b", re.I)


def ready_to_speak(text):
    return SILENTLY.sub("", BREATH.sub(r"look\1 on closely", text)).strip()


def shots_of(film):
    from voices import S
    return [S(s["who"], s["ref"], calm_mouth(s["img"]), ready_to_speak(calm_mouth(s["before"])), s["voice"], s["en"], "", calm_mouth(s["after"])) for s in film["shots"]]


TAGS = {}                                                   # mã nhân vật (rosie_b6) → cụm tả trong đề vẽ


def once(img, who):
    """Gọi mỗi nhân vật bằng cả cụm tả một lần; lần sau gọi tắt («the girl»): tả đủ hai lần thì máy vẽ hay vẽ người đó thành hai (14/12/2026)."""
    tags = [TAGS[w] for w in who if w in TAGS]
    heads = {t: re.split(r" (?:in|with|wearing) ", t)[0] for t in tags}
    for tag, head in heads.items():
        if list(heads.values()).count(head) > 1: continue
        noun = head.split()[-1]
        short = f"the {noun}" if sum(h.split()[-1] == noun for h in heads.values()) == 1 else head
        first = re.search(re.escape(tag), img, re.I)
        if first:
            img = img[:first.end()] + re.sub(re.escape(tag), lambda m: short, img[first.end():], flags=re.I)
    return img


def add_films(lesson_films):
    """Thêm phim Book 2–35 vào LESSON_FILMS (cùng dạng Book 1)."""
    for data in load().values():
        for code, f in data.get("films", {}).items():
            TAGS.update({w: data["outfits"][base(w)]["tag"] for s in f["shots"] for w in s["who"] if base(w) in data.get("outfits", {})})
            lesson_films[code] = dict(idiom=f["idiom"], literal="", vi="", en=f["en"], hl=f["hl"], sense_en=f["sense_en"], ask_en=f["ask_en"],
                                      shots=shots_of(f))


# Con vật hay thú bông mà đề nhắc tới ngoài dàn nhân vật: máy soát đếm cả chúng (13/12/2026)
OTHER_ANIMALS = set(("duck ducks duckling ducklings swan swans gull gulls pigeon pigeons bird birds fish goldfish squirrel squirrels rabbit rabbits butterfly butterflies "
                     "bee bees frog frogs turtle turtles retriever lamb lambs chick chicks chicken chickens hen hens rooster cow cows sheep goat goats pig pigs "
                     "deer fox owl mouse mice snail snails crab crabs seagull seagulls bear bears lion elephant monkey giraffe zebra "
                     # thiếu một con là máy soát đòi đúng số, khung có con đó trượt mãi (bọ, cá voi: 15/12/2026)
                     "ant ants beetle bug bugs ladybug ladybugs caterpillar dragonfly cricket crocodile crow crows dolphin donkey elephants goats hippo lions monkeys peacock penguin pigs seal snake spider turkey whale wolf wolves").split())
PET_WORDS = {"dog": "dog dogs puppy puppies mongrel retriever", "cat": "cat cats kitten kittens", "parrot": "parrot parrots bird birds", "pony": "pony ponies horse horses"}
DOLL = re.compile(r"\b(?:dolls?|mannequins?|statue of|gnomes?|scarecrows?|snowman|figurines?)\b", re.I)          # máy soát đếm cả những thứ này là người, hỏi cách khác vẫn đếm
STUFFED = re.compile(r"\b(?:teddy|plush|stuffed|soft toy(?! (?:car|truck|ball|box|block)))", re.I)


def extra_animals(film, i, who):
    """Đề của cảnh i (và khung nguồn nó sửa từ đó) có con vật hay thú bông ngoài dàn không."""
    shots = film["shots"]
    texts = [shots[i].get("img") or ""]
    ref = shots[i].get("ref")
    order = ("den", "F", "T", "P")                                 # thứ tự khung trong một phim (book_gen.FRAMES)
    if ref in order: texts.append(shots[order.index(ref)].get("img") or "")
    text = " ".join(t.rpartition("; exactly ")[0] or t for t in texts)
    own = {w for who_ in who for w in PET_WORDS.get(PETS.get(base(who_)), "").split()}
    words = set(re.findall(r"[a-z]+", text.lower()))
    every = OTHER_ANIMALS | {w for group in PET_WORDS.values() for w in group.split()}
    return bool((words & every) - own or STUFFED.search(text))


def head(film, i):
    """(người, con vật) máy soát đòi ở cảnh i."""
    people, animals = film["heads"][i]
    shots = film.get("shots") or []
    who = (shots[i]["who"] or shots[0]["who"]) if i < len(shots) else []
    pets = sum(1 for w in who if base(w) in PETS)
    # thú không thuộc dàn là vật nền (vịt ở hồ, «duck call»): máy đếm cả đàn, nên không đòi đúng số
    extra = i < len(shots) and extra_animals(film, i, who)
    if i < len(shots) and DOLL.search(shots[i].get("img") or ""): people = (people, people + 1)
    return (people, (pets, 99) if shots and (animals > pets or extra) else animals)


def heads():
    """{phim: [(người, con vật) × 4 khung]} cho máy soát (soat.EXPECT)."""
    out = {}
    for data in load().values():
        for code, f in data.get("films", {}).items():
            out[code] = [head(f, i) for i in range(len(f["heads"]))]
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




def portrait_prompt(outfit, pet=False):
    if pet:
        return (f"Keep exactly the same animal, the same face, fur or feathers, markings, body shape and art style. Change only the collar or accessory to: {outfit}. "
                "The same plain soft warm studio backdrop, the animal shown whole, facing the camera.")
    # Chỉ tả điều muốn thấy. Câu cũ «giữ nguyên râu và kính» áp cho mọi người, nên máy vẽ thêm râu, kính cho cả trẻ con và phụ nữ (thầy 10/12/2026)
    return (f"Keep exactly the same character as in the picture: the same face and head, the same hair, skin and age, the same body shape, pose and art style. "
            f"Change only the clothes to: {outfit}. "
            "The same plain soft warm studio backdrop, the character shown from head to knees, facing the camera.")
