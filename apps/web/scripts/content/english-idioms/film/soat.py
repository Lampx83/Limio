"""Soát khung và clip của Video nhà Rosie rồi quyết định sinh lại (05/12/2026).

Khung: cho Qwen đếm người, con vật, chữ số rồi so với kịch bản (bảng EXPECT) — hỏi «ảnh có đúng kịch bản không» thì máy bắt bẻ
dáng đứng mà bỏ lọt người bị vẽ đôi. Clip: Whisper nghe lại câu thoại, Qwen tìm phụ đề bị vẽ vào hình.
Không đạt thì đổi hạt giống (tối đa TRIES lần), kéo theo những mục đã dựng từ nó. Hết lượt thì leo thang MỘT vòng: vẽ lại cả khung
nguồn rồi cho thêm TRIES lượt; vẫn hỏng thì nghỉ AGAIN_AFTER giây rồi làm lại từ đầu (thư tiến độ có ghi, xem status232.blockers). Hết lượt vì lỗi máy
sinh (ComfyUI quá hạn...) thì chờ rồi thử lại mãi, mỗi vòng chờ lâu hơn.
Chữ trên biển hiệu, áp phích, xe buýt trong cảnh KHÔNG phải lỗi, chữ méo cũng vậy (thầy 14/12/2026); chỉ phụ đề vẽ chồng lên hình
mới tính (07/12: 3 clip bị chặn oan).
Clip gốc không bao giờ được có phụ đề (thầy 07/12/2026: «khi sinh video bằng LTX thì đừng cho phụ đề vào, phụ đề nếu cần thì đưa vào sau»):
soát phụ đề nhìn CẢ khung hình (không cắt dải đáy như khuôn video: LTX hay vẽ chữ đúng dải đó, bai601a-c4 lọt vì vậy) ở TEXT_AT
phần thời lượng clip. Phụ đề chỉ thêm ở bước ráp (VTT, vẽ chữ khi ghép).
Tay thừa (thầy 07/12: bai601a-c3 ông bố «bị 4 tay»): hỏi Qwen «mỗi người bao nhiêu tay» thì máy trả 2 cho mọi người, kể cả clip
hỏng. Bắt Qwen kê TỪNG bàn tay kèm chủ của nó rồi tự đếm (extra_hands): một chủ quá 2 tay, hay tổng quá 2 × số người, là hỏng.
Soát ở HANDS_AT (đầu, giữa, cuối clip) và trên khung. Thử 07/12 (bản đếm cả nhân vật hoạt hình có tay): bắt được clip 4 tay,
6 clip tốt không báo nhầm, kể cả clip củ khoai có tay — mẫu còn nhỏ, máy vẫn có thể lọt tay thừa.
Lời nhắc không ngoặc kép CHƯA đủ chặn phụ đề: clip bai601a-c3 sinh 07/12 bằng lời nhắc mới vẫn có «Beattful, Rosic makes perfect.»;
chặn thật vẫn là soát rồi sinh lại.
Soát bằng máy không bắt được mọi lỗi hình (dáng, ngón tay, trang phục).
"""
import base64, collections, functools, itertools, json, os, re, subprocess, time, urllib.request

from book1 import HEADS
import books
import loi
from lessons import FRAMES, LESSON_FILMS, split
from series_cast import BY_KEY

SEED, STEP, TRIES = 11, 10, 3
LATE_SEEDS = {21}     # hạt giống hay ra clip mở miệng muộn: 19/33 lượt nói sau 3,5 giây, hạt 11, 31, 61 chỉ 2–4 lượt mỗi hạt (books-film.log, 25/12/2026)
CLIP_TRIES = 5        # một clip phim sách quay hỏng ngần này lần thì thôi, để người xem (thầy 22/12/2026: bai607e-c2 quay 48 lần cùng một lỗi)
KEEP_FRAMES = False   # đang quay phim: không đường nào vẽ lại khung, lỗi thì bỏ qua cảnh (thầy 16/12/2026)
DRAWS = 5                                               # một khung trượt liền từ ngần này lần thì thôi vẽ ngay, nghỉ rồi mới thử lại (13/12)
EXTRA_SECONDS = 2                                        # clip vào vòng leo thang dài thêm: câu thoại 9–10 từ có thể không lọt trong 8 giây
MAX_SECONDS = 10                                         # vidgen-genai chỉ nhận clip 1–10 giây
# Thầy 10/12/2026: không bao giờ bỏ cuộc, lỗi thì chạy lại cho đến khi xong; chỉ dừng khi cần admin quyết.
RETRY_AFTER, LONGEST_WAIT = 1800, 6 * 3600              # lỗi máy sinh: chờ 30 phút, vòng sau chờ lâu hơn, nhiều nhất 6 giờ
AGAIN_AFTER = 6 * 3600                                  # hỏng hình quá số lượt: nghỉ 6 giờ rồi làm lại từ đầu
CROP = "scale=1920:-2,crop=1920:804:0:40"            # phần hình khuôn video giữ lại (templates/phim.py); ngoài đó người xem không thấy
HERE = os.path.dirname(os.path.abspath(__file__))
TEXT_AT = (0.15, 0.3, 0.45, 0.6, 0.75, 0.92)            # tìm phụ đề ở các phần này của thời lượng clip, trên cả khung hình
HANDS_AT = (0.05,) + TEXT_AT                             # đếm bàn tay từ gần đầu clip (khung đầu thường đúng, tay mọc thêm khi cử động)
REAL_AT = (0.25, 0.55, 0.85)                             # soát phi thực tế ở ba lúc; cần hai lúc cùng báo mới tính (một lần nhìn nhầm thì bỏ qua)
# Chỉ dùng để quét cho người xem (quet_chu.py --real), KHÔNG cho worker tự sinh lại: quét Book 1 ngày 09/12/2026 báo 35/120 clip, xem tay
# thì phần lớn báo nhầm (bát khoai đặt trên ghế, cốc nước trên bàn, mũ trên đầu, trái tim vẽ cố ý trong «love at first sight»).
DANGER = "trẻ em trong cảnh nguy hiểm"
TEXT, LIMBS = "có chữ vẽ vào hình", "thừa tay (một người có hơn hai bàn tay)"
REAL = "phi thực tế: đồ vật lơ lửng, hay tay dính vào tay áo, nhạc cụ, đồ vật"
BARS = "có dải đen ở mép hình"
BAR_DARK = 24                                            # độ sáng (dải video, đen = 16) của 90% điểm ảnh một dải mép 4% chiều cao


def _e(people, animals=0, digits=None):
    span = lambda v: v if isinstance(v, tuple) else (v, v)
    return {"people": span(people), "animals": span(animals), "digits": digits}


EXPECT = {                                            # đếm theo mô tả khung trong lessons.py
    "bai002a-den": _e(2, 1), "bai002a-F": _e(3), "bai002a-T": _e(3), "bai002a-P": _e(2, 1),
    "bai002b-den": _e(2, 0, {8}), "bai002b-F": _e(2), "bai002b-T": _e((2, 3)), "bai002b-P": _e(2),
    "bai002c-den": _e(2), "bai002c-F": _e(2), "bai002c-T": _e(2), "bai002c-P": _e(2),
    "bai002d-den": _e(1, 0, {6, 7}), "bai002d-F": _e(3), "bai002d-T": _e((1, 4)), "bai002d-P": _e(2, 1),
    "bai003a-den": _e(2, 1), "bai003a-F": _e(2), "bai003a-T": _e(2), "bai003a-P": _e(2),
    "bai003b-den": _e(1, 1), "bai003b-F": _e(2), "bai003b-T": _e(2), "bai003b-P": _e(3),
    "bai003c-den": _e(2, (1, 6)), "bai003c-F": _e(3), "bai003c-T": _e(3), "bai003c-P": _e(1, (1, 2)),
    "bai003d-den": _e(2, 1), "bai003d-F": _e(2), "bai003d-T": _e(2), "bai003d-P": _e(2),
    # Bài 1 mới (đề cương 6 thành ngữ)
    "bai501a-den": _e(3), "bai501a-F": _e(2), "bai501a-T": _e(2), "bai501a-P": _e(2),
    "bai501b-den": _e(2), "bai501b-F": _e(2), "bai501b-T": _e(2), "bai501b-P": _e(2),
    "bai501c-den": _e(2), "bai501c-F": _e(2), "bai501c-T": _e(2), "bai501c-P": _e(3),
    "bai501d-den": _e(2), "bai501d-F": _e(2), "bai501d-T": _e(2), "bai501d-P": _e(1, 1),
    "bai501e-den": _e(2), "bai501e-F": _e(2), "bai501e-T": _e(2), "bai501e-P": _e(2),
    "bai501f-den": _e(2), "bai501f-F": _e(2), "bai501f-T": _e(2), "bai501f-P": _e(1, 1),
}
EXPECT.update({f"{film}-{frame}": _e(*heads) for film, four in HEADS.items() for frame, heads in zip(FRAMES, four)})
ASK = ("Look carefully at this animation frame. Answer with JSON only: "
       '{"people": <number of human characters in the foreground; ignore a blurred background crowd and do not count reflections in mirrors>, '
       '"animals": <number of animals>, "numbers": [<every large digit visible as an object>], '
       '"subtitle": <true only if a caption or subtitle is overlaid on the picture, as lines of text that belong to no object; text on signs, posters, buses, books or clothes is NOT a subtitle>, '
       '"signs": <true if there is text on signs, posters, vehicles, books or clothes>, '
       '"child_in_danger": <true only if a child (not an adult) is in real danger: inside or reaching into an oven, standing beside an open oven '
       'or right beside a stove with a pot on it, touching fire or a hot stove, holding a sharp knife, climbing a tree or furniture, standing or sitting '
       'on a chair, stool, ladder or another high place, floating on water, or a long or heavy object such as a plank or a box is held above or right '
       'next to a small child\'s head>, '
       '"grandfather_cap": <true if an elderly man with a white beard is shown wearing a flat cap on his head, false if that man is bareheaded, null if there is no such man>, '
       '"grandfather_bushy_hair": <true if that elderly bearded man has big bushy, curly or frizzy white hair puffing out (for example around or under his cap), '
       'false if his hair is short and neat or hidden, null if there is no such man>}')
