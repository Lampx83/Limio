"""Trên 232: dựng sách lật cho Book 2…36 (thầy 16/12/2026: «dựng sách đi… cho tất cả các cuốn, kể cả sách chưa xong»).

    python3 vol_book.py <thư mục chứa book<N>.json> <thư mục tranh bìa book-<N>-v*.webp> N [N…]

Book 1 do auto_book.py dựng mỗi đêm (có phim, bài hát); các Book sau chưa có phim nên chỉ cần chữ (book<N>.json xuất từ CSDL như
export-book1.sql), tranh thành ngữ (lấy từ limio.vn theo đúng tên thành ngữ) và tranh bìa trên kệ. Phim chưa có thì trang sách không in khung phim.
Ra ~/idiom-templates/assets/sach/vol<N>/lat (không đụng các thư mục b1-<N> của Book 1). Đã có lat/index.html thì bỏ qua; muốn dựng lại thì
chạy với FORCE=1 (bản cũ dời sang vol<N>.cu-<giờ>, không xoá).
"""
import html
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request

HOME = os.path.expanduser("~")
TEST = os.path.join(HOME, "limio-test")
TEMPLATES = os.path.join(HOME, "idiom-templates")
SITE = "https://limio.vn"
CACHE = os.path.join(HOME, "idiom-book", "vol", "pics")
BOOK = os.path.join(TEST, "code", "apps", "web", "scripts", "content", "english-idioms", "book")


def lesson_number(lesson):
    return int(re.match(r"Lesson (\d+) ·", lesson["title"]).group(1))


def pictures(lesson):
    """[(thứ tự, tên thành ngữ, đường dẫn tranh hoặc None)]: tranh là ảnh có chú thích trùng tên thành ngữ (ảnh nguồn gốc có chú thích khác)."""
    page = " ".join((item.get("payload") or {}).get("html") or "" for item in lesson.get("items") or [])
    by_alt = {}
    for tag in re.findall(r"<img[^>]*>", page):
        alt, src = re.search(r'alt="([^"]*)"', tag), re.search(r'src="([^"]*)"', tag)
        if alt and src:
            by_alt.setdefault(re.sub(r"^Illustration:\s*", "", html.unescape(alt.group(1)).strip()), src.group(1))
    out = []
    for n, name in re.findall(r"<h3[^>]*>\s*(\d+)\.\s*(.*?)</h3>", page, re.S):
        name = html.unescape(re.sub(r"<[^>]+>", "", name)).strip()
        out.append((int(n), name, by_alt.get(name)))
    return out


def origin_pictures(lesson):
    """[(tên tranh trong sách, đường dẫn)] của tranh trong hộp «Did you know?» / «Behind the words» (figure[data-nguon-tranh]).
    Tên là «nguon-<tên tệp>» để layout.originArt tìm đúng tệp assets/art-nguon-<tên tệp>.webp."""
    page = " ".join((item.get("payload") or {}).get("html") or "" for item in lesson.get("items") or [])
    out = []
    for figure in re.findall(r"<figure[^>]*data-nguon-tranh[^>]*>.*?</figure>", page, re.S):
        src = re.search(r'<img[^>]*src="([^"]+)"', figure)
        if src:
            out.append(("nguon-" + src.group(1).rsplit("/", 1)[-1].rsplit(".", 1)[0], src.group(1)))
    return out


def with_intro(book, spare):
    """Book 36 không có bài «Start here»: mượn bài của Book khác (lời dẫn học chung)."""
    if book["lessons"][0]["title"].startswith("Start here"):
        return book
    return {**book, "lessons": [spare, *book["lessons"]]}


FAMILY = "muc-lam-quen-voi-nha-rosie"


def with_family(intro, donor):
    """Bài «Start here» của Book 2 trở đi không có mục «Meet Rosie's family» mà trang sách cần: chép nguyên mục đó từ Book 1."""
    if any("data-nha-rosie" in ((i.get("payload") or {}).get("html") or "") for i in intro.get("items") or []):
        return intro
    page = next(h for h in ((i.get("payload") or {}).get("html") or "" for i in donor["items"]) if FAMILY in h)
    section = re.search(rf'<h2[^>]*id="{FAMILY}".*?(?=<h2[^>]*id=")', page, re.S).group(0)
    items = []
    for item in intro["items"]:
        body = (item.get("payload") or {}).get("html") or ""
        heads = list(re.finditer(r'<h2[^>]*id="', body))
        if len(heads) >= 2:   # trang chính: mục gia đình đứng ngay trước mục thứ hai, và khối ngoài cùng mang dấu data-nha-rosie
            body = body[:heads[1].start()] + section + body[heads[1].start():]
            body = re.sub(r"^\s*<(\w+)", r'<\1 data-nha-rosie="1"', body, count=1)
            item = {**item, "payload": {**item["payload"], "html": body}}
        items.append(item)
    return {**intro, "items": items}


