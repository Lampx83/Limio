"""Lấy chữ nguồn cho mọi thành ngữ của khoá English Idioms (chạy trên server, không chạy trên Mac).

Mỗi thành ngữ: trang Wiktionary (có thật hay không, kèm chữ) và trang Phrase Finder (nếu có). Chỉ những trang này được coi là «nguồn đã đọc»:
viet.py chỉ được viết từ chữ lưu ở đây và chỉ ghi nguồn là trang có chữ. Lưu mỗi thành ngữ một tệp ở $NGUON_OUT/cache/ (mặc định ~/idiom-nguon),
chạy lại không tải lại tệp đã có.

  python3 thu.py [--toi-da N]
"""
import html as htmllib, json, os, re, sys, threading, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("NGUON_OUT", os.path.expanduser("~/idiom-nguon"))
UA = {"User-Agent": "LimioIdiomBot/1.0 (education; contact via limio.vn)"}
WIKT_MAX = 6000
PF_MAX = 9000
GAP = 1.6                                                           # giây tối thiểu giữa hai lần tải CÙNG một trang nguồn
THREADS = 4


def pf_slugs(idiom):
    """Tên trang Phrase Finder có thể có: chữ thường, bỏ dấu nháy và dấu câu, nối bằng gạch ngang; thử cả bản bỏ mạo từ đầu."""
    words = re.sub(r"[’']", "", idiom.lower())
    words = re.sub(r"[^a-z0-9]+", "-", words).strip("-")
    out = [words]
    for article in ("a-", "an-", "the-"):
        if words.startswith(article): out.append(words[len(article):])
    return out


def wikt_titles(idiom):
    """Tên mục Wiktionary có thể có: tên đầy đủ, rồi bản bỏ mạo từ đầu (Wiktionary ghi «blessing in disguise», không «a blessing…»)."""
    out = [idiom]
    for article in ("a ", "an ", "the "):
        if idiom.lower().startswith(article) and len(idiom) > len(article):
            out.append(idiom[len(article):])
    return out


def wikt_url(idiom):
    return "https://en.wiktionary.org/wiki/" + urllib.parse.quote(idiom.strip().replace(" ", "_"), safe="_,()")


def wikt_api(idiom):
    q = urllib.parse.urlencode({"action": "query", "prop": "extracts", "explaintext": 1, "format": "json", "redirects": 1, "titles": idiom})
    return "https://en.wiktionary.org/w/api.php?" + q


def wikt_extract(reply):
    """Chữ của trang Wiktionary từ câu trả lời API; None nếu trang không có hoặc câu trả lời hỏng."""
    try:
        pages = json.loads(reply)["query"]["pages"]
    except (ValueError, KeyError, TypeError):
        return None
    page = next(iter(pages.values()), {})
    if "missing" in page or not page.get("extract"): return None
    return page["extract"][:WIKT_MAX]


def page_text(page):
    """Chữ đọc được của trang Phrase Finder: bỏ script, style, thanh menu; cắt ở «See also»."""
    t = re.sub(r"<(script|style|nav|header|footer)\b.*?</\1>", " ", page, flags=re.S | re.I)
    t = htmllib.unescape(re.sub(r"</(h\d|p|li|div)>", "\n", t))
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"[ \t\r\f\v]+", " ", t)
    t = re.sub(r"\s*\n\s*", "\n", t).strip()
    t = re.sub(r"Skip to content.*?Search phrases", "", t, flags=re.S)
    cut = re.search(r"\n(See also|Related|Comments|Share this|Search)\b", t)
    return (t[:cut.start()] if cut else t)[:PF_MAX]


class Limiter:
    """Mỗi trang nguồn (host) cách nhau ít nhất `gap` giây dù nhiều luồng cùng tải; hai trang khác nhau không chờ nhau."""
    def __init__(self, gap=GAP, clock=time.monotonic, nap=time.sleep):
        self.gap, self.clock, self.nap, self.last, self.lock = gap, clock, nap, {}, threading.Lock()

    def wait(self, host):
        with self.lock:
            due = self.last.get(host, -1e9) + self.gap
            now = self.clock()
            if due > now:
                self.nap(due - now); now = due
            self.last[host] = now


LIMIT = Limiter()


def _once(url):
    """(mã, chữ, giây chờ do trang yêu cầu)."""
    LIMIT.wait(urllib.parse.urlparse(url).netloc)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
            return r.status, r.read().decode("utf-8", "replace"), 0
    except urllib.error.HTTPError as e:
        wait = e.headers.get("Retry-After", "") if e.headers else ""
        return e.code, "", int(wait) if wait.isdigit() else 0
    except OSError:
        return 0, "", 0


def get(url, once=_once, nap=time.sleep, tries=5):
    """Tải một trang. Trang bận (429, 5xx) hoặc đứt mạng thì chờ rồi thử lại, chờ lâu dần; 404 và các mã khác trả về ngay."""
    status = 0
    for attempt in range(tries):
        status, body, wait = once(url)
        if status == 200: return 200, body
        if status not in (0, 429) and not 500 <= status < 600: return status, ""
        if attempt < tries - 1: nap(max(wait, 30 * (attempt + 1)))
    return status, ""


def fetch(idiom, get=get):
    """{idiom, wikt: {url, text}|None, pf: {url, text}|None, loi: [...]}. Mất mạng thì ghi loi để chạy lại, không coi là «không có»."""
    out = {"idiom": idiom, "wikt": None, "pf": None, "loi": []}
    for title in wikt_titles(idiom):
        status, body = get(wikt_api(title))
        if status == 200:
            text = wikt_extract(body)
            if text:
                out["wikt"] = {"url": wikt_url(title), "text": text}
                break
        else: out["loi"].append(f"wikt {status}")
    for slug in pf_slugs(idiom):
        url = f"https://www.phrases.org.uk/meanings/{slug}.html"
        status, body = get(url)
        if status == 200:
            out["pf"] = {"url": url, "text": page_text(body)}; break
        if status != 404: out["loi"].append(f"pf {status}")
    return out


def idioms():
    s = json.load(open(os.path.join(HERE, "..", "syllabus", "syllabus.json"), encoding="utf-8"))
    return [(lesson["n"], i["i"], i["m"]) for lesson in s["lessons"] for i in lesson["idioms"]]


def cache_path(idiom):
    return os.path.join(OUT, "cache", re.sub(r"[^a-z0-9]+", "-", idiom.lower()).strip("-") + ".json")


def work(item):
    n, idiom = item
    data = fetch(idiom)
    json.dump(data, open(cache_path(idiom), "w"), ensure_ascii=False, indent=1)
    print(n, idiom, "| wikt", bool(data["wikt"]), "| phrasefinder", bool(data["pf"]), data["loi"] or "", flush=True)


def main(argv):
    os.makedirs(os.path.join(OUT, "cache"), exist_ok=True)
    limit = int(argv[argv.index("--toi-da") + 1]) if "--toi-da" in argv else 10 ** 9
    todo = []
    for n, idiom, _ in idioms():
        path = cache_path(idiom)
        if os.path.exists(path) and not json.load(open(path)).get("loi"): continue
        todo.append((n, idiom))
    with ThreadPoolExecutor(THREADS) as pool:
        list(pool.map(work, todo[:limit]))


if __name__ == "__main__":
    main(sys.argv[1:])
