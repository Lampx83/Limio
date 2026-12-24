"""Viết trang «Did you know?» / «Behind the words» cho mọi thành ngữ, CHỈ từ chữ nguồn thu.py đã lưu (chạy trên server, Qwen tự host).

  python3 viet.py [--toi-da N] [--lai]     # kết quả ở $NGUON_OUT/nguon-goc.json; chạy lại bỏ qua thành ngữ đã có (--lai: viết lại cả những cái đã bị từ chối)

Ba lớp chắc chắn trước khi trang được nhận: (1) kiem.problems: mọi số, năm, tên riêng phải có trong nguồn; (2) mỗi câu phải kèm đoạn nguồn chép nguyên văn, máy kiểm đoạn đó có thật trong nguồn; (3) không có nguồn thật thì không có trang (ghi «chưa xác minh», không bịa)."""
import json, os, re, sys, threading
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "film")]
import kiem
import thu

STYLE = """Style examples (simple English for learners at level A2-B1, short sentences, friendly and exact):
KIND history, title "An old idea with newer words": «This saying is very old, but its words have changed. In the 1500s, English speakers said something like "use maketh mastery." Here use means doing something again and again, and mastery means great skill.» then «Over time, practice and perfect took the place of the older words. An early clear example is in the diary of the American lawyer John Adams. Around January 1761, he wrote that he had handled a case badly, "but Practice makes perfect."»
KIND words, title "A hand you can lend": «To lend something means to give it to someone for a short time. In lend a hand, you do not really give your hand away. You use it to help someone for a while, and then it is yours again.» then «Dictionary.com dates the phrase to the late 1500s, so English speakers have used it for more than 400 years.»"""


def prompt(cache, meaning):
    srcs = kiem.letters(cache)
    texts = "\n\n".join(f"[{k}] {kiem.LABELS[k]}:\n{t}" for k, t in srcs.items())
    return (f"Write a short extra page for English learners about the idiom «{cache['idiom']}» (meaning: {meaning}).\n\n"
            f"You may use ONLY the source texts below. Every year, number, name of a person, book or place, and every claim about where or when the phrase "
            f"came from must be stated in a source text. If the sources say nobody is sure of the origin, say that. Never add facts from memory. "
            f"An example sentence in a dictionary shows how people use the phrase; it is not its history. If no source explains where the phrase comes from, "
            f"do not invent a story or a picture for it: use kind \"words\" and explain what the words mean here.\n\n"
            f"Choose the kind:\n- \"history\": ONLY if a source tells where, when or from whom the phrase came (earliest use, the literal original use, a writer, a story).\n"
            f"- \"words\": otherwise. Explain the picture the words make in the reader's mind (what each word means, how those words match the meaning), using only what the sources say about the words "
            f"and the meaning. Never describe any drawing or photo: you have not seen one.\n\n{STYLE}\n\n"
            f"Rules: 2 paragraphs (3 at most), 45 to 100 words in total; the title is a short noun phrase (2 to 8 words) that does NOT start with «Did you know» or «Behind the words»; "
            f"do not copy sentences from the sources, say it in your own simple words; never mention «the source», «Wiktionary» or «according to» in the text; no guesses (no «might have», «perhaps», «probably») unless a source says so; the title must read naturally, like a headline for a learner; the idiom itself is not put in capital letters; no emoji, no Vietnamese.\n\n"
            f"SOURCE TEXTS:\n{texts}\n\n"
            'Answer with JSON only: {"kind": "history" or "words", "title": "...", "paragraphs": ["...", "..."], "used": ["letters of the sources you used, e.g. A or A,B"]}')