# Dải chữ giả kiểu trình phát video đè lên mép hình (bai637a-F, 14/12/2026): câu chung trả «không phụ đề» 8/8 lượt, câu riêng bắt đúng 8/8.
ASK_OVERLAY = ('Look only at the edges of this picture. Is there a flat bar or strip with writing or icons laid on top of the picture, like a video player, '
               'a toolbar, a title bar or a subtitle band, that is not an object inside the scene? Signs, banners, posters, books and clothes inside the '
               'scene do NOT count. Answer with JSON only: {"overlay": <true or false>}')
# Thầy 14/12/2026: «Vì đây là phim hoạt hình, thương hiệu ko có thật, vì vậy chữ méo vẫn ok». Máy không còn loại ảnh vì chữ méo.
# Hai câu hỏi dưới chỉ còn thu_bien.py (lần thử nền 13/12) dùng; SCRIBBLE còn để đọc kết quả soát cũ.
ASK_GARBLE = ('Answer with JSON only: {"garbled": <true only if some writing anywhere in the picture (sign, banner, wall, kerb, ground, clothes) is visibly broken: '
              'letters that do not spell a real English word, or invented letter shapes; false if there is no writing or every word is spelled correctly>}')
ASK_ALL_WORDS = ('List every piece of writing you can see anywhere in this picture, copied letter by letter exactly as drawn, without correcting spelling. '
                 'Answer with JSON only: {"words": [..]}')
SCRIBBLE = "chữ méo trên giấy, sách, biển"
ASK_CLIP = ("Look carefully at this animation frame. Answer with JSON only: "
            '{"subtitle": <true only if a caption or subtitle is overlaid on the picture, as lines of text that belong to no object; '
            'text on signs, posters, buses, books or clothes is NOT a subtitle>, '
            '"signs": <true if there is text on signs, posters, vehicles, books or clothes>}')
# Đếm cả nhân vật hoạt hình có tay (07/12: củ khoai có tay ở bai601c-c1 không được tính là người nên tổng tay «vượt» 2 × số người, báo nhầm)
ASK_HANDS = ("Look very carefully at the hands in this animation frame. Answer with JSON only: "
             '{"hands": [<one entry for EVERY visible hand of any character (humans and cartoon characters with arms), even partly visible, '
             'even clasped together (two clasped hands are two entries): {"owner": <which character it belongs to, short description>, '
             '"where": <where it is, e.g. on piano keys, on chest, at hip>}>], '
             '"people": <number of characters that have arms, humans and cartoon characters alike>}')


# Thầy 09/12/2026: «Khá nhiều video phi thực tế, ví dụ practice make perfect thì Pizza lơ lửng trong không khí, cảnh đánh đàn thì tay và tay áo
# ko đúng». Hỏi riêng hai lỗi đó; vật đang bị ném hay đang rơi thì không tính (quả bóng tung lên là đúng cảnh).
ASK_REAL = ("Look very carefully at this animation frame for things that could not happen in real life. Answer with JSON only: "
            '{"floating": <true if a solid object such as food, a plate, a pan, a cup, a book or furniture hangs in mid-air with nothing holding '
            'or supporting it; an object clearly being thrown, tossed or falling does NOT count>, '
            '"fused": <true if a hand melts or merges into a sleeve, a piano or other instrument, a table, an object or another hand, '
            'or if a sleeve or arm passes through a solid object>, '
            '"what": <one short sentence naming the problem, or "">}')


# Câu hỏi chung bỏ sót trẻ ngồi sát lò sưởi (13/12/2026); hỏi riêng thì bắt được, nên chỉ hỏi cho cảnh có trẻ.
ASK_FIRE = ("Look carefully at this animation frame for a burning fire. Answer with JSON only: "
            '{"fire": <true only if there is a fireplace, open hearth or cooking stove with visible burning flames AND a person is sitting or '
            "standing right next to it, within arm's reach; false when the flames are across the room or in the background>}")


# Câu hỏi chung chê cả hộp các-tông, bao vải, kiếm gỗ đồ chơi, gối đội trên đầu (15/12/2026: 43 trong 157 ảnh bị chê; bai708c-den vẽ lại 6 lần).
# Câu riêng từng loại nguy hiểm không bỏ sót: ghế đẩu, thang, bếp, nến, nước, bình thủy tinh vẫn bị giữ (thử 157 ảnh).
HAZARD_KEYS = ("on_high_place", "near_fire_or_hot", "in_or_on_water", "real_sharp_tool", "hard_object_overhead")
ASK_HAZARDS = ('Look carefully at this animation frame. A child may be in danger. Answer each question with true or false, as JSON only: '
               '{"on_high_place": <true if a child stands or sits on a stool, chair, ladder, table, shelf, plank, tree or any other raised thing>, '
               '"near_fire_or_hot": <true if a child touches or is right beside an open oven, a stove with a pot, a flame, a lit candle or a fireplace>, '
               '"in_or_on_water": <true if a child is in, on or right at the edge of water>, '
               '"real_sharp_tool": <true if a child holds a real knife, blade, saw or axe>, '
               '"hard_object_overhead": <true only if a REAL heavy, hard or breakable object (plank, glass, metal, a wooden beam) is held above or balanced on a child\'s head; '
               'toys, foam, cardboard, cloth bags, pillows, balls, balloons and props do not count>}')


def hazards_cleared(answer):
    """Mọi loại nguy hiểm đều trả không. Không đọc được thì coi như chưa gỡ."""
    return isinstance(answer, dict) and all(answer.get(k) is False for k in HAZARD_KEYS)


def children_in(key):
    """True/False theo dàn nhân vật của cảnh phim sách (trẻ dưới 13 tuổi). None khi không biết: phim Book 1 viết tay, hay không có doi_canh."""
    try: import doi_canh
    except ImportError: return None
    code, i = doi_canh.split(key)
    found = doi_canh.find(code) if i is not None else None
    return bool(doi_canh.children_of(found[2], i)) if found else None


def has_child(key):
    """Cảnh chắc chắn có trẻ em. Không biết thì False: phim Book 1 viết tay và đã duyệt."""
    return children_in(key) is True


def unreal(seen):
    return seen.get("floating") is True or seen.get("fused") is True


ANIMALS = re.compile(r"\b(dog|puppy|cat|kitten|pony|horse|parrot|bird|rabbit|bunny|squirrel|duck|animal)\b")
PEOPLE = re.compile(r"\b(man|woman|girl|boy|lady|child|kid|person|grandmother|grandfather|farmer|policewoman)\b")


def paw(owner):
    """Chủ là con vật (không phải người được tả kèm con vật): chân nó không tính là bàn tay, vì số người chỉ đếm người (14/12/2026)."""
    owner = str(owner or "").lower()
    return bool(ANIMALS.search(owner)) and not PEOPLE.search(owner)


def extra_hands(seen):
    """Có người thừa tay không, theo danh sách bàn tay Qwen kê: một chủ quá 2 tay, hay tổng quá 2 × số người."""
    hands = [h for h in seen.get("hands") or [] if isinstance(h, dict) and not paw(h.get("owner"))]
    owners = collections.Counter(str(h.get("owner") or "").strip().lower() for h in hands)
    people = seen.get("people")
    if isinstance(people, int) and people > 0 and len(hands) > 2 * people: return True
    return any(n > 2 for owner, n in owners.items() if owner not in ("", "unknown", "unclear"))


def subtitle_in(seen):
    """Có phụ đề chồng lên hình không. Câu trả lời kiểu cũ chỉ có `text` thì vẫn tính (đã chặn cả biển hiệu)."""
    return bool(seen["subtitle"]) if "subtitle" in seen else bool(seen.get("text"))


def parse(text):
    try: found = json.loads(text[text.index("{"):text.rindex("}") + 1])
    except ValueError: return {}
    return found if isinstance(found, dict) else {}


CRITTER = r"(?:dog|puppy|cat|kitten|pony|horse|parrot|bird|rabbit|bunny|squirrel|duck|bear|elephant|lion|frog|fish)"
TOY_ANIMAL = re.compile(rf"\b(?:stuffed|plush|toy|rubber|wooden|inflatable|paper)\s+(?:\w+\s+)??{CRITTER}\b|\b{CRITTER}\s+(?:toy|doll|plushie|statue|balloon)\b")


def expected(key):
    """Số người, con vật kịch bản đòi; đồ chơi hình thú trong đề được phép bị đếm là con vật (14/12/2026)."""
    film, part = split(key)
    shots = (LESSON_FILMS.get(film) or {}).get("shots") or []
    img = shots[FRAMES.index(part)]["img"].lower() if part in FRAMES and FRAMES.index(part) < len(shots) else ""
    low, high = EXPECT[key]["animals"]
    return dict(EXPECT[key], animals=(low, high + len(TOY_ANIMAL.findall(img))))


def look_counts(jpeg, tries=3):
    """Câu hỏi đếm người, con vật. Qwen đôi khi trả không đọc được (đứt giữa chừng): hỏi lại, đừng để một lượt hỏng làm khung đúng đề bị vẽ lại."""
    seen = {}
    for _ in range(tries):
        seen = look(jpeg)
        if "people" in seen: break
    return seen


def judge(expect, seen):
    """Danh sách chỗ lệch so với kịch bản; rỗng là đạt. Không đọc được câu trả lời cũng là chưa đạt."""
    if "people" not in seen: return ["máy soát không trả lời được"]
    out = []
    for field, name in (("people", "người"), ("animals", "con vật")):
        low, high = expect[field]; n = seen.get(field)
        if not isinstance(n, int) or not low <= n <= high: out.append(f"{name}: thấy {n}, kịch bản {low}" + (f"–{high}" if high > low else ""))
    if expect["digits"] is not None:
        got = {int(c) for x in seen.get("numbers") or [] for c in str(x) if c.isdigit()}
        if got != expect["digits"]: out.append(f"chữ số: thấy {sorted(got)}, kịch bản {sorted(expect['digits'])}")
    if subtitle_in(seen): out.append(TEXT)
    if seen.get("child_in_danger") is True: out.append(DANGER)
    return out


def checkable(key):
    """Chỉ soát phim bài từ Bài 2: Bài 1 đã duyệt tay và đang trên khoá."""
    return key.startswith("bai") and not key.startswith("bai001")


def passed(key, state, md5):
    entry = state.get(key) or {}
    return bool(entry.get("ok")) and entry.get("md5") == md5(key)


def source_of(key):
    """Khung mà mục này dựng từ đó: clip từ khung đầu cảnh, khung sửa từ khung `ref`."""
    film, part = split(key)
    if part[0] == "c": return f"{film}-{FRAMES[int(part[1:]) - 1]}"
    ref = LESSON_FILMS[film]["shots"][FRAMES.index(part)]["ref"]
    return f"{film}-{ref}" if ref else None


