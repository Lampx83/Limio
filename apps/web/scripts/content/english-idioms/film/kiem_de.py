"""Kiểm đề một khung trước khi vẽ (13/12/2026: đề không thể đạt thì vẽ bao nhiêu lần cũng trượt). Hàm thuần."""
import re

import books

MOTION = re.compile(r"\b(?:then|again)\b", re.I)
# Thầy 10/12/2026: không vẽ trẻ em trong cảnh nguy hiểm
DANGER = re.compile(r"\b(?:stand(?:s|ing)? (?:up )?on (?:a|an|the|her|his) (?:[\w-]+ ){0,3}?(?:chair|stool|ladder|table|crate|box|counter|bale|stack|fence|wall)|climb\w*|"
                    r"candles?|flames?|oven|stove|ladder|on (?:a|the) roof)\b", re.I)
SHORT = re.compile(r" (?:in|with|wearing) ")
# Người không có tên trong đề: máy vẽ thêm người đó rồi máy soát đếm thừa, vẽ bao nhiêu lần cũng trượt (15/12/2026)
EXTRA = re.compile(r"\b(?:(?:small |distant |tiny )?figures?|silhouettes?|onlookers?|bystanders?|passers?-?by|crowds?|someone|somebody|"
                   r"folks|the boss|(?:a|another) (?:child|kid|person|boy|girl|man|woman|friend|stranger|boss|manager|owner|seller|salesman))\b", re.I)
# Rộng hơn DANGER: cảnh có trẻ em mà dính một trong các thứ này thì không vẽ, không dựng clip, đến khi viết lại (13/12/2026: 4 ảnh đã «đạt»
# có trẻ cạnh bếp, lò và dưới tấm ván). Thà giữ nhầm một cảnh lành còn hơn vẽ một cảnh nguy hiểm.
# Đồ vật máy hay vẽ đầy chữ méo (13/12/2026)
PAPER = re.compile(r"\b(?:papers?|bills?|letters?|signs?|posters?|maps?|newspapers?|notes?|cards?|charts?|lists?|tickets?|menus?|calendars?|labels?|banners?|"
                   r"boards?|sheets?|screens?|envelopes?|receipts?|certificates?|scrolls?|books?|magazines?)\b", re.I)


# Nơi công cộng: máy tự vẽ thêm biển hiệu, chữ trên vỉa hè
PUBLIC = re.compile(r"\b(?:library|market|park|street|sidewalk|cafe|café|diner|bakery|fair|beach|station|school|playground|shop|store|museum|restaurant|town)\b", re.I)


def public_place(img):
    return bool(PUBLIC.search((img or "").split(",")[0]))


def has_paper(img):
    return bool(PAPER.search((img or "").rpartition("; exactly ")[0] or img or ""))


HAZARD = re.compile(r"\b(?:stove|oven|flames?|campfire|candles?|boiling|kettle|knife|climb\w*|ladder|roof|cliff|slope|branch|plank|beam|up high|"
                    r"top shelf|high shelf|leaps?|sleeping (?:[\w-]+ )?doll|doll (?:lying|on the (?:floor|ground))|wade\w*|hang(?:s|ing)? from|edge of (?:a|the) (?!\w*\s*(?:table|desk|bed|rug|sofa))\w+|"
                    r"(?:stands?|standing|balanc\w+) on (?:a|an|the) (?:[\w-]+ ){0,2}?(?:chair|stool|wall|fence|box|table|log|rock))\b", re.I)


def hazard(shot, tags, i, children):
    """Những chữ cho thấy trẻ em có thể gặp nguy trong cảnh `i`: xét cả đề ảnh và lời tả động tác của clip. Cảnh không có trẻ thì rỗng."""
    if not children: return []
    text = [body_of(shot.get("img", ""), i), shot.get("before", ""), shot.get("after", "")]
    found = {m.group(0).lower() for part in text for m in HAZARD.finditer(part)}
    held = [tags[k] for k in children if k in tags]
    found |= {"above a child" for part in text for t in held if re.search(r"\b(?:above|over) (?:the head of )?" + re.escape(t), part, re.I)}
    return sorted(found)


