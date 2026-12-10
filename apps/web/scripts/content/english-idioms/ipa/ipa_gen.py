"""IPA giọng Mỹ và liên kết «Đọc thêm» (từ điển) cho mọi thành ngữ English Idioms (thầy 09/12/2026: «nhiều từ chưa có IPA giọng Mỹ, sinh hết cho đủ»).

Chạy trên máy 232 (cần mạng, Qwen vLLM cho từ ngoài từ điển):
    python3 ipa_gen.py <syllabus.json> <thư mục ra>      → <ra>/ipa-all.json, <ra>/lookups-all.json, <ra>/ipa-bao-cao.txt

IPA: từ điển phát âm CMU (giọng Mỹ, người thật chép) đổi sang IPA đúng lối Cambridge US như ipa-book1.json (ɝː/ɚ, oʊ, ɡ…). Từ không có trong từ điển (tên lạ,
từ mới) thì hỏi Qwen ra ARPAbet rồi đổi cùng đường; không chắc thì để trống và ghi vào báo cáo, KHÔNG đoán bừa. Trọng âm: mọi từ nội dung có ˌ,
từ cuối cùng có trọng âm chính thì ˈ; từ chức năng (a, the, of, to…) không dấu và đọc yếu (ə, ðə, əv…).
Liên kết: trang Wiktionary của thành ngữ nếu trang đó có thật (kiểm bằng API, không đoán); không có thì để trống (báo cáo ghi rõ), không chế link.
Book 1 đã có IPA và liên kết duyệt tay: giữ nguyên (đọc ipa-book1.json và book/lookups.json cạnh tệp này nếu có).
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.expanduser("~/idiom-film/code-b/film"))

CMU_URL = "https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict"

V = {"AA": "ɑː", "AE": "æ", "AH": "ʌ", "AO": "ɔː", "AW": "aʊ", "AY": "aɪ", "EH": "e", "ER": "ɝː", "EY": "eɪ", "IH": "ɪ", "IY": "iː", "OW": "oʊ", "OY": "ɔɪ", "UH": "ʊ", "UW": "uː"}
C = {"B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h", "JH": "dʒ", "K": "k", "L": "l", "M": "m", "N": "n", "NG": "ŋ", "P": "p", "R": "r", "S": "s", "SH": "ʃ", "T": "t", "TH": "θ", "V": "v", "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ"}
ONSETS2 = {"pl", "bl", "kl", "ɡl", "fl", "sl", "pr", "br", "tr", "dr", "kr", "ɡr", "fr", "θr", "ʃr", "sp", "st", "sk", "sm", "sn", "sw", "tw", "kw", "dw", "θw", "hj", "pj", "bj", "tj", "dj", "kj", "ɡj", "fj", "vj", "mj", "nj", "lj", "sj", "zj", "θj"}
ONSETS3 = {"spl", "spr", "str", "skr", "skw", "spj", "stj", "skj"}
WEAK = {"a": "ə", "an": "ən", "the": "ðə", "of": "əv", "to": "tə", "and": "ənd", "in": "ɪn", "on": "ɑːn", "at": "ət", "for": "fɚ", "or": "ɚ", "it": "ɪt", "is": "ɪz", "as": "əz", "by": "baɪ",
        "with": "wɪð", "from": "frəm", "than": "ðən", "that": "ðət", "be": "bi", "are": "ɚ", "was": "wəz", "my": "maɪ", "your": "jɚ", "his": "hɪz", "her": "hɚ", "its": "ɪts", "us": "əs", "me": "mi",
        "up": "ʌp", "out": "aʊt", "off": "ɔːf", "you": "ju", "we": "wi", "he": "hi", "she": "ʃi", "they": "ðeɪ", "them": "ðəm", "do": "du", "your": "jɚ", "if": "ɪf", "so": "soʊ", "no": "noʊ"}
DIGITS = {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "0": "zero"}


def load_cmu():
    path = os.path.join(HERE, "cmudict.dict")
    if not os.path.exists(path):
        urllib.request.urlretrieve(CMU_URL, path)
    d = {}
    for line in open(path, encoding="latin-1"):
        w, *ph = line.split()
        w = re.sub(r"\(\d+\)$", "", w)
        d.setdefault(w, ph)            # lấy cách đọc đầu tiên (phổ biến nhất)
    return d


def syllables(phones):
    """[(onset[], nucleus, stress, coda[])] — chia âm tiết theo «onset tối đa»."""
    vs = [i for i, p in enumerate(phones) if p[-1].isdigit()]
    if not vs:
        return None
    syl = []
    for n, vi in enumerate(vs):
        prev_end = vs[n - 1] + 1 if n else 0
        cons = phones[prev_end:vi]
        if n == 0:
            onset, coda_prev = cons, []
        else:
            onset = []
            for take in (3, 2, 1, 0):
                if take > len(cons):
                    continue
                cand = cons[len(cons) - take:] if take else []
                ipa = "".join(C[x] for x in cand)
                if take == 0 or take == 1 or (take == 2 and ipa in ONSETS2) or (take == 3 and ipa in ONSETS3):
                    onset = cand
                    break
            coda_prev = cons[: len(cons) - len(onset)]
            syl[-1][3].extend(coda_prev)
        syl.append([onset, phones[vi], int(phones[vi][-1]), []])
    syl[-1][3].extend(phones[vs[-1] + 1:])
    return syl


def nucleus_ipa(arp, stress):
    base = arp[:-1]
    if base == "AH":
        return "ʌ" if stress else "ə"
    if base == "ER":
        return "ɝː" if stress else "ɚ"
    if base == "IY":
        return "iː" if stress else "i"
    if base == "UW":
        return "uː" if stress else "u"
    return V[base]


def word_ipa(phones, mark):
    """mark: '' | 'ˌ' | 'ˈ' đặt trước âm tiết mang trọng âm chính của từ."""
    syl = syllables(phones)
    if syl is None:
        return None
    prim = next((i for i, s in enumerate(syl) if s[2] == 1), None)
    if prim is None:
        prim = next((i for i, s in enumerate(syl) if s[2] == 2), None)
    out = ""
    for i, (onset, nuc, st, coda) in enumerate(syl):
        if i == prim and mark:
            out += mark
        elif st == 2 and i != prim and len(syl) > 1:
            out += "ˌ"
        out += "".join(C[x] for x in onset) + nucleus_ipa(nuc, st) + "".join(C[x] for x in coda)
    return out


def possessive(word, cmu):
    """one's, someone's, friend's… = từ gốc + z/s/ɪz."""
    base = word[:-2]
    ph = cmu.get(base)
    if not ph:
        return None
    last = ph[-1]
    if last in ("S", "Z", "SH", "ZH", "CH", "JH"):
        return ph + ["IH0", "Z"]
    if last in ("P", "T", "K", "F", "TH"):
        return ph + ["S"]
    return ph + ["Z"]


