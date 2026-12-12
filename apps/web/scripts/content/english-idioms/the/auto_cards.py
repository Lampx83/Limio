"""Chạy mãi trên 232 (dịch vụ idiom-the): thẻ flashcard Book 1 tự dựng lại khi chữ trên bài web đổi (224 gửi sang qua hàng đợi Vidgen,
gui_224.py) hoặc khi tranh màu nước, mã QR, khuôn thẻ đổi (thầy 10/12/2026: «Flashcard cũng thế, tự tạo»). Bản cũ cất ở
the-book1/cu/, không xoá.

    python3 auto_cards.py            # vòng lặp, 10 phút một lượt
    python3 auto_cards.py install    # cài và bật dịch vụ
"""
import hashlib
import json
import os
import shutil
import subprocess
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    import contextlib
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)
import sys
import tempfile
import time

sys.path += [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from toi_luot import toi_luot   # admin chọn giáo trình cho máy làm; nhiều giáo trình cùng lúc

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))

HOME = os.path.expanduser("~")
ART = os.path.join(HOME, "limio-test", "in", "assets30")
LIVE = os.path.join(HOME, "idiom-film", "the-book1")
QR = os.path.join(LIVE, "qr")
STATE = os.path.join(LIVE, "auto.json")
IMAGE = "vidgen-lesson:2"                                   # có Pillow và phông Georgia
FONTS = "/usr/share/fonts/truetype/msttcorefonts:/usr/share/fonts/truetype/dejavu"
KIND, WORKER = "idiom-cards", "limio-idiom-the"
ART_KIND = "idiom-art"
INBOX = os.path.join(LIVE, "tranh-den")
EVERY = 600


def art_name(code):
    """Tranh màu nước của thẻ: 601a → 1-1.webp (bài 1, cụm thứ 1)."""
    return f"{int(code[:3]) - 600}-{'abcdef'.index(code[3]) + 1}.webp"


def files_of(card, art, qr):
    return (("tranh", os.path.join(art, art_name(card["code"]))), ("mã QR", os.path.join(qr, f"ec{card['code']}.png")))


def missing(cards, art, qr):
    return [f"{what} {c['code']}" for c in cards for what, path in files_of(c, art, qr) if not os.path.exists(path)]


def stamp(cards, art, qr, renderer):
    """Dấu của mọi thứ làm nên bộ thẻ: đổi bất kỳ thứ gì thì dấu đổi."""
    h = hashlib.md5(renderer)
    h.update(json.dumps(cards, sort_keys=True, ensure_ascii=False).encode())
    for card in cards:
        for _, path in files_of(card, art, qr):
            with open(path, "rb") as f:
                h.update(hashlib.md5(f.read()).digest())
    return h.hexdigest()[:12]


def receive(call, built, save):
    """Nhận mọi việc gửi chữ đang chờ (mỗi việc một thẻ). `built` {mã: giờ gửi} để bản cũ hơn không đè bản mới. Cất xong mới
    báo việc xong. Trả số thẻ được cập nhật."""
    updated = 0
    while True:
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}).get("job")
        if not job:
            return updated
        params = job.get("params") or {}
        card, at = params.get("card"), params.get("built", 0)
        if card and at > built.get(card["code"], 0):
            save(card)
            built[card["code"]] = at
            updated += 1
        call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "gpu_seconds": 0, "result": {"built": at}})


def to_webp(data):
    """Thư viện Vidgen trả JPEG; sách và thẻ dùng webp. Phải ghi ra tệp thật: ghi qua ống thì ffmpeg không quay lại điền
    được độ dài ở đầu tệp, ra webp hỏng."""
    with tempfile.TemporaryDirectory(prefix="idiom-art-") as work:
        source, out = os.path.join(work, "in.jpg"), os.path.join(work, "out.webp")
        with open(source, "wb") as f:
            f.write(data)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-i", source, "-c:v", "libwebp", "-quality", "90", out], check=True, timeout=120)
        with open(out, "rb") as f:
            made = f.read()
    if made[:4] != b"RIFF" or int.from_bytes(made[4:8], "little") + 8 != len(made):
        raise OSError("tệp webp làm ra bị hỏng")
    return made