def body_of(img, i):
    """Phần tả cảnh: bỏ câu đếm ở cuối và, với khung sửa từ khung trước, câu mở «the same scene …»."""
    body = img.rpartition("; exactly ")[0] or img
    return body.split("nobody else: ", 1)[-1] if i == 2 else body


# Con vật là đồ chơi, hình vẽ hay hình dáng của đồ vật thì máy soát không đếm
FAKE_BEFORE = r"(?:hot(?= dog)|teddy|like|toy|soft|plush|stuffed|balloon|wooden|paper|painted|cardboard|clay|rubber|ceramic|inflatable|(?:shaped|looks?) like|(?:drawing|picture|painting|statue) of)"
FAKE_AFTER = r"(?:[- ]shaped|[- ](?:toy|costume|mask|sticker|drawing|picture|statue|figurine|puppet|kite|balloon|slippers|bowl|net)| pond| (?=(?:under|down|behind)\b))"


def extra_animals(rest, tags):
    """Con vật có mặt trong lời tả mà không phải nhân vật: «beetle» trong «barks at a beetle»."""
    from book_gen import ANIMAL_WORDS                                 # nhập tại chỗ: book_gen nhập ngược lại kiem_de
    cast = set(re.findall(r"[a-z]+", " ".join(tags.values()).lower()))
    for kind in ("dog", "cat", "parrot", "pony"):                     # «the dog» sau nhãn «the scruffy mongrel …» vẫn là nhân vật
        words_of = books.PET_WORDS[kind].split()
        if cast & set(words_of):
            cast.update(words_of)
    rest = re.sub(r"^(?:in|at|on|inside|outside) [^,]+,", " ", rest.strip(), flags=re.I)          # «by the duck pond» là tên nơi chốn
    one = "(?:%s)" % "|".join(sorted(ANIMAL_WORDS, key=len, reverse=True))          # bỏ đúng tới con vật, không dừng ở chữ đứng trước
    text = re.sub(rf"\b{FAKE_BEFORE}\s+(?:an? |the )?(?:[\w-]+\s+){{0,2}}?{one}\b|\b{one}(?:'s)?{FAKE_AFTER}\b", " ", rest.lower())
    return sorted(set(re.findall(r"[a-z]+", text)) & ANIMAL_WORDS - cast)


def scene_problems(img, tags, i, children=(), spare=None):
    """Chỗ khiến khung khó đạt, viết cho Qwen đọc. `tags`: {A/B/C: nhãn nhân vật}; `children`: chữ của nhân vật trẻ em;
    `spare`: số con vật ngoài dàn mà phim cho phép đếm (không truyền thì không xét)."""
    body, out = body_of(img, i), []
    if books.mark_bare(body) != body:
        out.append("a bare letter A, B or C is used instead of {A}, {B}, {C}")
    for k, tag in tags.items():
        named = len(re.findall(re.escape(tag) + r"(?!['’]s)", body, re.I))
        short = SHORT.split(tag)[0]
        if named > 1:
            out.append("{%s} is described twice, so the picture gets an extra person: name {%s} exactly once" % (k, k))
        elif not named and i != 2 and short.lower() not in body.lower():
            out.append("{%s} is missing from the action" % k)
    rest = body
    for tag in sorted(tags.values(), key=len, reverse=True):          # «the little boy in …» là nhân vật có tên, không tính
        rest = re.sub(re.escape(tag), " ", rest, flags=re.I)
    if EXTRA.search(rest):
        out.append("someone without a name is described («%s»): nobody else is in the picture, not even in the background" % EXTRA.search(rest).group(0))
    if spare is not None and len(extra_animals(rest, tags)) > spare:
        out.append("an extra animal is described (%s) that the picture count does not allow: remove it or use a toy" % ", ".join(extra_animals(rest, tags)))
    if MOTION.search(body):
        out.append("a still picture shows one single moment: no «then» or «again», no sequence of actions")
    if children and DANGER.search(body):
        out.append("a child is shown in a dangerous situation (standing on furniture, climbing, fire, oven, ladder): keep every child safely on the ground")
    if any(re.search(r"\b(?:above|over) (?:the head of )?" + re.escape(tags[k]), body, re.I) for k in children if k in tags):
        out.append("something is held above a child, which looks dangerous for the child: nothing is ever above or over a child")
    return out