def only_lessons(book):
    """Chỉ giữ bài «Start here» và bài «Lesson N»: bản xuất Book 36 kèm cả bài ôn, sách không in."""
    return {**book, "lessons": [l for l in book["lessons"] if l["title"].startswith(("Start here", "Lesson "))]}


def without_stray_questions(book):
    """Câu đúng sai hỏi về thành ngữ không có trong bài (dữ liệu khoá ghi nhầm, vd. e072-t1) thì sách không in; trả thêm mã câu bị bỏ."""
    dropped, quizzes = [], []
    lessons = [l for l in book["lessons"] if l["title"].startswith("Lesson")]
    for lesson, quiz in zip(lessons, book["quizzes"]):
        names = [name for _, name, _ in pictures(lesson)]
        keep = []
        for q in quiz["questions"]:
            if re.search(r"-t\d+$", q["key"]) and not any(n in q["prompt"] for n in names):
                dropped.append(q["key"])
            else:
                keep.append(q)
        quizzes.append({**quiz, "questions": keep})
    return {**book, "quizzes": quizzes}, dropped


def fetch(src, dest, cache=None):
    """Lấy một tranh: có sẵn trong thư mục đệm (232 không gọi được limio.vn, nên tranh tải ở 224 rồi chép sang) thì chép, không thì tải."""
    cached = os.path.join(cache or CACHE, src.rsplit("/", 1)[-1])
    if os.path.exists(cached):
        shutil.copy(cached, dest)
        return
    req = urllib.request.Request(SITE + urllib.parse.quote(src, safe="/%"), headers={"User-Agent": "limio-book-builder"})
    with urllib.request.urlopen(req, timeout=120) as res, open(dest, "wb") as f:
        shutil.copyfileobj(res, f)


POOL_URLS = os.path.join(HOME, "idiom-book", "vol", "pool-urls.txt")   # «tiêu đề bài|đường dẫn tranh» xuất từ 224 (art_pool.parse_rows)


def shared_art_command(number, lessons, urls, cache, assets, book_dir, uid=None):
    """Lệnh docker bốc bộ tranh dùng chung riêng của Book (art_pool.py --book): tranh của các bài khác, nền giấy kéo về trắng, ghi vào thư mục ảnh của Book."""
    uid = uid or f"{os.getuid()}:{os.getgid()}"
    return ["docker", "run", "--rm", "--user", uid, "-e", "HOME=/tmp", "-v", f"{urls}:/urls.txt:ro", "-v", f"{cache}:/pics:ro", "-v", f"{assets}:/out",
            "-v", f"{book_dir}:/code:ro", "-w", "/code", "--entrypoint", "python3", "vidgen-render:1", "art_pool.py", "--book", str(number), "/urls.txt",
            ",".join(str(n) for n in lessons), "/pics", "/out"]


def song_files(number, lessons, song_root, assets, phim):
    """[(nguồn, đích)] cần chép để Lesson có trang «Sing along»: video nén 720p + ảnh chờ + gói Song studio (hình nền không chữ, lời có mốc chữ).
    `lessons` là các Lesson (1–5) đã có video bài hát; studio chưa có thì chỉ thiếu nút điền từ/karaoke."""
    out = []
    for j in lessons:
        sach, sid = os.path.join(song_root, "out", "lessons", "sach", f"book{number}-l{j}"), f"song{number}-l{j}"
        out += [(sach + ".mp4", os.path.join(phim, sid + ".mp4")), (sach + ".jpg", os.path.join(assets, f"phim-{sid}.jpg"))]
        for ext in ("mp4", "json"):
            studio = os.path.join(song_root, "out", "studio", f"{sid}-studio.{ext}")
            if os.path.exists(studio):
                out.append((studio, os.path.join(phim, f"{sid}-studio.{ext}")))
    return out