def judge_prompt(entry, sources):
    texts = "\n\n".join(f"[{k}]\n{t}" for k, t in sources.items())
    page = "\n".join(entry["paragraphs"])
    return ("Below are source texts and a short page for learners that was written from them. For EVERY sentence of the page, in order, give the words of the "
            "source texts that support it, copied EXACTLY (letter for letter, at most 40 words, one continuous piece). If a sentence only explains in plain English "
            "what a word means or how the picture matches the meaning, and says nothing about the history, age, spread or use of the phrase, give an empty quote. "
            "If you cannot find supporting words for a sentence about history, age, spread, people or use, give an empty quote too: do not guess.\n\n"
            f"SOURCE TEXTS:\n{texts}\n\nPAGE:\n{page}\n\n"
            'Answer with JSON only: {"sentences": [{"text": "the sentence", "quote": "exact words from a source, or empty"}]}')


def _words(text):
    return {w for w in re.findall(r"[a-z]{4,}", _squash(text))}


def _squash(text):
    """Chữ thường, bỏ dấu câu và ngoặc kép để so khớp trích dẫn: Qwen hay chép khác dấu nhưng đúng chữ."""
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", text.lower().replace("\u2019", "").replace("'", ""))).strip()


def _sentences(paragraphs):
    return [s.strip() for p in paragraphs for s in re.split(r"(?<=[.!?])\s+", p) if s.strip()]


# a sentence with one of these says something about the history or spread of the phrase, so it needs words from a source
CLAIM = re.compile(r"\b(\d{3,4}s?|centur|ago|old|oldest|early|earliest|first|originally|origin|began|started|came|comes|dates?|dated|recorded|known|common|popular|widely|"
                   r"spread|used by|wrote|written|said|called|named|invented|translation|book|diary|letter|story|stories|sailors|soldiers|became|become|meant|once|over time|later|earlier|formerly|previously|in the past|long ago|older|until|mid-\d+|after that|before that)\b", re.I)


def judge_problems(reply, entry, sources):
    """Sentences of the page that are not backed by words copied from a source. Every quote must really occur in a source and share words with its sentence."""
    if not isinstance(reply, dict) or not isinstance(reply.get("sentences"), list) or not reply["sentences"]:
        return ["the check could not be read"]
    items = [i for i in reply["sentences"] if isinstance(i, dict) and isinstance(i.get("text"), str)]
    haystack = _squash(" ".join(sources.values()))
    out = []
    for sentence in _sentences(entry["paragraphs"]):
        key = _squash(sentence)
        item = next((i for i in items if _squash(i["text"]) in key or key in _squash(i["text"])), None)
        quote = _squash(item.get("quote") or "") if item else None
        if item is None:
            out.append(f"not checked: {sentence}")
        elif quote and (quote not in haystack or not (_words(quote) & _words(sentence))):
            out.append(f"not supported by the sources: {sentence}")
        elif not quote and CLAIM.search(sentence):
            out.append(f"not supported by the sources (no words to back it): {sentence}")
    return out


def _ask(prompt_text, check, **kw):
    import book_gen
    return book_gen.ask(prompt_text, check, tries=8, max_tokens=900, **kw)


def _judge(prompt_text):
    import book_gen
    try: return book_gen.parse_json(book_gen.chat(prompt_text, temperature=0, max_tokens=1500))
    except (ValueError, RuntimeError): return None


def make(cache, meaning, ask=None, judge=None, why=None):
    """{kind, title, paragraphs, sources} hoặc None (không có nguồn, hoặc Qwen không viết được bài vượt qua kiểm công)."""
    srcs = kiem.letters(cache)
    if not srcs: return None
    def parse_used(entry):
        if isinstance(entry, dict) and isinstance(entry.get("used"), str):
            entry["used"] = [u.strip() for u in entry["used"].replace(",", " ").split()]
        return entry
    def check(o):
        problems = kiem.problems(parse_used(o), srcs, cache["idiom"])
        if problems: return problems
        return judge_problems((judge or _judge)(judge_prompt(o, srcs)), o, srcs)
    entry, bad = (ask or _ask)(prompt(cache, meaning), check)
    if bad or not entry:
        if why is not None: why.extend(bad)
        return None
    return {"kind": entry["kind"], "title": entry["title"].strip(), "paragraphs": [p.strip() for p in entry["paragraphs"]], "sources": kiem.sources_of(cache, entry["used"])}


