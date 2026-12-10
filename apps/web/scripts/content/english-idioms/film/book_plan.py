"""Chia sẵn dàn nhân vật cho từng Book và cặp nhân vật, bối cảnh cho từng phim (10/12/2026).

Trước đó để Qwen tự chọn: 92% cảnh 1 ở sân sau hoặc bếp, Rosie có mặt trong 83% phim, mèo gần như không xuất hiện.
Chia bằng mã thì đều, và chạy lại ra đúng như cũ.
"""
import random

from series_cast import SERIES

CAST_SIZE, FILMS = 12, 30
AGE = {c["id"]: int(c["age"] or 0) for c in SERIES}
PETS = [c["id"] for c in SERIES if not c["age"]]
# Mỗi Book 2 hoặc 3 con vật (thầy 10/12/2026: «mỗi book 2 con, có thể 3»)
PET_SETS = [["biscuit", "pepper"], ["marmalade", "clover"], ["biscuit", "marmalade", "pepper"],
            ["biscuit", "clover"], ["marmalade", "pepper"], ["biscuit", "marmalade", "clover"]]
PLACES = [
    "in the farmhouse kitchen", "in the sunny backyard", "at the neighborhood diner", "in a bright grocery store aisle",
    "in a sunny school classroom", "on the green soccer field", "on a quiet city sidewalk", "in the cozy public library",
    "at the town park by the duck pond", "in a small warm bakery", "in a red barn with hay bales", "at the bus stop on a sunny street",
    "in a cozy living room", "in the garage workshop", "at the outdoor fruit market", "in the school gym",
    "on a sandy beach", "in a flower garden", "in an office with big windows", "at the playground",
    "on a trail in the autumn woods", "in a bicycle repair shop", "at the county fair", "on the wooden front porch",
]


def age(who):
    return AGE[who]


def cast_for(book):
    """12 vai: Rosie, 2 trẻ em nữa, 2 người già, còn lại người lớn, và 2–3 con vật. Các vai thay phiên qua các Book."""
    humans = [c["id"] for c in SERIES if c["age"] and c["id"] != "rosie"]
    kids = [h for h in humans if AGE[h] < 18]
    old = [h for h in humans if AGE[h] >= 60]
    adults = [h for h in humans if 18 <= AGE[h] < 60]
    pets = PET_SETS[(book - 2) % len(PET_SETS)]

    def turn(group, k):
        start = (book - 2) * k
        return [group[(start + j) % len(group)] for j in range(k)]
    return ["rosie"] + turn(kids, 2) + turn(old, 2) + turn(adults, CAST_SIZE - 5 - len(pets)) + pets


def plan_for(book, cast):
    """30 phim: {pair: [người nói chính, bạn diễn], extra: vai thêm ở cảnh 4 hoặc None, places: [cảnh 1, cảnh 2–3, cảnh 4]}.
    Cứ 5 phim thì 3 phim có con vật. Ai đang ít vai nhất thì được xếp trước."""
    rng = random.Random(book)
    humans = [c for c in cast if c not in PETS]
    pets = [c for c in cast if c in PETS]
    used = {c: 0 for c in cast}

    def take(group, busy):
        pick = min((c for c in group if c not in busy), key=lambda c: (used[c], rng.random()))
        used[pick] += 1
        return pick
    plan = []
    for k in range(FILMS):
        shape = ("h p h", "h h -", "h h p", "h h h", "h p -")[k % 5].split()
        members = []
        for kind in shape:
            members.append(None if kind == "-" else take(humans if kind == "h" else pets, members))
        n = len(PLACES)
        places = [PLACES[(book * 7 + k + step) % n] for step in (0, n // 3, 2 * n // 3)]
        plan.append(dict(pair=members[:2], extra=members[2], places=places))
    return plan