def qwen_arpabet(word):
    from book_gen import chat      # noqa: PLC0415
    p = (f"Give the American English pronunciation of the word «{word}» in CMU dictionary ARPAbet with stress digits on vowels (like: HH AH0 L OW1). "
         "Answer with the phonemes only, nothing else. If you are not sure the word is a real English word, answer UNSURE.")
    a = chat(p, temperature=0.0, max_tokens=60).strip().upper()
    if "UNSURE" in a:
        return None
    ph = a.replace(",", " ").split()
    ok = all((re.fullmatch(r"[A-Z]+[012]?", x) and (x.rstrip("012") in V or x.rstrip("012") in C) and (x[-1].isdigit() == (x.rstrip("012") in V))) for x in ph)
    return ph if ph and ok else None


def phrase_ipa(name, cmu, report):
    toks = re.findall(r"[A-Za-z0-9’']+", name.replace("-", " "))
    words = []
    for t in toks:
        t = t.replace("’", "'").lower()
        if t.isdigit():
            for dch in t:
                words.append(DIGITS[dch])
            continue
        words.append(t)
    items = []     # (word, ipa|None, weak?)
    for w in words:
        if w in WEAK:
            items.append((w, WEAK[w], True))
            continue
        ph = cmu.get(w) or (w.endswith("'s") and possessive(w, cmu)) or None
        if not ph and "'" in w:
            ph = cmu.get(w.replace("'", ""))
        if not ph:
            try:
                ph = qwen_arpabet(w)
            except Exception as e:      # noqa: BLE001
                report.append(f"{name}: Qwen lỗi ở «{w}»: {e}")
                ph = None
            if ph:
                report.append(f"{name}: «{w}» ngoài từ điển CMU, lấy từ Qwen — nên soát tay")
        items.append((w, ph, False))
    if any(ph is None for _, ph, _ in items):
        bad = [w for w, ph, _ in items if ph is None]
        report.append(f"{name}: THIẾU IPA (không biết cách đọc «{', '.join(bad)}»)")
        return None
    # trọng âm chính: từ nội dung cuối cùng có âm tiết mang dấu 1
    stressed = [i for i, (w, ph, weak) in enumerate(items) if not weak and any(p[-1] == "1" for p in ph if p[-1].isdigit())]
    if not stressed:
        stressed = [i for i, (w, ph, weak) in enumerate(items) if not weak and any(p[-1].isdigit() for p in ph)]
    last = stressed[-1] if stressed else None
    parts = []
    for i, (w, ph, weak) in enumerate(items):
        if weak:
            parts.append(ph)
            continue
        parts.append(word_ipa(ph, "ˈ" if i == last else "ˌ"))
    return "/" + " ".join(parts) + "/"


