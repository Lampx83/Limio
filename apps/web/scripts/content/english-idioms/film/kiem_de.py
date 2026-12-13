"""Kiểm đề một khung trước khi vẽ (13/12/2026: đề không thể đạt thì vẽ bao nhiêu lần cũng trượt). Hàm thuần."""
import re

import books

MOTION = re.compile(r"\b(?:then|again)\b", re.I)
# Thầy 10/12/2026: không vẽ trẻ em trong cảnh nguy hiểm
DANGER = re.compile(r"\b(?:stand(?:s|ing)? (?:up )?on (?:a|an|the|her|his) (?:[\w-]+ ){0,3}?(?:chair|stool|ladder|table|crate|box|counter|bale|stack|fence|wall)|climb\w*|"
                    r"candles?|flames?|oven|stove|ladder|on (?:a|the) roof)\b", re.I)
SHORT = re.compile(r" (?:in|with|wearing) ")


def body_of(img, i):
    """Phần tả cảnh: bỏ câu đếm ở cuối và, với khung sửa từ khung trước, câu mở «the same scene …»."""
    body = img.rpartition("; exactly ")[0] or img
    return body.split("nobody else: ", 1)[-1] if i == 2 else body


def scene_problems(img, tags, i, children=()):
    """Chỗ khiến khung khó đạt, viết cho Qwen đọc. `tags`: {A/B/C: nhãn nhân vật}; `children`: chữ của nhân vật trẻ em."""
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
    if MOTION.search(body):
        out.append("a still picture shows one single moment: no «then» or «again», no sequence of actions")
    if children and DANGER.search(body):
        out.append("a child is shown in a dangerous situation (standing on furniture, climbing, fire, oven, ladder): keep every child safely on the ground")
    return out