def gate(key, state, md5):
    """Mục phải chờ: khung nguồn chưa soát đạt thì chưa dựng tiếp từ nó. None là làm được ngay."""
    if not checkable(key): return None
    source = source_of(key)
    return source if source and not passed(source, state, md5) else None


def dependents(key):
    film, part = split(key)
    if part[0] == "c": return []
    out = [f"{film}-c{FRAMES.index(part) + 1}"]
    for frame, shot in zip(FRAMES, LESSON_FILMS[film]["shots"]):
        if shot["ref"] == part: out += [f"{film}-{frame}"] + dependents(f"{film}-{frame}")
    return out


def extra_people(problem):
    """Thừa người hay thừa con vật: cả hai đều do ảnh mẫu mang sẵn (bai715a-T: F có hai chó nên T luôn hai chó)."""
    m = re.match(r"(?:người|con vật): thấy (\d+), kịch bản (\d+)", problem)
    return bool(m and int(m.group(1)) > int(m.group(2)))


def same_reason(before, now):
    """Hai lượt trượt liền cùng lý do mà gieo lại ít khi cứu được: thừa người, sai số con vật, trẻ em trong cảnh nguy hiểm."""
    def kinds(problems):
        return {"con vật" if p.startswith("con vật") else "người" if extra_people(p) else "trẻ em" if p == DANGER else None for p in problems} - {None}
    return bool(kinds(before) & kinds(now))


def given_up(key, entry):
    """Clip đã quay hỏng đủ CLIP_TRIES lần: không tự quay nữa, nhường máy cho clip khác. Người chê ở trang duyệt thì đếm lại từ đầu (gop_y)."""
    return KEEP_FRAMES and split(key)[1][:1] == "c" and (entry or {}).get("ok") is False and entry.get("fails", 0) >= CLIP_TRIES


LATE = "im lặng quá dài đầu clip"


def record(state, seeds, key, md5, problems, have):
    """Ghi kết quả soát. Không đạt: xin hạt giống mới cho mục này và cho những mục đã dựng từ nó (các mục kéo theo không tính lượt)."""
    entry = state.setdefault(key, {})
    tries = entry.get("tries", 0)
    before = entry.get("problems") or [] if entry.get("ok") is False else []
    entry.update(md5=md5, ok=not problems, problems=problems)
    entry.pop("review", None)
    if same_reason(before, problems): entry["lap"] = True              # doi_canh.due: đổi đề ngay, không gieo lại thêm
    else: entry.pop("lap", None)
    if any(LATE in p for p in problems): entry["muon"] = entry.get("muon", 0) + 1     # worker.lesson_body bỏ lời tả bối cảnh theo số này
    if not problems:
        entry.pop("muon", None); entry.pop("fails", None); entry.pop("thua", None); entry.pop("woke", None); entry.pop("bo_qua", None); return
    if KEEP_FRAMES and split(key)[1][:1] != "c":
        entry["bo_qua"] = problems; return
    if problems[0].startswith(ACTION):                           # worker chỉ hỏi khi khung không còn lỗi nào khác
        entry["hanh_dong"] = problems[0]                         # vẽ lại một lần: không tính lượt trượt, không đẩy sang đổi đề hay nghỉ
        _redraw(state, seeds, key, have, include_self=True); return
    if any(extra_people(p) for p in problems): entry["thua"] = entry.get("thua", 0) + 1     # worker.frame_parts đổi ảnh mẫu theo số này
    source = source_of(key)
    entry["fails"] = entry.get("fails", 0) + 1
    if given_up(key, entry) or split(key)[1][:1] != "c" and entry["fails"] >= DRAWS:
        entry.update(review=True, review_at=time.time()); return
    if tries >= TRIES:
        if KEEP_FRAMES or entry.get("tier", 0) or not source or not checkable(source) or split(key)[1][:1] != "c":   # khung tĩnh không kéo khung nguồn đã đạt ra vẽ lại (13/12)
            entry.update(review=True, review_at=time.time())          # nghỉ một lúc, retry_reviews sẽ cho làm lại
            return
        entry.update(tier=1, tries=0)                       # vòng leo thang: vẽ lại khung nguồn, clip/khung này có thêm TRIES lượt
        state.setdefault(source, {}).update(ok=False, md5=None, tries=0)
        _redraw(state, seeds, source, have)
        return
    entry["tries"] = tries + 1
    _redraw(state, seeds, key, have, include_self=True)


def next_seed(key, seeds):
    """Hạt giống cho lượt sau; clip có lời thì bỏ qua các hạt hay nói muộn, ảnh thì không."""
    n = seeds.get(key, SEED) + STEP
    while n in LATE_SEEDS and split(key)[1][:1] == "c": n += STEP
    return n


def _redraw(state, seeds, key, have, include_self=False, by_person=False):
    """Hạt giống mới cho `key` (nếu include_self) và cho mọi mục đã dựng từ nó; các mục kéo theo mất kết quả soát nhưng không mất số lượt."""
    if KEEP_FRAMES and not by_person and split(key)[1][:1] != "c": return     # người chê thì vẫn vẽ lại (thầy 16/12/2026)
    seeds[key] = next_seed(key, seeds)
    spared = set()                                  # khung người duyệt đã nhận, cùng mọi thứ dựng từ nó: giữ nguyên
    for other in dependents(key):
        if other in spared: continue
        if split(other)[1][0] != "c" and (state.get(other) or {}).get("human"):
            spared.update([other, *dependents(other)]); continue
        if other not in have: continue
        seeds[other] = next_seed(other, seeds)
        if other in state:
            state[other].update(ok=False, md5=None)
            state[other].pop("review", None)
            state[other].pop("human", None)


def clip_seconds(base, entry):
    """Độ dài clip khi sinh: thêm EXTRA_SECONDS nếu clip này đã hết lượt đổi hạt giống (entry là kết quả soát của nó)."""
    return min(base + EXTRA_SECONDS, MAX_SECONDS) if (entry or {}).get("tier") else base


def retry_errors(st, now):
    """Mục hết lượt vì lỗi máy sinh (không phải vì hỏng hình): chờ rồi thử lại mãi, mỗi vòng chờ lâu hơn (tối đa LONGEST_WAIT)."""
    for key, entry in st.items():
        if not entry.get("err"): continue
        if now - entry.get("err_at", 0) > min(RETRY_AFTER * max(entry.get("rounds", 1), 1), LONGEST_WAIT):
            st[key] = {"job": entry.get("job"), "tries": 0, "rounds": entry.get("rounds", 0)}


def retry_reviews(state, seeds, have, now):
    """Mục đã hỏng hết mọi lượt: nghỉ AGAIN_AFTER rồi đổi hạt giống làm lại từ đầu. Trả số mục được làm lại."""
    again = 0
    for key, entry in list(state.items()):
        if not entry.get("review") or now - entry.get("review_at", 0) <= AGAIN_AFTER: continue
        if KEEP_FRAMES and split(key)[1][:1] != "c" or given_up(key, entry): continue
        try: _redraw(state, seeds, key, have, include_self=True)
        except KeyError: continue                               # cụm đã bị thay, không còn trong kịch bản
        entry.pop("review", None)
        entry.update(tries=0, md5=None)
        again += 1
    return again


def stale(key, st, seeds):
    entry = st.get(key) or {}
    return not entry.get("file") or (key in seeds and entry.get("seed", SEED) != seeds[key])


def order(todo, state, md5, first=()):
    """Việc làm được đứng trước, việc đang chờ khung đứng sau; trong mỗi nhóm ẢNH TRƯỚC, CLIP SAU, rồi giữ thứ tự danh sách.

    Thầy 07/12/2026: «tập trung tạo hết ảnh đi đã rồi mới chuyển sang tạo video» — GPU 232 đổi qua lại giữa Qwen-Image-Edit và
    LTX thì mỗi lần phải nạp lại mô hình vài chục GB. Clip chỉ chạy khi không còn ảnh nào làm được (ảnh còn lại đang chờ người xem,
    hoặc chờ khung nguồn soát xong). Ảnh vẽ lại vì clip hỏng hết lượt (vòng leo thang) cũng được chen lên trước clip.
    `first` là mục người duyệt đã chê (thầy 13/12: ưu tiên làm lại): đứng đầu nhóm của nó, ảnh vẫn trước clip."""
    return sorted(todo, key=lambda k: (gate(k, state, md5) is not None, split(k)[1][:1] == "c", k not in first))


def lesson_keys(lesson):
    """Mọi khung và clip của một bài: bài cũ 4 phim, bài của đề cương mới 6 phim."""
    return [f"{film}-{p}" for film in sorted(LESSON_FILMS) if film.startswith(f"bai{lesson:03d}") for p in FRAMES + ("c1", "c2", "c3", "c4")]


def ready(lesson, state, md5):
    return all(passed(k, state, md5) for k in lesson_keys(lesson))


# ---- gọi máy soát trên 232 ----
def _jpeg(path, at=None, crop=False, width=1024):
    seek = ["-ss", str(at)] if at is not None else []
    view = (CROP + "," if crop else "") + f"scale={width}:-2"
    return subprocess.run(["ffmpeg", "-v", "error", *seek, "-i", path, "-vf", view, "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-"],
                          capture_output=True, check=True, timeout=120).stdout


def black_edges(path):
    """Mép trên hoặc mép dưới của khung có dải đen không. Đo bằng điểm ảnh: máy vẽ sẵn dải đen mà hỏi Qwen vẫn lọt (bai628b-F, 14/12)."""
    for y in ("0", "ih-oh"):
        out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"crop=iw:ih*0.04:0:{y},format=yuv420p,signalstats,"
                              "metadata=print:key=lavfi.signalstats.YHIGH:file=-", "-frames:v", "1", "-f", "null", "-"],
                             capture_output=True, text=True, check=True, timeout=120).stdout
        if float(out.rsplit("=", 1)[1]) < BAR_DARK: return True
    return False


def look(jpeg, question=ASK):
    return ask([_image(jpeg), {"type": "text", "text": question}])


def look_with(refs, jpeg, question):
    """Hỏi về một khung kèm ảnh mẫu (danh sách JPEG) đánh số từ 1."""
    content = []
    for n, ref in enumerate(refs): content += [{"type": "text", "text": f"Reference portrait {n + 1}:"}, _image(ref)]
    return ask(content + [{"type": "text", "text": "The frame to check:"}, _image(jpeg), {"type": "text", "text": question}])