def wiktionary_exists(names):
    """{tên: tiêu đề Wiktionary} cho những cụm có trang thật (API MediaWiki, 40 tên một lượt)."""
    found = {}
    for i in range(0, len(names), 40):
        chunk = names[i:i + 40]
        titles = "|".join(n.replace("’", "'") for n in chunk)
        url = "https://en.wiktionary.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "titles": titles, "format": "json", "redirects": 1})
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "limio-idioms-tools/1.0 (edtech course builder)"})
                data = json.loads(urllib.request.urlopen(req, timeout=60).read())
                break
            except Exception:      # noqa: BLE001
                time.sleep(5 * (attempt + 1))
                data = None
        if not data:
            continue
        q = data["query"]
        norm = {n["from"]: n["to"] for n in q.get("normalized", [])}
        redir = {r["from"]: r["to"] for r in q.get("redirects", [])}
        ok = {p["title"] for p in q["pages"].values() if "missing" not in p and "invalid" not in p}
        for n in chunk:
            t = n.replace("’", "'")
            t = norm.get(t, t)
            t = redir.get(t, t)
            if t in ok:
                found[n] = t
        time.sleep(0.5)
    return found


def main():
    syl_path, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    names = [i["i"] for l in json.load(open(syl_path, encoding="utf-8"))["lessons"] for i in l["idioms"]]
    cmu = load_cmu()
    report, ipa = [], {}
    old = {}
    p1 = os.path.join(HERE, "..", "ipa-book1.json")
    if os.path.exists(p1):
        old = {k: v for k, v in json.load(open(p1, encoding="utf-8")).items() if not k.startswith("_")}
    for n in names:
        if n in old:
            ipa[n] = old[n]
            continue
        v = phrase_ipa(n, cmu, report)
        if v:
            ipa[n] = v
    lk_old = {}
    p2 = os.path.join(HERE, "..", "book", "lookups.json")
    if os.path.exists(p2):
        lk_old = json.load(open(p2, encoding="utf-8"))
    todo = [n for n in names if n not in lk_old]
    exist = wiktionary_exists(todo)
    lookups = dict(lk_old)
    for n in todo:
        if n in exist:
            t = exist[n]
            lookups[n] = {"label": f"Wiktionary: {n}", "url": "https://en.wiktionary.org/wiki/" + urllib.parse.quote(t.replace(" ", "_"), safe="_,'()")}
        else:
            report.append(f"{n}: KHÔNG có trang Wiktionary — chưa có liên kết đọc thêm")
    json.dump(ipa, open(os.path.join(out, "ipa-all.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(lookups, open(os.path.join(out, "lookups-all.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open(os.path.join(out, "ipa-bao-cao.txt"), "w", encoding="utf-8").write("\n".join(report) + "\n")
    print(f"IPA {len(ipa)}/{len(names)} · liên kết {len(lookups)}/{len(names)} · {len(report)} dòng báo cáo → {out}")


if __name__ == "__main__":
    main()
