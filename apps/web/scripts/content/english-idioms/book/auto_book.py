"""Trên 232: dựng lại sách lật Book 1 mỗi khi có gì mới: bài ráp phim, bài hát, chân dung cử động, tranh (dịch vụ người dùng idiom-book).
Thầy 11/12/2026: «sách lật thì mỗi ngày 1 lần và làm ban đêm» — chỉ dựng từ 1 đến 5 giờ sáng (giờ Việt Nam), mỗi đêm một bản.

  python3 auto_book.py            # vòng lặp: mỗi 10 phút xem có gì mới không, có thì đến đêm dựng bản sách mới (lỗi thì thử lại trong đêm)
  python3 auto_book.py once       # một lượt rồi thoát
  python3 auto_book.py install    # cài và bật dịch vụ
  python3 auto_book.py rebuild    # dựng bản mới ngay dù phim không đổi (khi sửa khuôn sách), rồi gửi sang 224
  python3 auto_book.py pdf [N]    # khi có người yêu cầu: in PDF của bản b1-N (mặc định bản mới nhất), giải mã thử QR, ra book-print.pdf

Bản in cho nhà in (book-print.pdf, ~250 MB) vẫn chỉ sinh khi được yêu cầu (thầy dặn 08/12/2026). Riêng bản tải về cho người đọc thì thầy yêu cầu
nút tải PDF trên sách lật (12/2026): mỗi bản dựng kèm lat/book.pdf đã nén (shrink_pdf.py), mã QR thay cho nút bấm. In hỏng thì sách vẫn đăng, chỉ
không có nút PDF.

Nguồn: ~/idiom-film/build.json (idiom-build ghi bài nào đã ráp) và ~/idiom-templates/out-auto/l<mã>/ (video đã ráp). Với mỗi bài đã ráp, đặt
bai<mã><a–f>.mp4 và intro<mã>.mp4 vào thư mục phim, ảnh chờ phim-*.jpg vào thư mục ảnh rồi chạy đúng chuỗi dựng đã dùng cho bản 17:
build-book.ts (trong container limio-test-node) → render.py → assemble.py → try_volume.py. Kết quả: ~/idiom-templates/assets/sach/b1-<N>/lat,
và ~/idiom-book/latest.json (số bản, bài nào có phim, dấu bản ráp từng bài). Bài đã có mà được ráp lại (phim làm lại) cũng dựng bản mới.
Dựng xong thì ship_book.py tự gửi bản đó sang 224 qua Vidgen; 224 tự tải và đăng (video/fetch_book.py). Tệp zip gửi đi nằm ở ~/idiom-book/gui/.

Không xoá gì, nhưng cũng không để ổ / đầy (08/12/2026, phiên dọn ổ 232 báo: mỗi bản ~1 GB, một ngày 20 bản, ổ / lên 90%):
- lượt dựng lỗi KHÔNG lấy số mới: số bản = bản dựng thành công gần nhất + 1, thư mục dở của lượt lỗi trước bị dời sang kho lưu trữ;
- dựng xong chỉ giữ KEEP bản mới nhất trên ổ /, bản cũ hơn (b1-N, in/auto-bN, b-auto-N) dời sang ARCHIVE trên /data/data (dời, không xoá).
"""
import contextlib
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    import contextlib
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)
import sys
import time

import ship_book