def _image(jpeg):
    return {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()}}


def ask(content):
    key = next(l.split("=", 1)[1].strip() for l in open(os.path.expanduser("~/.config/qwen232/key.env")) if l.startswith("QWEN_KEY="))
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True, timeout=60).stdout.split()[0]
    body = {"model": "qwen3.5-35b-a3b-int4", "temperature": 0, "max_tokens": 600, "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "user", "content": content}]}
    request = urllib.request.Request(f"http://{ip}:8000/v1/chat/completions", data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=300) as r:
        return parse(json.loads(r.read())["choices"][0]["message"]["content"])


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, timeout=60).stdout
    try: return float(out.strip())
    except ValueError: return 8.0


def text_in_clip(path, d=None):
    """Có phụ đề hay chữ vẽ chồng lên hình ở bất kỳ thời điểm nào trong TEXT_AT không (nhìn cả khung, không cắt)."""
    d = d or duration(path)
    return any(subtitle_in(look(_jpeg(path, round(d * f, 2)), ASK_CLIP)) for f in TEXT_AT)


def hands_in_clip(path, d=None):
    """Có lúc nào một người thừa tay không, xét ở HANDS_AT."""
    d = d or duration(path)
    return any(extra_hands(look(_jpeg(path, round(d * f, 2)), ASK_HANDS)) for f in HANDS_AT)


def unreal_in_clip(path, d=None):
    """Clip phi thực tế: ít nhất hai trong REAL_AT cùng thấy vật lơ lửng hay tay dính vào tay áo, đồ vật."""
    d = d or duration(path)
    return sum(unreal(look(_jpeg(path, round(d * f, 2)), ASK_REAL)) for f in REAL_AT) >= 2


CAP_AT = (0.5, 0.75, 0.95)


def cap_off_in_clip(key, path):
    """Clip của cảnh có ông Arthur: đa số khung mẫu (2/3) thấy ông đầu trần. Khung đầu đã soát có mũ, nên chỉ xét nửa sau."""
    film, part = split(key)
    i, shots = int(part[1:]) - 1, LESSON_FILMS[film]["shots"]
    if not books.has(shots[i]["who"] or shots[0]["who"], "arthur"): return False       # người già khác trong phim không bị tính là ông
    frame = f"{film}-{FRAMES[i]}"
    d = duration(path)
    return sum(arthur_capless(frame, look(_jpeg(path, round(d * f, 2)))) for f in CAP_AT) >= 2


# Thầy 17/12/2026 (bai618f-c3): «sinh phim thì đừng để im lặng quá dài, nếu im thì chỉ tầm 2 giây đầu là ok». Clip bắt đầu nói ở giây 7 trên 10.
LATE_SPEECH = 3.5            # giây: tiếng nói đầu tiên đến muộn hơn là hỏng (lời nhắc xin giây 2–3; dư cho LTX trễ chút)
SILENT_DB = "-35dB"
CLICK = 0.5                  # giây: tiếng ngắn hơn thế ở đầu clip là tiếng tách, chưa phải câu nói (25/12/2026: 32 clip im tới giây 6–8 đã lọt)


def speech_onset(path):
    """Giây bắt đầu có tiếng đầu tiên (hết đoạn im lặng mở đầu); 0 nếu clip có tiếng ngay từ đầu, None nếu không đo được."""
    run = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", f"silencedetect=n={SILENT_DB}:d=0.5", "-vn", "-f", "null", "-"],
                         capture_output=True, text=True, timeout=120)
    if run.returncode: return None
    return onset_from(run.stderr)


def onset_from(log):
    """Từ nhật ký silencedetect: tiếng đầu tiên bắt đầu lúc nào."""
    starts = re.findall(r"silence_start: (-?[\d.]+)", log)
    ends = re.findall(r"silence_end: ([\d.]+)", log)
    if starts and float(starts[0]) <= CLICK and ends: return float(ends[0])
    return 0.0


def late_speech(path):
    """Mô tả lỗi nếu clip im quá lâu trước câu thoại; chuỗi rỗng là đạt."""
    at = speech_onset(path)
    return f"{LATE}: tiếng nói đầu tiên lúc giây {at:.1f} (tối đa {LATE_SPEECH})" if at is not None and at > LATE_SPEECH else ""


def clip_faults(path):
    """Lỗi hình của một clip: chữ vẽ vào hình, thừa tay. Rỗng là đạt. Phi thực tế (unreal_in_clip) KHÔNG nằm ở đây: xem REAL_AT."""
    d = duration(path)
    return [name for name, check in ((TEXT, text_in_clip), (LIMBS, hands_in_clip)) if check(path, d)]


EXTRA_AT = (0.1, 0.35, 0.6, 0.9)
EXTRA_NEAR = 0.07
GROWN = "mọc thêm người hay con vật lúc quay"


def animals_in_action(source):
    """Số loài vật chỉ được nêu trong lời quay (before/after), chưa có trong ảnh: LTX vẽ thêm con đó là đúng kịch bản (bai631d-c3, 28/12/2026)."""
    film, part = split(source)
    shots = (LESSON_FILMS.get(film) or {}).get("shots") or []
    if part not in FRAMES or FRAMES.index(part) >= len(shots): return 0
    shot = shots[FRAMES.index(part)]
    named = lambda *fields: {w for f in fields for w in ANIMALS.findall(TOY_ANIMAL.sub(" ", (shot.get(f) or "").lower()))}
    return len(named("before", "after") - named("img"))


def extra_in_clip(key, path, d=None):
    """Clip tự mọc thêm người hay con vật (27/12/2026: 19/149 clip, ảnh nguồn đều đúng số). Trả câu nói lỗi, None là đạt.
    Chỉ bắt khi NHIỀU hơn cả kịch bản lẫn khung nguồn, ở ít nhất hai mốc; ít hơn là bị che hay đi ra khỏi hình. Chỉ một mốc trong EXTRA_AT
    vượt thì đếm thêm hai khung sát hai bên: người thừa đi ngang qua rất nhanh (bai614f-c3), còn máy đếm nhầm thì khung bên cạnh lại đúng."""
    source = source_of(key)
    if source not in EXPECT: return None
    limit, frame = expected(source), os.path.join(os.path.dirname(os.path.dirname(path)), "khung-bai", source + ".png")
    drawn = look_counts(_jpeg(frame)) if os.path.exists(frame) else {}
    d = d or duration(path)
    count = lambda f: look_counts(_jpeg(path, round(d * f, 2)))
    seen, opening = {f: count(f) for f in EXTRA_AT}, {}
    for field, name in (("people", "người"), ("animals", "con vật")):
        top = max([limit[field][1]] + [n for n in [drawn.get(field)] if isinstance(n, int)]) + (animals_in_action(source) if field == "animals" else 0)
        too_many = lambda: {f: look[field] for f, look in seen.items() if isinstance(look.get(field), int) and look[field] > top}
        if len(too_many()) == 1:
            at = next(iter(too_many()))
            seen.update({f: count(f) for f in (round(at - EXTRA_NEAR, 2), round(at + EXTRA_NEAR, 2))})
        if len(too_many()) >= 2:                            # khung đầu của clip chính là ảnh nguồn: ai có sẵn ở đó thì không phải mọc thêm
            opening = opening or look_counts(_jpeg(path, 0))
            if isinstance(opening.get(field), int): top = max(top, opening[field])
        over = list(too_many().values())
        if len(over) >= 2: return f"{GROWN}: {max(over)} {name}, đúng ra {top}"
    script, crowd = limit["people"][1], max([n for n in (drawn.get("people"), opening.get("people")) if isinstance(n, int)], default=None)
    if isinstance(crowd, int) and crowd > script and (n := strangers(path, d, script)): return f"{GROWN}: {n} người đứng phía trước, đúng ra {script}"
    return None


ASK_NEW = ('Picture 1 is the first moment of a short cartoon clip. Picture 2 is a later moment of the same clip. Compare the big characters in front, people only; ignore small blurred people far in the background. '
           'Answer with JSON only: {"front_1": ["<short description of each front person in picture 1>"], "front_2": ["<short description of each front person in picture 2>"], '
           '"newcomers": ["<each front person in picture 2 who was not a front person in picture 1>"]}')


def strangers(path, d, script):
    """Người lạ bước vào tiền cảnh khi ảnh nguồn có đám đông mờ phía sau (đếm tổng thì vẫn đủ số, bai610b-c4 29/12/2026). Trả số người phía trước, 0 là đạt.
    Phải thấy ở cả hai mốc và đông hơn kịch bản: người đứng xa bước lại gần đúng kịch bản thì không tính (bai634f-c4). Quét 502 clip đã duyệt: báo nhầm 0."""
    first, most = _image(_jpeg(path, 0.05)), 0
    for f in (0.45, 0.9):
        seen = ask([{"type": "text", "text": "Picture 1:"}, first, {"type": "text", "text": "Picture 2:"}, _image(_jpeg(path, round(d * f, 2))), {"type": "text", "text": ASK_NEW}])
        before, now = len(seen.get("front_1") or []), len(seen.get("front_2") or [])
        if now <= script or now <= before or not seen.get("newcomers"): return 0
        most = max(most, now)
    return most


def speaker_of(film, i):
    """Cụm tả người nói cảnh `i` (theo giọng), chỉ với nhân vật có trang phục riêng của Book; không tra ra thì None."""
    shots = LESSON_FILMS[film]["shots"]
    for who in dict.fromkeys(w for s in shots for w in s["who"] or []):
        c = BY_KEY.get("nv_" + who) or {}
        if books.VARIANT.match(who) and c.get("voice") == shots[i]["voice"] and c.get("look"):
            return c["look"][0].lower() + c["look"][1:]
    return None


def people_in(film, i):
    """Lời tả từng NGƯỜI trong cảnh `i`, bỏ con vật; cảnh không ghi `who` thì theo cảnh đầu phim."""
    shots = LESSON_FILMS[film]["shots"]
    looks = [(BY_KEY.get("nv_" + who) or {}).get("look") or "" for who in dict.fromkeys(shots[i].get("who") or shots[0].get("who") or [])]
    return [look for look in looks if PEOPLE.search(look)]


ASK_SIDE = 'Find %s in this picture. On which side of the picture is this person? Answer with JSON only: {"side": "<left, middle, right or unclear>"}'


