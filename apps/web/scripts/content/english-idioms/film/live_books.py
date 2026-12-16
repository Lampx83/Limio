"""Chân dung cử động cho nhân vật Book 2–35 (thầy 10/12/2026: «phải làm cho tất cả các book»).

Khoá `fam-<id>_b<N>-c2` làm clip từ chân dung `nv_<id>_b<N>`. Book 1 giữ nét diễn đã duyệt (worker.FAMILY_MOVE); Book 2–35
mỗi (nhân vật, Book) một kiểu cử động riêng. Không tả quần áo: mỗi Book một bộ khác, chân dung đã mang sẵn.
"""
import re

from series_cast import SERIES

CAST = {c["id"]: c for c in SERIES}
FEMALE = re.compile(r"\b(girl|woman|grandmother|policewoman)\b", re.I)
PET_KIND = {"marmalade": "cat", "biscuit": "dog", "pepper": "parrot", "clover": "pony"}
# thầy 11/12/2026: «4 con vẹt này đều có chung một kiểu chuyển động… cử động các nhân vật cần phong phú».
# Mỗi clip = một động tác chính (11 kiểu) + một kiểu kết (7 kiểu), chọn theo (nhân vật, Book): 11 và 7 nguyên tố cùng nhau nên
# một nhân vật qua 35 Book không lặp. Người không cử động bàn tay (tay sinh hay hỏng), không nói; ai cũng đứng yên một chỗ.
HUMAN = (
    "turns the head far to the left as if something caught the eye, watches it for a moment, then swings back with a surprised smile",
    "looks up high and moves the eyes and head slowly from one side all the way to the other, full of wonder",
    "lets out a huge yawn with the eyes squeezed shut, gives the head a quick shake to wake up, then blinks brightly",
    "scrunches up the nose, tips the head back and gives one big silent sneeze, then looks sheepish",
    "sways the head and shoulders from side to side to a happy tune with the eyes closed",
    "gasps with the eyebrows shooting up and the mouth in a round O, then bursts out laughing so the shoulders shake",
    "narrows the eyes and leans the head forward suspiciously, peers left and then right like a detective, then relaxes",
    "puffs out both cheeks, holds it as long as possible, then lets it all go in a silly giggle",
    "shakes the head slowly with pursed lips as if refusing, then gives in with a big shrug of the shoulders and a smile",
    "looks down shyly, peeks up from under the eyebrows, then beams",
    "closes the eyes and takes a deep sniff as if smelling something delicious, lifting the chin, then sighs with delight",
)
HUMAN_END = (
    "ends with a slow wink at the camera",
    "ends with two quick happy nods",
    "ends by raising both eyebrows playfully",
    "ends with a wide warm grin",
    "ends by tilting the head to one side with a curious look",
    "ends with a soft chuckle that crinkles the eyes",
    "ends by lifting the chin with a proud, pleased smile",
)
PET = {
    "parrot": (
        "bobs the head up and down fast as if dancing to a beat",
        "spreads one wing out wide in a long stretch, then folds it back neatly",
        "ruffles its feathers so they puff up a little, gives one quick shake, then they lie flat again, its face always in full view",
        "tips the head almost upside down to peer at the camera, then turns it upright again",
        "bends down and preens the chest feathers with the beak, then looks up",
        "turns the head far round to look over its shoulder, then snaps back",
        "flaps both wings quickly while the feet stay gripping the perch, then settles",
        "rocks the whole body from side to side on the perch, lifting one foot and then the other",
        "opens the beak in a big yawn, half closes the eyes sleepily, then wakes with a start",
        "raises the feathers on top of its head in surprise with the eyes wide, then lets them fall flat",
        "cocks its head to the left, then to the right, then looks straight up, listening very hard",
    ),
    "cat": (
        "lifts one front paw, licks it and washes its face",
        "opens its mouth in an enormous lazy yawn showing little teeth",
        "darts its head left, then right, then up, as if hearing tiny noises",
        "flattens its ears and crouches a little, then pops up with wide round eyes",
        "closes its eyes and pushes its cheek sideways as if being stroked",
        "sneezes suddenly, shakes its head and looks offended",
        "stretches its front legs forward and arches its back high, then sits up again",
        "swishes its tail high from side to side while staring with narrowed eyes",
        "tilts its head far to one side with huge round curious eyes",
        "dozes off with the head slowly sinking, then jerks wide awake",
        "licks its nose, then looks back over its shoulder at a sound",
    ),
    "dog": (
        "tilts its head far to one side, then far to the other side",
        "shakes its whole body as if shaking off water, the ears flapping",
        "lifts a back leg and scratches behind its ear",
        "pants with its tongue hanging out while its tail wags very fast",
        "raises its nose and sniffs the air eagerly in one direction, then another",
        "throws its head back in a long silent howl",
        "yawns widely and smacks its lips sleepily",
        "pricks up its ears, stares hard to one side, then looks back with a start",
        "lifts one front paw and holds it up politely",
        "lowers its head with big pleading puppy eyes, then brightens up",
        "snaps its mouth shut twice, then looks very puzzled",
    ),
    "pony": (
        "shakes its shaggy mane wildly from side to side",
        "nods its head up and down energetically",
        "curls up its top lip and shows its teeth in a silly grin",
        "blows hard through its nose so that its lips flutter",
        "turns its head far back to look at its own side",
        "stretches its neck forward to sniff right at the camera",
        "swivels its two ears in different directions and listens",
        "yawns with its mouth wide open",
        "tosses its forelock out of its eyes with a flick of the head",
        "chews slowly as if enjoying a carrot, the eyes half closed",
        "lowers its head very low, then lifts it high and proud",
    ),
}
PET_END = (
    "ends by looking straight into the camera and blinking slowly",
    "ends by tilting its head curiously",
    "ends with a little shake from head to tail",
    "ends with its eyes half closed, looking very pleased",
    "ends by perking up suddenly as if hearing its name",
    "ends by turning its head to one side and back",
    "ends with two quick blinks",
)
ORDER = [c["id"] for c in SERIES]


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