sys.path += [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from toi_luot import toi_luot   # admin chọn giáo trình cho máy làm; nhiều giáo trình cùng lúc

HOME = os.path.expanduser("~")
FILM = os.path.join(HOME, "idiom-film")
TEMPLATES = os.path.join(HOME, "idiom-templates")
TEST = os.path.join(HOME, "limio-test")
STATE_DIR = os.path.join(HOME, "idiom-book")
LESSONS = (601, 602, 603, 604, 605)
LETTERS = "abcdef"
EVERY = 600
VN = datetime.timezone(datetime.timedelta(hours=7))
NIGHT = (1, 5)                      # giờ Việt Nam được dựng sách: từ 1 giờ đến trước 5 giờ sáng
# những thứ ngoài phim bài mà sách dùng (tính từ thư mục nhà)
EXTRAS = ("song/out/book1-song.*", "song/out/lessons/sach/*", "song/out/studio/*", "idiom-book/live/live-*.mp4", "limio-test/in/assets30/*")
MIN_SECONDS = 20
KEEP = 3
ARCHIVE = "/data/data/codelab-backup/luu-tru-tu-o-goc/idiom-book-cu"


def built_lessons(build_state, exists):
    """Bài đã ráp xong và đủ tệp: build.json có `files` cho bài và mọi tệp video của bài còn nằm trên đĩa."""
    out = []
    for lesson in LESSONS:
        entry = (build_state or {}).get(str(lesson)) or {}
        if entry.get("files") and all(exists(src) for src in sources(lesson).values()):
            out.append(lesson)
    return out


def sources(lesson):
    """{tên trong sách: đường dẫn video đã ráp trên 232}."""
    out_dir = os.path.join(TEMPLATES, "out-auto", f"l{lesson:03d}")
    got = {f"bai{lesson}{x}": os.path.join(out_dir, f"rosie-bai{lesson}{x}.mp4") for x in LETTERS}
    got[f"intro{lesson}"] = os.path.join(out_dir, f"gioithieu-l{lesson:03d}en-01.mp4")
    return got


def next_number(names, last_number=0):
    """Số bản kế tiếp: bản dựng THÀNH CÔNG gần nhất (latest.json) + 1. Lượt lỗi không đẩy số lên: thư mục dở mang số đó được dời đi rồi
    dựng lại đúng số đó. Mất latest.json thì theo b1-<N> lớn nhất trên đĩa."""
    if last_number:
        return last_number + 1
    nums = [int(m.group(1)) for n in names if (m := re.fullmatch(r"b1-(\d+)", n))]
    return max(nums, default=0) + 1


def stale(names, keep, newest):
    """Thư mục bản cũ cần dời khỏi ổ /: mọi b1-N / auto-bN / b-auto-N (kể cả đuôi .dang-do-…) có N nhỏ hơn bản thứ `keep` tính từ `newest`."""
    floor = newest - keep + 1
    out = []
    for n in names:
        m = re.fullmatch(r"(?:b1-|auto-b|b-auto-)(\d+)(?:\..*)?", n)
        if m and int(m.group(1)) < floor:
            out.append(n)
    return sorted(out)


def shelve(path, tag=""):
    """Dời `path` sang ARCHIVE (khác ổ đĩa nên là chép rồi gỡ bản gốc; không xoá dữ liệu). Liên kết tượng trưng thì để nguyên."""
    if not os.path.lexists(path) or os.path.islink(path):
        return
    dest = os.path.join(ARCHIVE, os.path.basename(os.path.dirname(path)) + "__" + os.path.basename(path) + tag)
    if os.path.exists(dest):
        dest += f".{int(time.time())}"
    os.makedirs(ARCHIVE, exist_ok=True)
    print("dời sang kho:", path, "→", dest, flush=True)
    shutil.move(path, dest)


def tidy(number):
    """Sau một bản dựng thành công: chỉ giữ KEEP bản mới nhất trên ổ /."""
    for parent in (os.path.join(TEMPLATES, "assets", "sach"), os.path.join(TEST, "in"), TEST):
        try:
            names = os.listdir(parent)
        except OSError:
            continue
        for name in stale(names, KEEP, number):
            try:
                shelve(os.path.join(parent, name))
            except OSError as e:  # dời hỏng một thư mục thì để lần sau, không làm hỏng bản vừa dựng
                print("không dời được:", name, f"{type(e).__name__}: {e}"[:200], flush=True)


def read(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def run(*cmd, timeout=3600, **kw):
    print("chạy:", " ".join(str(c) for c in cmd)[-160:], flush=True)
    with cpu_slot(str(cmd[0])) if heavy(cmd) else contextlib.nullcontext():
        return subprocess.run(cmd, check=True, timeout=timeout, **kw)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True)
    try:
        return float(out.stdout.strip())
    except ValueError:
        return 0.0


def poster(src_video, dst, at="1"):
    run("ffmpeg", "-y", "-loglevel", "error", "-ss", at, "-i", src_video, "-frames:v", "1", "-vf", "scale=1280:-2", "-q:v", "3", dst)


def build(lessons, number):
    """Dựng sách lật b1-<number> có phim của `lessons`. Trả đường dẫn thư mục lat."""
    sys.path.insert(0, os.path.join(FILM, "code", "film"))
    os.environ.setdefault("FILM_OUT", os.path.join(FILM, "out"))
    from worker import path_of  # noqa: PLC0415 — chỉ có trên 232

    work = os.path.join(TEST, "in", f"auto-b{number}")             # nằm trong ~/limio-test (container thấy là /work/in/…)
    assets, films = os.path.join(work, "assets"), os.path.join(work, "phim")
    # lượt trước mang số này bị lỗi giữa chừng: dời cả ba thư mục dở sang kho (không xoá), dựng lại từ đầu với đúng số này
    for dirty in (work, os.path.join(TEST, f"b-auto-{number}"), os.path.join(TEMPLATES, "assets", "sach", f"b1-{number}")):
        shelve(dirty, f".dang-do-{int(time.time())}")
    os.makedirs(assets), os.makedirs(films)
    run("cp", "-R", os.path.join(TEST, "in", "assets30") + "/.", assets)
    for lesson in lessons:
        for name, src in sources(lesson).items():
            if duration(src) < MIN_SECONDS:
                raise RuntimeError(f"video quá ngắn hoặc hỏng: {name}")
            run("cp", src, os.path.join(films, name + ".mp4"))
            if os.path.exists(src[:-4] + ".vtt"):          # phụ đề cùng tên: assemble.py lấy câu thoại cho tab «Dictation»
                run("cp", src[:-4] + ".vtt", os.path.join(films, name + ".vtt"))
            if name.startswith("intro"):
                poster(src, os.path.join(assets, f"phim-{name}.jpg"))
            elif os.path.exists(path_of(f"{name}-den")):  # ảnh chờ: khung cảnh quay gốc không chữ
                run("ffmpeg", "-y", "-loglevel", "error", "-i", path_of(f"{name}-den"), "-vf", "scale=1280:-2", "-q:v", "3", os.path.join(assets, f"phim-{name}.jpg"))
            else:  # khung gốc đang được sinh lại (soát dời bản cũ sang bên): lấy một khung hình của phim đã ráp
                poster(src, os.path.join(assets, f"phim-{name}.jpg"))
    # bài hát của Book 1 (trang «Sing along», thầy 08/12/2026): video karaoke đã nén + ảnh chờ, dựng ở ~/song trên 232.
    # Không có thì sách vẫn dựng, chỉ không có trang bài hát (build-book.ts xét phim-song1.jpg).
    song = os.path.join(HOME, "song", "out", "book1-song")
    if os.path.exists(song + ".mp4") and os.path.exists(song + ".jpg"):
        run("cp", song + ".mp4", os.path.join(films, "song1.mp4"))
        run("cp", song + ".jpg", os.path.join(assets, "phim-song1.jpg"))
    # bài hát từng Lesson (trang «Sing along» cuối mỗi Lesson, thầy 08/12/2026): chỉ những bài đã soát đủ thành ngữ mới được chép vào
    # ~/song/out/lessons/sach/ (book1-l<N>.mp4 bản nén 720p + .jpg); bài chưa có thì Lesson đó chưa có trang bài hát.
    for n in range(1, 6):
        lesson_song = os.path.join(HOME, "song", "out", "lessons", "sach", f"book1-l{n}")
        if os.path.exists(lesson_song + ".mp4") and os.path.exists(lesson_song + ".jpg"):
            run("cp", lesson_song + ".mp4", os.path.join(films, f"song1-l{n}.mp4"))
            run("cp", lesson_song + ".jpg", os.path.join(assets, f"phim-song1-l{n}.jpg"))
    # gói «Song studio» (studio_assets.py): hình nền không chữ + lời có mốc từng chữ cho trang bài hát; chưa có thì chỉ không có nút điền từ/karaoke
    studio = os.path.join(HOME, "song", "out", "studio")
    if os.path.isdir(studio):
        for name in sorted(os.listdir(studio)):
            sid = name.rsplit("-studio.", 1)[0]
            if name.endswith(("-studio.mp4", "-studio.json")) and os.path.exists(os.path.join(assets, f"phim-{sid}.jpg")):   # chỉ bài đã có trang bài hát
                run("cp", os.path.join(studio, name), os.path.join(films, name))
    # chân dung sống ở trang «Meet Rosie's family» (thầy 08/12/2026): clip cắt khớp ảnh vòm bằng live_faces.py vào ~/idiom-book/live
    for live in sorted(glob.glob(os.path.join(HOME, "idiom-book", "live", "live-*.mp4"))):
        run("cp", live, assets)
    # mặt nhân vật đi cùng Rosie ở vòng tròn đầu trang thành ngữ (thầy 11/12/2026), cắt từ chân dung nhân vật
    try:
        run("python3", os.path.join(TEST, "code", "apps", "web", "scripts", "content", "english-idioms", "book", "mat_nhan_vat.py"),
            FILM, assets, *(f"bai{lesson}" for lesson in LESSONS), timeout=900)
    except (subprocess.SubprocessError, OSError) as e:  # sách vẫn dựng, vòng tròn giữ hoạ tiết cũ
        print("không cắt được mặt nhân vật:", f"{type(e).__name__}: {e}"[:300], flush=True)
    # dựng HTML trong container limio-test-node (thư mục /work = ~/limio-test); container có thể đã tắt
    subprocess.run(["docker", "start", "limio-test-node"], capture_output=True)
    rel = os.path.relpath(assets, TEST)
    run("docker", "exec", "-w", "/work/code/apps/web", "limio-test-node", "sh", "-c",
        f"npx tsx scripts/content/english-idioms/book/build-book.ts --assets /work/{rel} --out /work/b-auto-{number} "
        "--content scripts/content/english-idioms/book/source/book1.json 2>&1 | tail -2")
    if not os.path.exists(os.path.join(TEST, f"b-auto-{number}", "book.html")):
        raise RuntimeError("build-book.ts không ra book.html")
    target = os.path.join(TEMPLATES, "assets", "sach", f"b1-{number}")
    run("mkdir", "-p", target)
    run("cp", "-R", os.path.join(TEST, f"b-auto-{number}") + "/.", target)
    book = os.path.join(TEST, "code", "apps", "web", "scripts", "content", "english-idioms", "book")
    for name in ("check.py", "assemble.py", "try_volume.py", "shrink_pdf.py"):
        run("cp", os.path.join(book, name), target)
    run("cp", "-R", os.path.join(book, "reader"), target)
    docker = render_docker()
    run(*docker, f"b1-{number}/render.py", f"b1-{number}")          # chỉ bản online; PDF in riêng khi được yêu cầu (make_pdf)
    run("python3", os.path.join(target, "assemble.py"), target, films, os.path.join(target, "lat"))
    os.makedirs(os.path.join(target, "thu"), exist_ok=True)
    run(*docker, f"b1-{number}/try_volume.py", f"b1-{number}/lat", f"b1-{number}/thu")
    try:
        make_download_pdf(number)
    except (subprocess.SubprocessError, OSError) as e:  # sách vẫn đăng, chỉ thiếu nút PDF
        print("không in được PDF tải về:", f"{type(e).__name__}: {e}"[:300], flush=True)
    return os.path.join(target, "lat")


def make_download_pdf(number):
    """PDF cho người đọc tải (nút PDF trên sách lật): bản in còn mã QR, ảnh thu nhỏ, ra b1-<number>/lat/book.pdf."""
    folder = f"b1-{number}"
    run(*render_docker(), f"{folder}/render.py", folder, "--pdf")
    run("docker", "run", "--rm", "-e", "HOME=/tmp", "-v", f"{TEMPLATES}:/w", "-w", "/w/assets/sach", "--entrypoint", "sh", "vidgen-render:1", "-c",
        f"pip install -q --user pypdf pillow >/dev/null 2>&1 && python3 {folder}/shrink_pdf.py {folder}/book.pdf {folder}/lat/book.pdf"
        f" && chown {os.getuid()}:{os.getgid()} {folder}/lat/book.pdf")


def render_docker():
    return ["docker", "run", "--rm", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "PLAYWRIGHT_BROWSERS_PATH=/ms-playwright", "--shm-size=1g",
            "-v", f"{TEMPLATES}:/w", "-w", "/w/assets/sach", "--entrypoint", "python3", "vidgen-render:1"]


def make_pdf(number=None):
    """In PDF bản b1-<number> (mặc định bản mới nhất), rồi check.py giải mã thử mọi mã QR và ghi book-print.pdf (TrimBox/BleedBox cho nhà in)."""
    sach = os.path.join(TEMPLATES, "assets", "sach")
    if number is None:
        number = max(int(m.group(1)) for n in os.listdir(sach) if (m := re.fullmatch(r"b1-(\d+)", n)))
    folder = f"b1-{number}"
    if not os.path.exists(os.path.join(sach, folder, "book.html")):
        raise RuntimeError(f"không có bản {folder}")
    run(*render_docker(), f"{folder}/render.py", folder, "--pdf")
    # check.py cần pypdf và opencv; image vidgen-render không có nên cài tạm trong container dùng một lần
    run("docker", "run", "--rm", "-e", "HOME=/tmp", "-v", f"{TEMPLATES}:/w", "-w", "/w/assets/sach", "--entrypoint", "sh", "vidgen-render:1", "-c",
        f"pip install -q --user pypdf opencv-python-headless >/dev/null 2>&1 && python3 {folder}/check.py {folder} && chown -R {os.getuid()}:{os.getgid()} {folder}")
    out = os.path.join(sach, folder, "book-print.pdf")
    print("bản in:", out, f"{os.path.getsize(out) / 1e6:.0f} MB", flush=True)
    return out


def needs_build(lessons, sig, last):
    """Dựng bản mới khi có thêm bài, hoặc một bài đã có được ráp lại (phim làm lại: fp đổi). Bản cũ chưa ghi dấu thì so theo danh sách bài."""
    if not lessons:
        return False
    last = last or {}
    if lessons != last.get("lessons"):
        return True
    return "sig" in last and sig != last["sig"]


def extras(home=HOME):
    """Dấu của những thứ ngoài phim: thêm, bớt hay thay một tệp là dấu đổi."""
    h = hashlib.md5()
    for pattern in EXTRAS:
        for path in sorted(glob.glob(os.path.join(home, pattern))):
            if os.path.isfile(path):
                s = os.stat(path)
                h.update(f"{os.path.relpath(path, home)} {s.st_size} {int(s.st_mtime)}\n".encode())
    return h.hexdigest()[:10]


def due(last, now):
    """Đang trong giờ đêm và đêm nay chưa dựng bản nào."""
    local = datetime.datetime.fromtimestamp(now, VN)
    start, end = NIGHT
    if not start <= local.hour < end:
        return False
    return (last or {}).get("builtAt", 0) < local.replace(hour=start, minute=0, second=0, microsecond=0).timestamp()


def save(state):
    os.makedirs(STATE_DIR, exist_ok=True)
    with open(os.path.join(STATE_DIR, "latest.json.tmp"), "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    os.replace(os.path.join(STATE_DIR, "latest.json.tmp"), os.path.join(STATE_DIR, "latest.json"))


def once(last, rebuild=False):
    names = os.listdir(os.path.join(TEMPLATES, "assets", "sach"))
    build_state = read(os.path.join(FILM, "build.json"))
    lessons = built_lessons(build_state, os.path.exists)
    sig = {**ship_book.signature(build_state, lessons), "extra": extras()}
    state = last
    if last and "sig" not in last and lessons == last.get("lessons"):   # bản dựng trước khi có dấu: ghi dấu hiện tại, không dựng lại
        state = {**last, "sig": sig}
        save(state)
    elif last and "sig" in last and "extra" not in last["sig"]:          # trước khi sách để ý bài hát, tranh: ghi dấu, không dựng lại
        state = {**last, "sig": {**last["sig"], "extra": sig["extra"]}}
        save(state)
    if needs_build(lessons, sig, state) and (rebuild or due(state, time.time())):
        old = (state or {}).get("sig") or {}
        if old and {k: v for k, v in old.items() if k != "extra"} == {k: v for k, v in sig.items() if k != "extra"}:
            rebuild = True                                              # phim không đổi: phải dặn 224 vẫn đăng bản này
        number = next_number(names, (state or {}).get("number", 0))
        lat = build(lessons, number)
        state = {"number": number, "lessons": lessons, "sig": sig, "films": len(lessons) * 6, "lat": lat, "builtAt": int(time.time()),
                 "publish": "tự gửi sang 224 qua Vidgen (ship_book.py → video/fetch_book.py); xem trường ship", "rebuild": rebuild}
        save(state)
        print("dựng xong bản", number, "bài", lessons, flush=True)
        tidy(number)
    if state and not (state.get("ship") or {}).get("done"):
        shipped = ship_book.ship(state, os.path.join(STATE_DIR, "gui"), log=lambda *a: print(*a, flush=True))
        if shipped.get("ship") != state.get("ship"):
            save(shipped)
        state = shipped
    return state


def install():
    unit = os.path.join(HOME, ".config", "systemd", "user", "idiom-book.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    with open(unit, "w", encoding="utf-8") as f:
        f.write(f"""[Unit]
Description=Dung lai sach lat Book 1 khi co them bai da rap phim

[Service]
ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)}
Restart=on-failure
RestartSec=300
StandardOutput=append:{HOME}/idiom-book/auto.log
StandardError=append:{HOME}/idiom-book/auto.log

[Install]
WantedBy=default.target
""")
    os.makedirs(os.path.join(HOME, "idiom-book"), exist_ok=True)
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-book"], check=True)


def main(argv):
    if argv[:1] == ["install"]:
        return install()
    if argv[:1] == ["pdf"]:
        make_pdf(int(argv[1]) if len(argv) > 1 else None)
        return 0
    last = read(os.path.join(STATE_DIR, "latest.json"))
    if argv[:1] == ["rebuild"]:   # bỏ qua dấu bản trước để needs_build thấy phải dựng; số bản vẫn tăng tiếp
        state = once({"number": (last or {}).get("number", 0)}, rebuild=True)   # 224 đăng bản này dù phim không đổi
        return 0 if state and (state.get("ship") or {}).get("done") else 1
    while True:
        try:
            if toi_luot("english-idioms", "flipbook"):
                last = once(read(os.path.join(STATE_DIR, "latest.json")) or last)
        except Exception as e:  # noqa: BLE001 — lượt lỗi thì thử lại lượt sau, không dừng dịch vụ
            print("lượt này lỗi:", f"{type(e).__name__}: {e}"[:300], flush=True)
        if argv[:1] == ["once"]:
            return 0
        time.sleep(EVERY)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