def side_of(frame, person):
    """Người đó đứng bên nào trong khung: left, middle, right; không chắc hay chưa có khung thì None."""
    if not os.path.exists(frame): return None
    side = look(_jpeg(frame), ASK_SIDE % person).get("side")
    return side if side in ("left", "middle", "right") else None


# 28/12/2026: 53 clip đã đạt mà người khác mấp máy câu thoại (thầy: «Quay lại»). Một mình câu hỏi «ai đang nói» báo nhầm 35/284 clip, nên phải
# khớp thêm miệng trên từng ảnh rời. Đo trên 284 clip: bắt 68, xem mắt 50 sai thật, 18 chưa rõ, không bắt nhầm clip đúng. Còn sót clip mặt nhỏ.
WRONG_SPEAKER = "sai người nói"
BABBLE = "nói lời vô nghĩa trước câu thoại"
TALKING = {"open", "rounded"}
ASK_TALKER = ("These six pictures are moments, in order, from one short shot while one line is being spoken. People: %s. Compare the mouths across the six pictures: "
              "a talking mouth keeps changing shape between open, rounded and closed; a steady smile is not talking. Answer with JSON only: "
              '{"mouths": {<letter>: [<six words, one per picture: open, rounded, closed, smile or hidden>]}, "talking": "<the letter of the one who is talking, or none>"}')
ASK_MOUTHS = ('People in this picture: %s. Look at each mouth. Answer with JSON only: {<letter>: "<open, rounded, closed, smile or hidden>"} for each letter.')


def speech_span(path):
    """Khoảng (giây) có câu thoại, dài nhất 3,5 giây từ lúc bắt đầu nói."""
    log = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-i", path, "-af", "silencedetect=n=-32dB:d=0.25", "-vn", "-f", "null", "-"],
                         capture_output=True, text=True, timeout=120).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.-]+)", log)]; ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    a = ends[0] if starts and starts[0] < 0.1 and ends else 0.0
    return a, min(next((x for x in starts if x > a + 0.6), a + 3), a + 3.5)


def wrong_speaker(key, path, span=None):
    """Câu thoại do người khác mấp máy: trả câu nói lỗi, None là đạt hoặc không đủ căn cứ (không rõ ai nói, cảnh chỉ có một người).

    `span`: giây bắt đầu và kết thúc câu do máy nghe báo; đoán bằng khoảng lặng thì hay soi nhầm lúc nhạc nền hay lời thừa."""
    film, part = split(key)
    i = int(part[1:]) - 1
    right, people = (speaker_of(film, i) or "").lower(), people_in(film, i)
    letters = {chr(65 + n): p for n, p in enumerate(people)}
    letter = next((l for l, p in letters.items() if p.lower() == right), None)
    if len(people) < 2 or not letter: return None
    a, b = span or speech_span(path)
    stills = [_image(_jpeg(path, round(a + (b - a) * (n + .5) / 6, 2), width=896)) for n in range(6)]
    names = "; ".join(f"{l} = {p}" for l, p in letters.items())
    talking = ask(stills + [{"type": "text", "text": ASK_TALKER % names}]).get("talking")
    if talking == letter or talking not in letters: return None
    moving = collections.Counter(l for s in stills for l, m in ask([s, {"type": "text", "text": ASK_MOUTHS % names}]).items() if str(m).lower() in TALKING)
    if max(moving[l] for l in letters if l != letter) <= moving[letter]: return None
    return f"{WRONG_SPEAKER}: {letters[talking]} mấp máy thay cho {letters[letter]}"


def listen_cmd(key, path, here, home):
    """Lệnh docker nghe lại clip `path`: mã lấy ở `here` (code/film của Book 1 hay code-b/film), clip ở đúng thư mục đã quay ra nó."""
    root = os.path.join(home, "idiom-film")
    real = os.path.realpath                                                     # ~/idiom-film trên 232 là đường tắt sang ổ dữ liệu
    out = os.path.relpath(real(os.path.dirname(os.path.dirname(path))), real(root))  # <out>/clips/<mã>.mp4
    code = os.path.relpath(real(here), real(root))
    return ["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "HF_HUB_OFFLINE=1",
            "-e", f"FILM_OUT=/film/{out}",
            "-v", f"{root}:/film", "-v", f"{home}/idiom-templates:/templates", "-v", f"{home}/vidgen-render/voiceclone/hf:/hf:ro",
            "--entrypoint", "python3", "vidgen-lesson:2", f"/film/{code}/loi.py", "--check", key]


def listen(key, path):
    """Whisper chạy trong ảnh vidgen-lesson:2 (loi.py --check)."""
    run = subprocess.run(listen_cmd(key, path, HERE, os.path.expanduser("~")), capture_output=True, text=True, timeout=1800)
    heard = parse((run.stdout.strip().splitlines() or [""])[-1])
    if run.returncode or "ok" not in heard: raise RuntimeError("nghe lại lỗi: " + run.stderr.strip()[-200:])
    return heard


def arthur_capless(key, seen):
    """Ông Arthur luôn đội mũ lưỡi trai (thầy 07/12/2026: nhiều video ông đầu trần, tóc xù). Chỉ tính khi phim có ông và cảnh không cố ý bỏ mũ (lời tả khung có chữ «cap»)."""
    film, part = split(key)
    shots = LESSON_FILMS[film]["shots"]
    i = FRAMES.index(part)
    has_arthur = any(books.has(s["who"], "arthur") for s in shots[:i + 1]) or books.has(shots[0]["who"], "arthur")
    return has_arthur and seen.get("grandfather_cap") is False and "cap" not in shots[i]["img"].lower()


def arthur_bushy(key, seen):
    """Ông Arthur tóc ngắn gọn dưới mũ. Thầy 09/12/2026: khung ông vừa tóc xù vừa đội mũ là sai («tóc xù như này cho mũ vào sao được»),
    phải sinh lại cả khung lẫn clip, không vá mũ lên. Lỗi sinh ra khi khung mẫu ông đầu trần tóc xù mà lời nhắc lại đòi đội mũ."""
    film, part = split(key)
    shots = LESSON_FILMS[film]["shots"]
    i = FRAMES.index(part)
    has_arthur = any(books.has(s["who"], "arthur") for s in shots[:i + 1]) or books.has(shots[0]["who"], "arthur")
    return has_arthur and seen.get("grandfather_bushy_hair") is True


def paper_scene(key):
    import kiem_de
    film, part = split(key)
    shots = LESSON_FILMS.get(film, {}).get("shots") or []
    i = FRAMES.index(part) if part in FRAMES else None
    return i is not None and i < len(shots) and kiem_de.has_paper(shots[i].get("img"))


# Soát hành động (thầy quyết «Đưa lên», 14/12/2026). Câu đã nới, đo trên 96 khung mới: bắt 4/11 khung sai, báo nhầm 3/70.
# Mỗi khung bị bắt chỉ vẽ lại MỘT lần (cờ `hanh_dong`): máy đoán sai hành động không được phép giữ một khung vẽ mãi.
ACTION = "sai hành động"
ASK_ACTION = ("This is ONE STILL frame from an animation. The animation was supposed to show: «%s»\n"
              "A still picture cannot show movement, speed, sound, or a sequence of steps. Accept any single moment of the action: "
              "just before it, in the middle of it, or just after it. Do not fail the picture because something is not moving, "
              "because of how fast, how gently or how often something is done, or because of the exact direction, place or size of an object. "
              "Answer false ONLY when a viewer would tell a different story: the main action is replaced by another one, "
              "the key object is missing or is a different thing, or the wrong character does it. "
              "Ignore colours, clothes, hair, background, facial expression, camera angle and small differences in pose."
              ' Answer with JSON only: {"match": <true or false>, "why": "<one short sentence>"}')


def action_due(key, entry):
    """Khung phim bài chưa từng bị bắt lỗi hành động và chưa được người duyệt nhận."""
    entry = entry or {}
    return key.startswith("bai") and split(key)[1][0] != "c" and split(key)[0] in LESSON_FILMS and not entry.get("hanh_dong") and not entry.get("human")


def wrong_action(key, path):
    """Hỏi tối đa 3 lượt; 2 lượt bảo ảnh kể chuyện khác đề thì trả lời giải thích, không thì None."""
    film, part = split(key)
    img = LESSON_FILMS[film]["shots"][FRAMES.index(part)]["img"].split("; exactly")[0]          # phần đếm người là việc của máy đếm
    img = re.sub(r"the same scene as the reference picture with the same .*? and nobody else: ", "", img).strip(" .")
    jpeg, whys, yes = _jpeg(path), [], 0
    for _ in range(3):
        seen = look(jpeg, ASK_ACTION % img)
        if seen.get("match") is False: whys.append(str(seen.get("why") or ""))
        else: yes += 1
        if len(whys) == 2: return whys[0]
        if yes == 2: return None
    return None


# Thầy 16/12/2026: «trước khi sinh video nhớ check lại ảnh cho kỹ». 34 ảnh thầy chê đều qua được các câu hỏi trên;
# câu này bắt được 25. Chỉ hỏi ngay trước khi quay (kiem_truoc_quay).
ASK_STRICT = ("You are a very strict picture inspector. This frame of a children's cartoon will be turned into video, so every drawing mistake must be caught now. "
              "Zoom in mentally on every character, every hand and every object, then answer with JSON only: "
              '{"animal_hands": <true if any animal (horse, pony, cat, dog, bird) has human hands or arms, holds things with its front legs, or uses them like hands>, '
              '"body": <true if any hand, arm, leg, face or body is malformed, extra, missing, mixed with another body, or a tail or limb grows from the wrong place or the wrong owner>, '
              '"objects": <true if any object is drawn wrong: two objects merged into one, one object doubled for no reason, a shape that is not recognisable, '
              'a rope or string that makes no sense, or a tool, device or container held or used in a wrong way or upside down>, '
              '"physics": <true if a character, animal or thing sits, stands or hangs on nothing, or two adults or objects have absurdly different sizes>, '
              '"place": <true if something clearly does not belong in this place, for example a tree growing in the middle of a sports pitch>, '
              '"what": "<one short sentence naming the worst mistake, or empty>"}')
STRICT_FAULTS = {"animal_hands": "con vật có tay người", "body": "tay chân, mặt hay đuôi vẽ sai", "objects": "đồ vật vẽ sai hoặc cầm sai",
                 "physics": "người, vật đứng trên không hoặc sai cỡ", "place": "vật không hợp nơi chốn"}