def receive_pictures(call, inbox, art, convert=to_webp):
    """Nhận tranh gửi từ 224: ghi việc xuống đĩa rồi mới tải, nên đứt mạng thì lượt sau tải lại. Tranh cũ cất vào tranh-cu/.
    Trả số tranh đã thay."""
    os.makedirs(inbox, exist_ok=True)
    while True:
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [ART_KIND]}).get("job")
        if not job:
            break
        p = job.get("params") or {}
        if p.get("image_id"):
            write(os.path.join(inbox, f"cho-{p['built']}-{p['code']}.json"), p)
        call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "gpu_seconds": 0, "result": {"built": p.get("built", 0)}})
    placed = 0
    for name in sorted(os.listdir(inbox)):                  # bản gửi sau xếp sau nên thắng
        if not (name.startswith("cho-") and name.endswith(".json")):
            continue
        waiting = os.path.join(inbox, name)
        p = read(waiting, {})
        try:
            data = convert(call("GET", f"/images/{p['image_id']}/file", raw=True))
        except (OSError, subprocess.SubprocessError) as e:
            print("chưa tải được tranh", p["code"], e, flush=True)
            continue
        target = os.path.join(art, art_name(p["code"]))
        old = os.path.join(inbox, "tranh-cu")
        os.makedirs(old, exist_ok=True)
        if os.path.exists(target):
            shutil.copy(target, os.path.join(old, f"{time.time_ns()}-{art_name(p['code'])}"))
        with open(target + ".tmp", "wb") as f:
            f.write(data)
        os.replace(target + ".tmp", target)
        os.replace(waiting, waiting + ".xong")
        placed += 1
        try:
            call("DELETE", f"/images/{p['image_id']}")      # bản gửi tạm; bản gốc vẫn ở kho của web
        except OSError:
            pass
    return placed


def merged(cards, card):
    return sorted([c for c in cards if c["code"] != card["code"]] + [card], key=lambda c: c["number"])


def put_in_place(new, live, tag):
    """Thay từng tệp của bộ thẻ bằng bản mới; bản cũ chuyển vào cu/<tag>/."""
    old = os.path.join(live, "cu", tag)
    os.makedirs(old, exist_ok=True)
    for name in os.listdir(new):
        target = os.path.join(live, name)
        if os.path.exists(target):
            os.replace(target, os.path.join(old, name))
        shutil.move(os.path.join(new, name), target)


def read(path, empty):
    if not os.path.exists(path):
        return empty
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write(path, data):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def render(cards):
    work = tempfile.mkdtemp(prefix="idiom-the-")
    for folder in ("art", "qr", "ra"):
        os.makedirs(os.path.join(work, folder))
    for card in cards:
        shutil.copy(os.path.join(ART, art_name(card["code"])), os.path.join(work, "art", card["code"] + ".webp"))
        shutil.copy(os.path.join(QR, f"ec{card['code']}.png"), os.path.join(work, "qr"))
    write(os.path.join(work, "the.json"), cards)
    with cpu_slot("thẻ giấy"):
        subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp",
                        "-e", "FONT_DIR=" + FONTS, "-v", f"{work}:/w", "-v", f"{HERE}:/code:ro", "--entrypoint", "python3", IMAGE,
                        "/code/render_cards.py", "/w/the.json", "/w/art", "/w/qr", "/w/ra"], check=True, timeout=900)
    return os.path.join(work, "ra")


def once(call):
    path = os.path.join(LIVE, "the.json")
    state = read(STATE, {})
    built = state.setdefault("built", {})
    old = read(path, [])

    def save(card):
        write(path, merged(read(path, []), card))

    try:
        pictures = receive_pictures(call, INBOX, ART)
        if pictures:
            print(time.strftime("%H:%M"), "thay", pictures, "tranh mới nhận từ web", flush=True)
        updated = receive(call, built, save)
    except OSError as e:                                    # Vidgen chưa tới được: vẫn xét tranh, lượt sau nhận tiếp
        print("chưa hỏi được hàng đợi:", e, flush=True)
        updated = 0
    if updated:
        if old:
            os.makedirs(os.path.join(LIVE, "cu"), exist_ok=True)
            write(os.path.join(LIVE, "cu", time.strftime("the-truoc-%m%d-%H%M%S.json")), old)
        write(STATE, state)
        print(time.strftime("%H:%M"), "nhận chữ mới của", updated, "thẻ", flush=True)
    cards = read(path, [])
    if not cards:
        return
    gone = missing(cards, ART, QR)
    if gone:
        raise RuntimeError("thiếu " + ", ".join(gone[:6]))
    with open(os.path.join(HERE, "render_cards.py"), "rb") as f:
        now = stamp(cards, ART, QR, f.read())
    if now == state.get("stamp"):
        return
    print(time.strftime("%H:%M"), "dựng lại", len(cards), "thẻ", flush=True)
    put_in_place(render(cards), LIVE, time.strftime("%m%d-%H%M%S"))
    state["stamp"] = now
    write(STATE, state)
    print(time.strftime("%H:%M"), "xong bộ thẻ mới", flush=True)


def install():
    log = os.path.join(HOME, "idiom-film", "the-auto.log")
    unit = os.path.join(HOME, ".config", "systemd", "user", "idiom-the.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    with open(unit, "w") as f:
        f.write(f"""[Unit]
Description=Tu dung flashcard English Idioms

[Service]
ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)}
Restart=on-failure
RestartSec=300
StandardOutput=append:{log}
StandardError=append:{log}

[Install]
WantedBy=default.target
""")
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-the"], check=True)


def main():
    if sys.argv[1:] == ["install"]:
        return install()
    from vidgen import call
    while True:
        try:
            if toi_luot("english-idioms", "cards"):
                once(call)
        except Exception as e:                              # lỗi thì lượt sau làm lại
            print(time.strftime("%H:%M"), "chưa dựng được:", f"{type(e).__name__}: {e}"[:300], flush=True)
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