def mains_of(kind):
    return PET.get(kind, HUMAN)


def tails_of(kind):
    return PET_END if kind in PET else HUMAN_END


def parts_of(who):
    """(động tác chính, kiểu kết) của một nhân vật ở một Book: pepper_b7."""
    base = base_of(who)
    book = int(who[len(base) + 2:] or 1)
    kind, turn = kind_of(base), book + ORDER.index(base) * 3       # hai người cùng Book lệch nhau ba nấc
    mains, tails = mains_of(kind), tails_of(kind)
    return mains[turn % len(mains)], tails[turn % len(tails)]


# thầy 12/12/2026 (live:tilly_b8): «giơ tay lên nhưng bóng lại không rơi xuống -> phản khoa học». Nhân vật cầm sẵn một vật trong chân dung thì clip phải giữ
# vật đó trong tay suốt clip: không buông, không để lơ lửng, tay không giơ lên cao.
# Chỉ những chân dung có vật trong tay thật (đã soát 12/12 trên các clip có sẵn): đặt vật không có trong ảnh thì LTX bịa thêm ra.
HELD = {
    "tilly": "soccer ball tucked firmly under one arm",
    "alfie": "wooden spoon held in his hand",
    "marcus": "red coffee mug held in his hand",
    "penny": "microphone and the notepad held in her hands",
}
HELD_ONLY = {                                   # (nhân vật, Book) có vật, còn các Book khác của họ thì chân dung không mang
    "jasper_b9": "skateboard held by his side",
    "jasper_b11": "skateboard held by his side",
}


def hold_of(who):
    """Câu buộc giữ vật cầm trong chân dung (rỗng nếu chân dung đó không cầm gì)."""
    item = HELD_ONLY.get(who) or HELD.get(base_of(who))
    if not item:
        return ""
    return (f" The {item} stays exactly where it is in the picture the whole time: it is held the entire clip, never let go, never floating, "
            "never breaking in two, and the arms stay down and do not lift it or wave.")


def act_of(who):
    """Câu tả cử động cho clip chân dung của `who` (Book 2–35; Book 1 giữ nét đã duyệt ở worker.FAMILY_MOVE)."""
    main, tail = parts_of(who)
    kind = kind_of(base_of(who))
    manner = ""
    if kind in ("girl", "boy"):
        manner = " with quick, bouncy, exaggerated energy,"
    elif kind.startswith("old"):
        manner = " slowly and gently,"
    hold = hold_of(who)
    return f"{main},{manner} and {tail}" + (f".{hold}" if hold else "")