# Thầy 18/12/2026 chê 41 ảnh: câu ASK_STRICT bắt 29, trượt tay rời không nối cánh tay, khúc gỗ xuyên cổ chó, ô vuông màu vỡ hình.
# Câu hẹp này đo trên 41 ảnh bị chê và 26 ảnh người duyệt đã [Đạt] (không ảnh [Đạt] nào bị báo): bắt thêm 4/41. Hai nhóm lỗi khác thử cùng lúc
# (đồ vật không đúng mô tả, tráo trang phục) báo nhầm 9/26 ảnh đạt hoặc không bắt được ảnh nào nên không đưa vào.
ASK_FINE = ("You are a very strict picture inspector for a children's cartoon. Look at every character, hand and object, then answer with JSON only: "
            '{"detached_limb": <true if a hand, arm, foot or leg is not connected to any body, or one hand is doing two things at once (for example holding food and giving a thumbs up)>, '
            '"through_body": <true if an object, tool, animal or another person passes through or is fused into a person or animal\'s body, or a person\'s legs come out of the wrong place of an object>, '
            '"glitch": <true if there are coloured squares, pixel blocks, noise or other digital damage anywhere in the picture>, '
            '"what": "<one short sentence naming the worst mistake, or empty>"}')
FINE_FAULTS = {"detached_limb": "tay, chân rời hay một tay làm hai việc", "through_body": "đồ vật xuyên người hay dính vào người",
               "glitch": "hình vỡ: ô vuông, nhiễu số"}


# bai754a-P 28/12/2026: mắt Jasper trắng hoàn toàn mà ASK_STRICT và ASK_FINE đều cho đạt. Hỏi riêng về mắt trên cả ảnh rộng 1280 là bắt được.
EYES = "mắt trắng, thiếu con ngươi hay vẽ méo"
ASK_EYES = ("Look at the eyes of every person in this picture. An eye is blank when it is open and visible but is plain white with no iris and no pupil. "
            "Eyes covered by hair, closed or turned away are not blank. Is there any person with a blank or deformed eye? "
            'Answer with JSON only: {"blank_eye": <true or false>, "who": "<short, or empty>"}')


# Thầy 14/12/2026: chữ méo trên biển, hộp hàng trong phim hoạt hình không phải lỗi. Câu chê vừa nói chữ vừa nói vật dính, vỡ, thừa thì vẫn là lỗi vật.
GARBLED = re.compile(r"\b(text|letter(s|ing)?|logos?|brand(s|ing)?|words?|writing|misspell\w*|illegible|spelling)\b", re.I)
BROKEN = re.compile(r"\b(merg\w*|fus\w*|duplicat\w*|doubl\w*|float\w*|malform\w*|deform\w*|broken|detach\w*|missing|extra|hold\w*|held|upside|impossib\w*)\b", re.I)


def only_text(what):
    """Câu chê chỉ nói về chữ, nhãn hiệu trong hình."""
    return bool(GARBLED.search(what or "")) and not BROKEN.search(what)


def strict_faults(path):
    """Lỗi vẽ của một khung theo ASK_STRICT, ASK_FINE và ASK_EYES; rỗng là quay được."""
    jpeg = _jpeg(path)
    seen, fine = look(jpeg, ASK_STRICT), look(jpeg, ASK_FINE)
    if seen.get("objects") is True and only_text(seen.get("what")): seen = {**seen, "objects": False}
    faults = [label for name, label in STRICT_FAULTS.items() if seen.get(name) is True]
    faults += [label for name, label in FINE_FAULTS.items() if fine.get(name) is True]
    what = seen.get("what") if any(seen.get(n) is True for n in STRICT_FAULTS) else fine.get("what")
    if not faults and (eyes := look(_jpeg(path, width=1280), ASK_EYES)).get("blank_eye") is True: faults, what = [EYES], eyes.get("who")
    return faults + ([f"máy soát: {what}"] if faults and what else [])


# 27/12/2026: cảnh sát Grace bị vẽ thành đàn ông có râu ở cả bốn khung bai634f, hai clip đã quay từ đó và đều qua soát; Tilly tóc trắng thành tóc đen
# (bai636e-T, bai637c-F, T). Máy soát chỉ đếm người. Hỏi Qwen kèm chân dung mẫu, bắt đọc riêng từng ảnh rồi so ở đây (không để Qwen tự phán giống hay khác).
WRONG_PERSON = "sai nhân vật"
ASK_PEOPLE = ('The reference portraits show the characters of a cartoon. For each reference portrait, find the figure in the frame that is meant to be that character '
              '(same clothes or same place in the story), then compare only the person, not the clothes. Look at the real pixels of each picture separately. '
              'Answer with JSON only: {"people": [{"portrait": <number>, "portrait_sex": "<male or female>", "portrait_hair": "<colour>", "portrait_beard": <true or false>, '
              '"found": <true or false>, "frame_sex": "<male or female>", "frame_hair": "<colour>", "frame_beard": <true or false>}]}')
# Màu tóc trên chân dung → các chữ Qwen được phép đọc ở khung. Một chiều: tóc nâu cát của Leo đọc thành vàng là bình thường, tóc vàng của Grace đọc thành nâu là người khác.
HAIR = {"white": "white silver grey gray platinum blonde blond", "silver": "white silver grey gray platinum black", "grey": "white silver grey gray black",
        "blonde": "blonde blond golden light white platinum red strawberry", "brown": "brown brunette black dark blonde blond golden auburn light",
        "black": "black brown brunette dark grey gray silver", "red": "red auburn ginger orange copper strawberry", "purple": "purple violet pink"}
HAIR = {name: set(shades.split()) for name, shades in HAIR.items()}
for same, name in (("gray", "grey"), ("platinum", "white"), ("blond", "blonde"), ("golden", "blonde"), ("strawberry", "red"), ("brunette", "brown"), ("dark", "black"),
                   ("auburn", "red"), ("ginger", "red"), ("orange", "red"), ("violet", "purple")): HAIR[same] = HAIR[name]
SHADES = set().union(*HAIR.values())


def other_hair(portrait, frame):
    """Màu tóc ở khung có phải của người khác không. Chữ lạ hay «bald» (đội mũ thì không biết) là không kết luận."""
    want, got = (re.findall(r"[a-z]+", str(c).lower()) for c in (portrait, frame))
    allowed = set().union(*(HAIR.get(w, ()) for w in want))
    seen = SHADES.intersection(got)
    return bool(allowed and seen and not allowed & seen)


def wrong_people(path, portraits):
    """Lỗi sai người của một khung. `portraits`: [(tên, tệp chân dung)] của các nhân vật phải có mặt."""
    if not portraits: return []
    seen = look_with([_jpeg(p, width=640) for _, p in portraits], _jpeg(path, width=1280), ASK_PEOPLE)
    faults = []
    for p in seen.get("people") or []:
        if not isinstance(p, dict) or p.get("found") not in (True, False): continue
        n = p.get("portrait")
        if not isinstance(n, int) or not 1 <= n <= len(portraits): continue
        if not p["found"]: faults.append(f"{WRONG_PERSON}: không thấy {portraits[n - 1][0]}"); continue
        why = []
        if {p.get("portrait_sex"), p.get("frame_sex")} == {"male", "female"}: why.append(f"giới tính {p['frame_sex']}, mẫu {p['portrait_sex']}")
        if p.get("portrait_beard") is True and p.get("frame_beard") is False: why.append("không râu, mẫu có râu")     # chiều kia: râu lún phún hay bị đọc thành có râu
        if other_hair(p.get("portrait_hair"), p.get("frame_hair")): why.append(f"tóc {p['frame_hair']}, mẫu {p['portrait_hair']}")
        if why: faults.append(f"{WRONG_PERSON}: {portraits[n - 1][0]} ({'; '.join(why)})")
    return faults


# 29/12/2026: hai người mặc nhầm áo của nhau (bai620c, bai614a-P, bai642e-P). ASK_PEOPLE chỉ so mặt và tóc nên cả hai đều «có mặt». Cho Qwen xem khung kèm chân dung thì nó
# tả theo chân dung (bỏ sót bai620c-F); cho xem riêng từng tấm thì tả đúng cả, nên đọc riêng rồi so màu ở đây.
SWAPPED = "mặc nhầm áo của nhau"
ASK_DRESS = ('List every main person near the viewer (not background passers-by, animals or toys). Look at the real pixels of each person separately, first the hair, then the clothes on the same body. '
             'Return JSON only: {"people":[{"side":"left / middle / right","hair":"<colour and style>","kind":"man / woman / boy / girl","skin":"light / brown / dark",'
             '"top":"<colour and kind of the upper clothes>","bottom":"<colour and kind of the lower clothes>"}]}')
TINTS = {"red": "red maroon burgundy crimson coral pink", "orange": "orange coral rust peach", "yellow": "yellow mustard gold golden", "green": "green olive teal turquoise", "blue": "blue navy teal turquoise",
         "purple": "purple lavender violet magenta maroon burgundy", "pink": "pink magenta coral", "brown": "brown", "beige": "beige cream tan khaki ivory", "white": "white cream ivory", "grey": "grey gray silver charcoal", "black": "black charcoal"}


def tints(text):
    """Các họ màu trong lời tả áo; một chữ có thể thuộc hai họ (teal vừa xanh lá vừa xanh dương)."""
    words = set(re.findall(r"[a-z]+", str(text).lower()))
    return {name for name, shades in TINTS.items() if words & set(shades.split())}


STYLES = {"búi": r"\bbun\b|updo|bouffant", "buộc": r"pony|\btied\b(?! up in a bun)", "tết": r"braid", "xoăn": r"curl", "ngắn": r"short"}


def same_head(portrait, frame):
    """Người trong khung giống người trên chân dung tới đâu nhờ mặt mũi; None là không thể (khác nam nữ, da sáng với da sẫm). Màu tóc nặng nhất; lớn bé và sắc da hay bị đọc lệch nên nhẹ hơn."""
    kinds, skins = ([str(p.get(k)).lower() for p in (portrait, frame)] for k in ("kind", "skin"))
    if (kinds[0] in ("man", "boy")) != (kinds[1] in ("man", "boy")) or set(skins) == {"light", "dark"}: return None
    first = [next((w for w in re.findall(r"[a-z]+", str(p.get("hair")).lower()) if w in HAIR), None) for p in (portrait, frame)]
    old = {"grey", "gray", "white", "silver"}                                             # tóc xám và tóc trắng đọc lẫn nhau, coi như một
    same = first[0] and (HAIR.get(first[0]) is HAIR.get(first[1]) or old >= set(first))
    hair = 4 if same else 0 if other_hair(portrait.get("hair"), frame.get("hair")) else 2
    style = [{n for n, words in STYLES.items() if re.search(words, str(p.get("hair")).lower())} for p in (portrait, frame)]
    return hair + 2 * (kinds[0] == kinds[1]) + (skins[0] == skins[1]) + bool(style[0] & style[1])