def stale(page, cache):
    """Trang đã viết nhưng không còn đạt luật hôm nay (luật kiểm công mới thêm sau, hoặc nguồn đã mất): cần viết lại. Trang sửa tay thì không."""
    if page.get("tay"): return False
    srcs = kiem.letters(cache)
    used = [k for k, name in kiem.LABELS.items() if any(label == name for label, _ in page["sources"])]
    return bool(kiem.problems({**page, "used": used or ["?"]}, srcs, cache["idiom"]))


def needs_judge(page):
    """Trang máy viết thì phải qua lượt soát; trang đã tra nguồn và sửa tay (khoá `tay`: ngày sửa) thì để nguyên."""
    return bool(page) and not page.get("tay")


def rejudge(done, why=print, workers=8):
    """Trang đã viết nhưng không qua lượt soát câu-kèm-nguồn hiện hành (luật chặt hơn sau khi viết): bỏ khỏi `done` để viết lại. Trả số trang bỏ."""
    jobs = []
    for lesson, idiom, meaning in thu.idioms():
        page, path = done.get(idiom), thu.cache_path(idiom)
        if needs_judge(page) and os.path.exists(path): jobs.append((idiom, page, kiem.letters(json.load(open(path)))))

    def check(job):
        idiom, page, srcs = job
        return idiom, judge_problems(_judge(judge_prompt(page, srcs)), page, srcs)

    dropped = 0
    with ThreadPoolExecutor(workers) as pool:
        for idiom, bad in pool.map(check, jobs):
            if bad:
                why(f"soát lại, bỏ: {idiom} | {bad[0][:120]}"); done.pop(idiom, None); dropped += 1
    return dropped


def main(argv):
    out_path = os.path.join(thu.OUT, "nguon-goc.json")
    done = json.load(open(out_path)) if os.path.exists(out_path) else {}
    limit = int(argv[argv.index("--toi-da") + 1]) if "--toi-da" in argv else 10 ** 9
    workers = int(argv[argv.index("--luong") + 1]) if "--luong" in argv else 4
    redo = "--lai" in argv
    if "--soat-cau" in argv:                 # soát lại từng câu của các trang đã viết theo luật hiện hành (1 lần hỏi Qwen mỗi trang)
        print("bỏ", rejudge(done), "trang", flush=True)
        json.dump(done, open(out_path, "w"), ensure_ascii=False, indent=1)
    if "--soat-lai" in argv:                 # bỏ các trang không còn đạt luật hiện hành để viết lại trong lượt này
        for lesson, idiom, meaning in thu.idioms():
            page, path = done.get(idiom), thu.cache_path(idiom)
            if page and os.path.exists(path) and stale(page, json.load(open(path))):
                print("viết lại:", idiom, flush=True); del done[idiom]
    todo = []
    for lesson, idiom, meaning in thu.idioms():
        if idiom in done and (done[idiom] is not None or not redo): continue
        path = thu.cache_path(idiom)
        if not os.path.exists(path): continue
        cache = json.load(open(path))
        if cache.get("loi"): continue
        todo.append((lesson, idiom, meaning, cache))
    lock = threading.Lock()

    def work(item):
        lesson, idiom, meaning, cache = item
        why = []
        try: page = make(cache, meaning, why=why)
        except Exception as e:
            print("lỗi", idiom, type(e).__name__, str(e)[:120], flush=True); return
        with lock:
            done[idiom] = page
            json.dump(done, open(out_path + ".tmp", "w"), ensure_ascii=False, indent=1)
            os.replace(out_path + ".tmp", out_path)
        print(lesson, idiom, "→", (page or {}).get("kind") or "KHÔNG CÓ trang (chưa xác minh)", "; ".join(why)[:300] if not page else "", flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(work, todo[:limit]))


if __name__ == "__main__":
    main(sys.argv[1:])
