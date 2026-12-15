"""Kiểm công cho trang «Did you know?» / «Behind the words» (hàm thuần): bài viết chỉ được có số, năm, tên riêng mà nguồn đã đọc có.
Máy viết (Qwen) có thể bịa một năm hay một cái tên; chỗ nào nguồn không có thì bị bắt ở đây, không lên bài."""
import re

KINDS = ("history", "words")
MIN_WORDS, MAX_WORDS = 25, 115
LABELS = {"A": "Wiktionary", "B": "The Phrase Finder"}
# từ mở câu thường gặp: không phải tên riêng; từ khác viết hoa ở đầu câu vẫn bị soi
OPENERS = set("""the this that these those it its in on at over long today now later so but and when if as one some many people here there you we they he she
a an to for from with by after before then because while since early first even still just also often sometimes maybe perhaps nobody no not what who why how
both each every most more other another such speakers writers words word english americans american british today's nowadays once soon""".split())
NAMES_OK = {"english", "american", "british", "americans", "wiktionary"}
HISTORY_HINT = re.compile(r"\b(\d{3,4}s?|centur(?:y|ies)|ago|earliest|originally|first (?:recorded|used|written|appeared)|comes? from|came from|began|dates? (?:back|from)|used to)\b", re.I)
VIETNAMESE = re.compile(r"[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]", re.I)
ABOUT_SOURCES = re.compile(r"\b(?:the sources?|source texts?|sources? (?:say|says|state|states|explain|explains)|wiktionary|phrase finder|according to|dictionary lists)\b", re.I)
ABOUT_PICTURE = re.compile(r"\b(?:the (?:picture|image|illustration|photo|drawing|painting) (?:shows?|above|below|here)|in the (?:picture|image|illustration|photo|drawing)|look at the (?:picture|image|illustration))\b", re.I)
GUESS = re.compile(r"\b(might have|may have|could have|perhaps|probably|possibly|maybe)\b", re.I)
LABEL_PREFIX = re.compile(r"^\W*(did you know|behind the words|origin)\b", re.I)


def _norm(text):
    return text.lower().replace("’", "'")


def unsupported(paragraphs, sources, idiom):
    """Số, năm và tên riêng trong bài mà không nguồn nào (và không phải chữ của thành ngữ) có."""
    haystack = _norm(" ".join(sources.values()))
    own = set(re.findall(r"[a-z0-9]+", _norm(idiom)))
    bad = []
    for para in paragraphs:
        text = para.replace("’", "'")
        for m in re.finditer(r"\b\d[\d,]*s?\b", text):
            tok = m.group(0)
            if not re.search(r"(?<![\d])" + re.escape(tok.lower()) + r"(?![\d])", haystack) and tok not in bad: bad.append(tok)
        for m in re.finditer(r"\b[A-Z][a-z]+(?:'[a-z]+)?\b", text):
            tok = m.group(0)
            low = tok.lower().split("'")[0]
            starts = not text[:m.start()].strip() or text[:m.start()].rstrip().endswith((".", "!", "?", '"', "“", ":"))
            if low in own or low in NAMES_OK or (starts and low in OPENERS): continue
            if not re.search(r"\b" + re.escape(low) + r"\b", haystack) and tok not in bad: bad.append(tok)
    return bad


def problems(entry, sources, idiom):
    """Lý do bài viết chưa dùng được; [] là đạt. `sources`: {chữ cái: chữ nguồn} của các trang có thật."""
    out = []
    if not isinstance(entry, dict): return ["answer must be a JSON object"]
    if entry.get("kind") not in KINDS: out.append(f"kind must be one of {KINDS}")
    title = entry.get("title")
    if not isinstance(title, str) or not 2 <= len(title.split()) <= 9 or LABEL_PREFIX.search(title):
        out.append("title: 2 to 9 words, without the labels «Did you know» or «Behind the words»")
    paras = entry.get("paragraphs")
    if not isinstance(paras, list) or not 1 <= len(paras) <= 3 or not all(isinstance(p, str) and p.strip() for p in paras):
        out.append("paragraphs: one to three non-empty strings")
        return out
    words = sum(len(p.split()) for p in paras)
    if words > MAX_WORDS: out.append(f"too long: {words} words, at most {MAX_WORDS}")
    if words < MIN_WORDS: out.append(f"too short: {words} words, at least {MIN_WORDS}")
    if VIETNAMESE.search(" ".join(paras) + " " + str(title)): out.append("English only")
    used = entry.get("used")
    if not isinstance(used, list) or not used or any(u not in sources for u in used):
        out.append(f"used: the letters of the sources you really used, from {sorted(sources)}")
    joined = " ".join(paras)
    if ABOUT_SOURCES.search(joined): out.append("do not talk about the sources or the dictionary in the text (no «the source», «Wiktionary», «according to»): just say what is known; the sources are listed under the page")
    if ABOUT_PICTURE.search(joined): out.append("do not describe a picture (the writer has not seen it): talk about the words and their meaning only; «the words paint a picture of…» is fine")
    hay = _norm(" ".join(sources.values()))
    for g in {m.group(1).lower() for m in GUESS.finditer(joined)}:
        if g not in hay: out.append(f"guess: «{g}» is not in the sources; state only what they state")
    for tok in unsupported(paras, sources, idiom):
        out.append(f"«{tok}» is not in the sources: remove it or use only what the sources say")
    if entry.get("kind") == "history" and not HISTORY_HINT.search(" ".join(paras)):
        out.append("history: say when, where or from whom the phrase came, as the sources say; if they do not, use kind «words»")
    return out


def letters(cache):
    """{A: chữ Wiktionary, B: chữ Phrase Finder} của các trang có thật."""
    return {k: (cache.get(f) or {}).get("text") for k, f in (("A", "wikt"), ("B", "pf")) if (cache.get(f) or {}).get("text")}


def sources_of(cache, used):
    pages = {"A": cache.get("wikt"), "B": cache.get("pf")}
    return [[LABELS[k], pages[k]["url"]] for k in sorted(set(used)) if pages.get(k)]