@functools.lru_cache(maxsize=None)
def dress_of_portrait(path):
    people = [p for p in look(_jpeg(path, width=640), ASK_DRESS).get("people") or [] if isinstance(p, dict)]
    return people[0] if len(people) == 1 else None


def own_clothes(portrait, frame):
    """Áo trong khung có phải áo trên chân dung không: màu áo ngoài của bên này phải có ở bên kia và ngược lại. Đồ liền thân lúc đọc vào ô áo, lúc đọc vào ô quần."""
    whole = lambda p: re.search(r"overall|dress|jumpsuit|pinafore|robe", str(p.get("top")).lower())
    text = {id(p): f"{p.get('top')} {p.get('bottom') if whole(p) or whole(q) else ''}" for p, q in ((portrait, frame), (frame, portrait))}
    outer = lambda p: tints(re.split(r" over | with ", str(p.get("top")))[0]) or tints(text[id(p)])
    return bool(outer(frame) & tints(text[id(portrait)]) and outer(portrait) & tints(text[id(frame)]))


def swapped_clothes(path, portraits):
    """Lỗi tráo áo của một khung: người nhận ra được nhờ mặt mũi mà áo lại là áo của người khác trong cùng cảnh, không phải áo mình.
    Ghép cả nhóm người trong khung với chân dung cùng lúc; có cách ghép nào hợp áo cả nhóm mà mặt mũi kém không đáng kể thì thôi. Chủ áo còn mặc áo ấy thì chỉ báo khi hai người cùng loại (hai cô, hai bé gái): khác loại thường chỉ là trùng màu."""
    if len(portraits) < 2: return []
    cast = [(name, d) for name, p in portraits if (d := dress_of_portrait(p))]
    ask = lambda: [f for f in look(_jpeg(path, width=1024), ASK_DRESS).get("people") or [] if isinstance(f, dict)]
    people = ask() or ask(); n, m = len(people), len(cast); ways = []
    for pick in (zip(range(n), p) for p in itertools.permutations(range(m), n)) if n <= m else (zip(p, range(m)) for p in itertools.permutations(range(n), m)):
        pairs = list(pick); heads = [same_head(cast[c][1], people[f]) for f, c in pairs]
        if None not in heads: ways.append((sum(heads), sum(own_clothes(cast[c][1], people[f]) for f, c in pairs), pairs))
    if not ways: return []
    best = max(w[0] for w in ways)
    if any(own == len(pairs) and best - total < 4 for total, own, pairs in ways): return []
    who = dict(max(ways, key=lambda w: w[:2])[2]); faults = []
    for f, c in who.items():
        if own_clothes(cast[c][1], people[f]): continue
        for i, (name, d) in enumerate(cast):
            if i == c or not own_clothes(d, people[f]): continue
            owner = next((people[g] for g, k in who.items() if k == i), None)
            if owner is None or not own_clothes(d, owner) or owner.get("kind") == people[f].get("kind"): faults.append(f"{SWAPPED}: {cast[c][0]} mặc áo của {name} ({people[f].get('top')})"); break
    return faults


# Thầy 17/12/2026 (bai618f-c3): «kích thước 2 người ko ổn, một người to như khổng lồ (bà), cháu Rosie quá bé… ảnh nên check kích thước nhân vật cho kỹ,
# nếu ok thì mới sinh phim». Hỏi Qwen ước chiều cao từng người rồi so với chiều cao thật theo tuổi trong dàn nhân vật (không để Qwen tự phán «to quá»:
# câu hỏi định tính bỏ lọt cảnh này). Chỉ so hai người đứng cách máy quay gần bằng nhau (chân cùng tầm theo chiều dọc), khác tầm thì xa gần làm méo tỉ lệ.
ASK_SCALE = ("Look carefully at this animation frame. For EVERY human character, estimate the full standing height from the soles of the feet to the top of the head, "
             "as a percentage of the picture height (if the legs are hidden, extend the body as if standing), and the vertical position of the feet as a percentage "
             "of the picture height measured from the top edge. Answer with JSON only: "
             '{"people": [{"who": "<short description>", "kind": "<adult or child>", "posture": "<standing, or sitting, kneeling, bending, lying, other>", '
             '"height_pct": <number>, "feet_pct": <number>}], '
             '"giant": <true if one character looks enormous or huge next to another, or another looks tiny, false if the sizes look natural for their ages>}')
SCALE_AT_SAME_DEPTH = 15          # hai người chỉ so sánh khi chân cách nhau không quá ngần này (% chiều cao ảnh)
SCALE_TOLERANCE = 1.2             # được lệch tối đa ngần này lần so với tỉ lệ chiều cao thật
SCALE_READS = 2                   # hai lượt đọc cùng báo lệch mới tính (Qwen ước lượng hay sai một lượt)
SCALE = "kích thước nhân vật lệch (người quá to hay quá bé so với nhau)"


def stature(age):
    """Chiều cao ước lượng (cm) theo tuổi; người già thấp hơn người trưởng thành."""
    table = {3: 96, 4: 103, 5: 110, 6: 116, 7: 122, 8: 128, 9: 133, 10: 138, 11: 144, 12: 150, 13: 156, 14: 162, 15: 166, 16: 168, 17: 170}
    if age >= 65: return 158
    return table.get(age, 168 if age >= 18 else 100)


def scale_limit(key):
    """Tỉ lệ cao nhất được phép giữa người lớn và trẻ em của cảnh (theo tuổi trong dàn nhân vật), kèm tolerance. None: cảnh không có đủ cả hai,
    hay không biết dàn nhân vật (phim Book 1 viết tay, đã duyệt) thì không soát."""
    try: import doi_canh, book_plan
    except ImportError: return None
    try:
        code, i = doi_canh.split(key)
        found = doi_canh.find(code) if i is not None else None
        if not found: return None
        cast = [w for w in doi_canh.cast_of(found[2], i).values() if w not in books.PETS]
        ages = [int(book_plan.age(w)) for w in cast]
    except (OSError, ValueError, KeyError, IndexError): return None          # không đọc được dàn nhân vật: không soát, không chặn quay
    kids, adults = [a for a in ages if a < 13], [a for a in ages if a >= 18]
    if not kids or not adults: return None
    return max(stature(a) for a in adults) / min(stature(a) for a in kids) * SCALE_TOLERANCE


def scale_off(seen, limit):
    """Mô tả lỗi nếu một người lớn cao quá `limit` lần một đứa trẻ đứng cùng tầm xa gần; chuỗi rỗng là ổn."""
    people = [p for p in (seen.get("people") or []) if isinstance(p, dict) and isinstance(p.get("height_pct"), (int, float)) and p["height_pct"] > 0
              and str(p.get("posture", "standing")).lower().startswith("stand")]          # ngồi, quỳ, cúi thì chiều cao ước lượng vô nghĩa
    kids = [p for p in people if str(p.get("kind", "")).lower().startswith("child") and isinstance(p.get("feet_pct"), (int, float))]
    adults = [p for p in people if str(p.get("kind", "")).lower().startswith("adult") and isinstance(p.get("feet_pct"), (int, float))]
    worst = ""
    for a in adults:
        for k in kids:
            if abs(a["feet_pct"] - k["feet_pct"]) > SCALE_AT_SAME_DEPTH: continue
            ratio = a["height_pct"] / k["height_pct"]
            if ratio > limit and not worst: worst = f"{a.get('who', 'người lớn')} cao gấp {ratio:.1f} lần {k.get('who', 'trẻ em')} (tối đa {limit:.1f})"
    return worst


def scale_faults(key, path):
    """Lỗi kích thước nhân vật của một khung; rỗng là ổn. Hai lượt đọc cùng báo mới tính."""
    limit = scale_limit(key)
    if limit is None: return []
    jpeg, found = _jpeg(path), []
    for _ in range(SCALE_READS):
        found.append(scale_off(look(jpeg, ASK_SCALE), limit))
    return [f"{SCALE}: {found[0]}"] if all(found) else []


# Thầy 28/12/2026 (bai609d-F): bé trai 9 tuổi cao hơn chị 11 tuổi. scale_off chỉ bắt người lớn cao quá so với trẻ em và để Qwen ước chiều cao.
# Ở đây Qwen chỉ khoanh khung từng nhân vật có tên (hai lượt đo gần như trùng nhau), rồi so mọi cặp, cả hai chiều.
# Tỉ lệ đo được lệch quá ngần này lần so với chiều cao thiết kế (faces.HEIGHT) là sai. Ngưỡng chọn bằng mắt trên 33 ảnh bị bắt đầu tiên (28/12/2026):
SIZE_CHILD = 1.2                  # có trẻ em, trẻ em vẽ quá to; hoặc hai trẻ em lệch nhau theo chiều nào cũng vậy
SIZE_NEAR = 0.93                  # trẻ em thiết kế thấp hẳn hơn mà vẽ cao từ 0,93 lần người kia thì nhìn như bằng nhau
SIZE_CLEARLY = 0.88               # «thấp hẳn hơn»: thiết kế dưới ngần này lần
SIZE_SMALL_CHILD = 1.3            # trẻ em vẽ hơi nhỏ so với người lớn thì nhìn vẫn tự nhiên
SIZE_MOVING = 1.23                # có người đang chạy, đi: thân nghiêng nên nới thêm một chút, và chỉ bắt người bị vẽ quá to
SIZE_BENT = {"bend": 1.15, "kneel": 1.12, "crouch": 1.12, "squat": 1.12}      # trẻ em cúi, quỳ mà vẫn cao ngang người lớn đứng cạnh: đứng dậy là to hơn hẳn
SIZE_ADULTS = 1.35                # hai người lớn chênh nhau tự nhiên hơn
SIZE_SAME_DEPTH = 60              # chân cách nhau không quá ngần này (phần nghìn chiều cao ảnh) thì coi là đứng cùng tầm