def lesson_songs(number, work, assets, phim, song_root=os.path.join(HOME, "song")):
    """Chép bài hát Lesson của Book `number` vào thư mục dựng và ghi lời (songs.json); trả đường dẫn songs.json hoặc None nếu chưa Lesson nào có video."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "song"))
    import book_songs
    songs = book_songs.collect(number, song_root)
    if not songs:
        return None
    for src, dest in song_files(number, sorted(songs), song_root, assets, phim):
        shutil.copy(src, dest)
    path = os.path.join(work, "songs.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"volume": number, "lessons": songs}, f, ensure_ascii=False)
    return path


def run(*cmd, timeout=3600):
    print("chạy:", " ".join(str(c) for c in cmd)[-150:], flush=True)
    subprocess.run(cmd, check=True, timeout=timeout)


def build(number, sources, covers):
    target = os.path.join(TEMPLATES, "assets", "sach", f"vol{number}")
    if os.path.exists(os.path.join(target, "lat", "index.html")) and not os.environ.get("FORCE"):
        print(f"Book {number}: đã có", flush=True)
        return
    with open(os.path.join(sources, f"book{number}.json"), encoding="utf-8") as f:
        book = only_lessons(json.load(f))
    if not book["lessons"][0]["title"].startswith("Start here"):
        with open(os.path.join(sources, f"book{number - 1}.json"), encoding="utf-8") as f:
            book = with_intro(book, json.load(f)["lessons"][0])

    with open(os.path.join(sources, "book1.json"), encoding="utf-8") as f:
        book = {**book, "lessons": [with_family(book["lessons"][0], json.load(f)["lessons"][0]), *book["lessons"][1:]]}
    book, dropped = without_stray_questions(book)
    if dropped:
        print(f"Book {number}: bỏ câu hỏi lạc bài {', '.join(dropped)}", flush=True)
    work = os.path.join(TEST, "in", f"vol{number}")
    out = os.path.join(TEST, f"b-vol-{number}")
    for old in (work, out, target):
        if os.path.exists(old):
            os.rename(old, f"{old}.cu-{int(time.time())}")
    assets = os.path.join(work, "assets")
    os.makedirs(assets), os.makedirs(os.path.join(work, "phim"))
    run("cp", "-R", os.path.join(TEST, "in", "assets30") + "/.", assets)
    # tranh của Book 1 nằm sẵn trong assets30 không dùng ở Book này (tên theo số bài), giữ lại không sao
    missing = []
    for lesson in book["lessons"][1:]:
        code = lesson_number(lesson)
        for n, name, src in pictures(lesson):
            if src is None:
                missing.append(f"{code}-{n} {name}")
                continue
            fetch(src, os.path.join(assets, f"{code}-{n}.webp"))
    if missing:
        raise RuntimeError(f"Book {number} thiếu tranh: {', '.join(missing)}")
    if os.path.exists(POOL_URLS):
        run(*shared_art_command(number, [lesson_number(l) for l in book["lessons"][1:]], POOL_URLS, CACHE, assets, BOOK))
    else:
        print(f"Book {number}: chưa có {POOL_URLS}, tranh dùng chung giữ bộ chung cũ", flush=True)
    boxes = 0
    for lesson in book["lessons"][1:]:
        for stem, src in origin_pictures(lesson):
            try:
                fetch(src, os.path.join(assets, f"art-{stem}.webp"))
                boxes += 1
            except OSError as e:   # hộp thiếu tranh thì trang dùng tranh trang trí như cũ, không làm hỏng cả Book
                print(f"Book {number}: chưa có tranh hộp {stem}: {e}", flush=True)
    print(f"Book {number}: {boxes} tranh hộp nguồn gốc", flush=True)
    cover = sorted(p for p in os.listdir(covers) if re.fullmatch(rf"book-{number}-v\d+\.webp", p))
    if cover:
        shutil.copy(os.path.join(covers, cover[-1]), os.path.join(assets, "art-cover.webp"))
    content = os.path.join(work, f"book{number}.json")
    with open(content, "w", encoding="utf-8") as f:
        json.dump(book, f, ensure_ascii=False)

    songs = lesson_songs(number, work, assets, os.path.join(work, "phim"))
    print(f"Book {number}: {'bài hát Lesson có video' if songs else 'chưa Lesson nào có video bài hát'}", flush=True)
    subprocess.run(["docker", "start", "limio-test-node"], capture_output=True)
    rel = os.path.relpath(work, TEST)
    env = f"LESSON_SONGS_JSON=/work/{rel}/songs.json " if songs else ""
    run("docker", "exec", "-w", "/work/code/apps/web", "limio-test-node", "sh", "-c",
        f"{env}npx tsx scripts/content/english-idioms/book/build-book.ts --assets /work/{rel}/assets --out /work/b-vol-{number} "
        f"--content /work/{rel}/book{number}.json 2>&1 | tail -4")
    if not os.path.exists(os.path.join(out, "book.html")):
        raise RuntimeError("build-book.ts không ra book.html")
    run("mkdir", "-p", target)
    run("cp", "-R", out + "/.", target)
    for name in ("check.py", "assemble.py", "try_volume.py", "shrink_pdf.py"):
        run("cp", os.path.join(BOOK, name), target)
    run("cp", "-R", os.path.join(BOOK, "reader"), target)
    docker = ["docker", "run", "--rm", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "PLAYWRIGHT_BROWSERS_PATH=/ms-playwright",
              "--shm-size=1g", "-v", f"{TEMPLATES}:/w", "-w", "/w/assets/sach", "--entrypoint", "python3", "vidgen-render:1"]
    run(*docker, f"vol{number}/render.py", f"vol{number}")
    run("python3", os.path.join(target, "assemble.py"), target, os.path.join(work, "phim"), os.path.join(target, "lat"))
    print(f"Book {number}: xong → {target}/lat", flush=True)


def main(argv):
    sources, covers, numbers = argv[0], argv[1], [int(x) for x in argv[2:]]
    failed = []
    for n in numbers:
        try:
            build(n, sources, covers)
        except Exception as e:  # một Book lỗi thì ghi lại và làm tiếp Book khác
            failed.append(n)
            print(f"Book {n}: LỖI {type(e).__name__}: {e}"[:600], flush=True)
    print("xong đợt; lỗi:", failed, flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
