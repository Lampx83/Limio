"""Ví dụ thứ ba của mỗi thành ngữ (thầy 05/12: mỗi trang thành ngữ có 3 ví dụ). Hàm thuần."""
import html
import re

from newtext_rules import VIET, core, words

LIST = re.compile(r"(<strong>Examples?</strong>.*?<ul[^>]*>)(.*?)(</ul>)", re.S)
ITEM = re.compile(r"<li[^>]*>(.*?)</li>", re.S)


def block_examples(body):
    found = LIST.search(body)
    return [html.unescape(re.sub(r"<[^>]+>", "", t)).strip() for t in ITEM.findall(found[2])] if found else []


def add_example(body, sentence):
    """Thêm một ví dụ vào đúng danh sách ví dụ; đã đủ ba thì để nguyên."""
    found = LIST.search(body)
    if not found:
        raise ValueError("khối không có danh sách ví dụ")
    if len(ITEM.findall(found[2])) >= 3:
        return body
    style = re.search(r"<li[^>]*>", found[2])[0]
    head = found[1].replace("<strong>Example</strong>", "<strong>Examples</strong>")
    return body[:found.start()] + head + found[2] + f"{style}{html.escape(sentence, quote=False)}</li>" + found[3] + body[found.end():]


def _bag(text):
    return set(re.findall(r"[a-z']+", text.lower()))


def third_problems(idiom, sentence, have):
    if not isinstance(sentence, str) or not sentence.strip():
        return ["thiếu câu"]
    out = []
    if VIET.search(sentence) or "\n" in sentence or "<" in sentence:
        out.append("câu phải là một dòng tiếng Anh")
    if not 7 <= words(sentence) <= 22:
        out.append("câu dài 7–22 từ")
    need = core(idiom)
    if sum(w[:4] in sentence.lower() for w in need) < (len(need) + 1) // 2:
        out.append("câu phải dùng thành ngữ")
    if any(len(_bag(sentence) & _bag(e)) / len(_bag(sentence) | _bag(e)) >= 0.6 for e in have):
        out.append("câu quá giống ví dụ đã có")
    if not re.search(r"[.!?][”\"']?$", sentence.strip()):
        out.append("câu cần dấu kết")
    return out