def ask_bodies(names):
    who = "; ".join(f'"{n}": {t}' for n, t in enumerate(names, 1))
    return (f"These named characters should be in the picture: {who}. For each one you can find, give the bounding box of the whole body, from the very top of the head "
            "(hair included, raised arms, held objects and hats excluded) down to the soles of the shoes. Coordinates are 0-1000 relative to the picture. "
            'Answer with JSON only: {"people": [{"id": <number>, "body": [x1, y1, x2, y2], '
            '"posture": "<standing straight, sitting, kneeling, bending, lying, jumping, other>", "feet_visible": <true or false>}]}')


def people_of(key):
    """Id gốc các nhân vật người của một khung phim Book 2–36; rỗng nếu không biết dàn nhân vật."""
    try: import doi_canh, faces
    except ImportError: return []
    try:
        code, i = doi_canh.split(key)
        found = doi_canh.find(code) if i is not None else None
        return [w for w in doi_canh.cast_of(found[2], i).values() if w in faces.FACES] if found else []
    except (OSError, ValueError, KeyError, IndexError): return []            # không đọc được dàn nhân vật: không soát, không chặn quay


def sizes_off(found):
    """Mô tả cặp lệch nhất trong {id: {body, posture, feet_visible}}; chuỗi rỗng là ổn. Chỉ so người đứng, đi, chạy (trẻ em cúi, quỳ thì so với người đứng), thấy chân, cùng tầm xa gần."""
    from faces import HEIGHT
    people, moving, unclear, bent = [], set(), set(), {}
    for who, p in found.items():
        try: top, feet = float(p["body"][1]), float(p["body"][3])
        except (TypeError, ValueError, KeyError, IndexError): continue
        posture = str(p.get("posture", "")).lower()
        if feet > top and p.get("feet_visible") is True and posture.startswith(("stand", "walk", "run", "other", *SIZE_BENT)): people.append((who, feet - top, feet))
        if posture.startswith(("walk", "run", "other")): moving.add(who)
        if posture.startswith("other"): unclear.add(who)
        bent.update({who: limit for start, limit in SIZE_BENT.items() if posture.startswith(start)})
    worst, said = 1.0, ""
    for n, (a, high, feet) in enumerate(people):
        for b, other, ground in people[n + 1:]:
            if abs(feet - ground) > SIZE_SAME_DEPTH: continue
            real, seen = HEIGHT[a] / HEIGHT[b], high / other
            grown = [HEIGHT[w] >= HEIGHT["june"] for w in (a, b)]
            too_big = seen / real if HEIGHT[a] < HEIGHT[b] else real / seen                      # > 1: người thấp hơn bị vẽ to
            limit = SIZE_ADULTS if all(grown) else SIZE_SMALL_CHILD if any(grown) and too_big < 1 else SIZE_CHILD
            gap = min(real, 1 / real)
            short, tall = (a, b) if HEIGHT[a] < HEIGHT[b] else (b, a)
            if bent.keys() & {a, b}:
                if tall in bent or too_big < 1 or all(grown): continue
                limit = bent[short]
            elif moving & {a, b}:
                # Tư thế nào cũng chỉ làm người ta thấp xuống: người thấp đi vì đang chạy thì bỏ qua, còn người đang chạy mà vẫn to quá là sai thật (763e).
                if all(grown) or (too_big < 1 and (any(grown) or short in moving)) or (too_big > 1 and tall in unclear): continue
                limit = SIZE_MOVING
            if too_big > 1 and not all(grown) and gap <= SIZE_CLEARLY: limit = min(limit, SIZE_NEAR / gap)
            off = max(too_big, 1 / too_big) / limit
            if off > worst: worst = off; said = f"{a} cao bằng {seen:.2f} lần {b} (đúng thiết kế là {real:.2f})"
    return said


def size_faults(key, path):
    """Lỗi chiều cao giữa các nhân vật có tên; hai lượt đo cùng báo mới tính."""
    who = people_of(key)
    if len(who) < 2: return []
    import faces
    jpeg, said = _jpeg(path, width=1280), ""
    for _ in range(SCALE_READS):
        found = {}
        for p in look(jpeg, ask_bodies([faces.FACES[w].replace("{hat}", "a hat") for w in who])).get("people") or []:
            n = str(p.get("id")) if isinstance(p, dict) else ""
            if n.isdigit() and 1 <= int(n) <= len(who): found[who[int(n) - 1]] = p
        said = sizes_off(found)
        if not said: return []
    return [f"{SCALE}: {said}"]


# LTX tự tiến máy quay dù lời quay dặn đứng yên: nửa sau người lớn mất đầu, ảnh nguồn vẫn đủ đầu (29/12/2026: 9 clip hỏng thật, xem bằng mắt).
# Phép này bắt 8/9, sót bai608f-c2 (chỉ mất mắt, còn mũi miệng). Chỉ hỏi máy đọc ảnh thì 9 clip tốt khác cũng bị chê (người qua đường, nhắm mắt, đội mũ); 9 clip đó máy quay đều đứng yên, nên đo độ phóng trước.
HEADLESS = "máy quay tiến sát, người trong cảnh mất đầu"
ZOOMED = 1.06                                                                   # clip hỏng đo được từ 1,10; clip báo nhầm cao nhất 1,03
HEAD_AT = (0.7, 0.82, 0.95)
ASK_HEAD = ("Look at the edges of this picture and at the people standing, sitting or kneeling near the viewer. List every main person (not tiny background passers-by, not animals or toys), "
            "also a person of whom only a part is inside the picture. Return JSON only: "
            '{"people":[{"who":"short description of clothes","eyes_visible":true or false,'
            '"why_not":"null, or: head is above the top edge / face is past the left or right edge / eyes closed / shaded by a hat / looking down / turned away / hidden behind something",'
            '"face_cut":"none, or: top / left / right — the picture edge that cuts through the face or hides it (cut hair or hat alone is none)"}]}')


def head_out(seen):
    """Có người chính nào mất mặt vì mép khung không (mép trên, trái hay phải); nhắm mắt, quay mặt đi hay bị che thì không tính."""
    gone = lambda p: p.get("face_cut") in ("top", "left", "right") or p.get("eyes_visible") is False and any(x in str(p.get("why_not")) for x in ("above the", "past the"))
    return any(isinstance(p, dict) and gone(p) for p in (seen or {}).get("people") or [])


def zoom_of(path):
    """Máy quay tiến sát mấy lần từ đầu tới cuối clip (phong.py, đo bằng điểm ảnh); None là không đo được."""
    real, here = os.path.realpath(path), os.path.realpath(HERE)
    run = subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-v", f"{os.path.dirname(real)}:/clips:ro",
                          "-v", f"{here}:/code:ro", "--entrypoint", "python3", "vidgen-avatar:1", "/code/phong.py", f"/clips/{os.path.basename(real)}"],
                         capture_output=True, text=True, check=True, timeout=600)
    value = run.stdout.split()[-1]
    return None if value == "?" else float(value)


def used_end(key, heard, path):
    """Giây cuối của phần clip thật sự vào video Book 2+ (cùng cách cắt với video/build_anh.py cut_of); None khi dùng cả clip.
    LTX hay tiến máy quay ở cuối clip, sau câu nói: phần đó bị cắt bỏ nên không đáng quay lại (bai627a-c3, 29/12/2026)."""
    number = re.match(r"bai(\d+)", key)
    if not number or int(number.group(1)) <= 600 or not heard.get("ok") or not heard.get("at"): return None
    start, end = max(0.0, heard["at"][0] - 1.0), heard["at"][1] + 1.5
    return round(min(duration(path), max(end, start + 4.0)), 3)


def head_cut_in_clip(path, d=None):
    """Nửa sau clip có người chính mất mặt vì mép khung. Máy quay tiến sát: một thời điểm là đủ. Máy quay đứng yên: người vẫn có thể tự trôi sát ống kính
    (bai634a-c3, phông đo 0,91), nhưng máy đọc ảnh hay chê nhầm một khung, nên phải thấy ở cả hai thời điểm cuối."""
    zoom, d = zoom_of(path), d or duration(path)
    out = lambda f: head_out(look(_jpeg(path, round(d * f, 2)), ASK_HEAD))
    if zoom is not None and zoom < ZOOMED: return all(out(f) for f in HEAD_AT[:0:-1]) and not out(0.02)
    return not out(0.02) and any(out(f) for f in HEAD_AT)


def inspect(key, path):
    """Soát một tệp đã sinh; trả danh sách lỗi. Máy soát không chạy được thì ném lỗi (thử lại sau, không tính là clip hỏng)."""
    if split(key)[1][0] != "c":
        seen = look_counts(_jpeg(path))
        problems = judge(expected(key), seen) if key in EXPECT else ([TEXT] if seen.get("text") else [])
        # Câu hỏi chung đọc quá tay với người lớn đội gối (bai643e-den, 14/12/2026): cảnh theo kịch bản không có trẻ em thì bỏ lỗi này.
        if DANGER in problems and children_in(key) is False: problems.remove(DANGER)
        if DANGER in problems and hazards_cleared(look(_jpeg(path), ASK_HAZARDS)): problems.remove(DANGER)
        if TEXT not in problems and look(_jpeg(path), ASK_OVERLAY).get("overlay") is True: problems.append(TEXT)
        if black_edges(path): problems.append(BARS)
        if arthur_capless(key, seen): problems.append("ông Arthur đầu trần, thiếu mũ lưỡi trai")
        if arthur_bushy(key, seen): problems.append("ông Arthur tóc xù bung ra quanh mũ")
        if extra_hands(look(_jpeg(path), ASK_HANDS)): problems.append(LIMBS)
        if DANGER not in problems and has_child(key) and look(_jpeg(path), ASK_FIRE).get("fire") is True: problems.append(DANGER)
        return problems
    heard = listen(key, path)
    problems = [] if heard["ok"] else [f"nghe không đúng câu thoại: «{heard.get('heard', '')[:120]}»"]
    problems += clip_faults(path)
    if grown := extra_in_clip(key, path): problems.append(grown)
    if head_cut_in_clip(path, used_end(key, heard, path)): problems.append(HEADLESS)
    if late := late_speech(path): problems.append(late)
    if cap_off_in_clip(key, path): problems.append("ông Arthur đầu trần, thiếu mũ lưỡi trai")
    if heard.get("lead", 0) >= loi.STRAY: problems.append(f"{BABBLE}: «{heard.get('heard', '')[:120]}»")
    if swapped := wrong_speaker(key, path, heard.get("at") if heard["ok"] else None): problems.append(swapped)
    return problems
