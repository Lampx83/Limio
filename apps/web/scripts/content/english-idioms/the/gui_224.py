"""Cron trên 224: đọc chữ trên thẻ Book 1 từ bài học trên web; chữ hoặc tranh đổi thì gửi sang 232 qua hàng đợi Vidgen (224 và 232
không gọi được nhau). 232 nhận, thay tranh và vẽ lại thẻ (auto_cards.py); sách lật thấy tranh đổi cũng tự dựng lại.
Cần lib/idiomCards.ts, lib/bookLinks.ts chép từ apps/web/src/lib.

    python3 gui_224.py
"""
import hashlib
import io
import json
import os
import subprocess
import sys
import time
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "media"))

KIND = "idiom-cards"
SENT = os.path.join(HERE, "da-gui.json")
INSIDE = "/app/apps/web/scripts/content/english-idioms"
ART_KIND = "idiom-art"
SHORT_KIND = "idiom-shorts-cards"
SHORT_SENT = os.path.join(HERE, "da-gui-the-bai.json")
PICTURES = os.path.join(HERE, "da-gui-tranh.json")
WEB = "http://127.0.0.1:8004"


def signature(card):
    return hashlib.md5(json.dumps(card, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def send(cards, before, call, now=None):
    """Gửi những thẻ có chữ khác lần gửi trước, mỗi thẻ một việc (Vidgen chỉ nhận params dưới 4096 ký tự). Trả {mã: dấu} đang ở 232."""
    after = {c["code"]: signature(c) for c in cards}
    changed = [c for c in cards if after[c["code"]] != before.get(c["code"])]
    if changed:
        now = int(time.time()) if now is None else now
        call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms flashcard · {c['name']}"[:120], "group": KIND,
                                         "group_label": "English Idioms: flashcard", "media": "image", "params": {"built": now, "card": c},
                                         "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"{KIND}:{c['code']}:{after[c['code']]}:{now}"}
                                        for c in changed]})
    return after


def send_pictures(cards, before, call, read, now=None):
    """Tranh của thẻ đổi trên web thì tải tệp lên thư viện Vidgen và gửi mã sang 232. `before` {mã thẻ: địa chỉ tranh 232 đang có};
    None là lần chạy đầu, chỉ ghi nhớ. Tranh nào lỗi thì lượt sau gửi lại. Trả {mã thẻ: địa chỉ} đã ở 232."""
    if before is None:
        return {c["code"]: c["picture"] for c in cards}
    now = int(time.time()) if now is None else now
    after = dict(before)
    for card in cards:
        code, url = card["code"], card["picture"]
        if not url or url == before.get(code):
            continue
        try:
            image = call("PUT", f"/images?title=idiom-art-{code}&role=free", read(url))["id"]
            call("POST", "/jobs", {"jobs": [{"kind": ART_KIND, "label": f"Idioms tranh sách · {card['name']}"[:120], "group": ART_KIND,
                                             "group_label": "English Idioms: tranh sách", "media": "image",
                                             "params": {"built": now, "code": code, "image_id": image},
                                             "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"{ART_KIND}:{code}:{image}:{now}"}]})
        except OSError as e:
            print("chưa gửi được tranh", code, e, flush=True)
            continue
        after[code] = url
    return after


def send_short_cards(cards, before, call, put, now=None):
    """Chữ thẻ Book 2 trở đi cho short loại ảnh (short/anh.py): cả bộ đi một tệp, chỉ gửi khi có thẻ đổi. Trả dấu của bản 232 đang có."""
    if not cards:
        return before
    data = json.dumps(cards, sort_keys=True, ensure_ascii=False).encode()
    digest = hashlib.sha256(data).hexdigest()
    if digest == before:
        return before
    now = int(time.time()) if now is None else now
    name, worker = "the-bai.zip", "limio-idiom-cards-224"                             # hàng đợi Vidgen không nhận tệp .json
    packed = io.BytesIO()
    with zipfile.ZipFile(packed, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("the-bai.json", data)
    made = call("POST", "/jobs", {"jobs": [{"kind": SHORT_KIND, "label": "Idioms chữ thẻ cho short ảnh", "group": SHORT_KIND,
                                            "group_label": "English Idioms: chữ cho short ảnh", "media": "audio", "params": {"built": now},
                                            "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"{SHORT_KIND}:{digest[:12]}:{now}"}]})
    wanted = made["jobs"][0]["id"]
    for _ in range(20):
        job = call("POST", "/jobs/claim", {"worker": worker, "kinds": [SHORT_KIND]}).get("job")
        if not job:
            return before
        if job["id"] == wanted:
            break
        call("POST", f"/jobs/{job['id']}/fail", {"worker": worker, "error": "đã có bản mới hơn", "retry": False})   # việc sót lượt trước
    else:
        return before
    body = packed.getvalue()
    try:
        link = call("POST", f"/jobs/{wanted}/upload", {"file": name, "size": len(body), "worker": worker})
        put(link["url"], body)
        call("POST", f"/jobs/{wanted}/uploaded", {"file": name, "worker": worker})
        call("POST", f"/jobs/{wanted}/done", {"worker": worker,
                                              "result": {"built": now, "name": name, "sha256": hashlib.sha256(body).hexdigest()}})
    except OSError as e:
        call("POST", f"/jobs/{wanted}/fail", {"worker": worker, "error": f"chưa gửi được: {e}"[:300], "retry": False})
        raise
    return digest


def put_file(url, data):
    request = urllib.request.Request(url, data=data, method="PUT", headers={"Content-Length": str(len(data)), "Content-Type": "application/zip"})
    with urllib.request.urlopen(request, timeout=600) as r:
        r.read()


def read_picture(url):
    with urllib.request.urlopen(WEB + url, timeout=60) as r:
        data = r.read()
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise OSError(f"không phải tệp webp: {url}")
    return data


def load(path):
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def keep(path, data):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    os.replace(path + ".tmp", path)


def in_media_image(sql_file, script, out_name):
    """Đọc bài học từ CSDL bằng `sql_file` rồi cho `script` (tsx) đổi ra media/the/`out_name`. Trả nội dung tệp đó."""
    os.makedirs(os.path.join(ROOT, "media", "the"), exist_ok=True)
    live = os.path.join(ROOT, "media", "the", out_name.replace(".json", "-live.json"))
    with open(os.path.join(HERE, sql_file), "rb") as sql, open(live, "wb") as out:
        subprocess.run(["docker", "exec", "-i", "feedbackme-postgres-1", "psql", "-U", "feedbackme", "-d", "feedbackme", "-At"],
                       stdin=sql, stdout=out, check=True, timeout=120)
    mounts = [f"{ROOT}:{INSIDE}"] + [f"{HERE}/lib/{n}:/app/apps/web/src/lib/{n}:ro" for n in ("idiomCards.ts", "bookLinks.ts")]
    subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp",
                    *[x for m in mounts for x in ("-v", m)], "--entrypoint", "sh", "limio-idiom-media:2", "-c",
                    f"cd /app/apps/web && npx tsx {INSIDE}/the/{script} {INSIDE}/media/the/{os.path.basename(live)} {INSIDE}/media/the/{out_name}"],
                   check=True, timeout=600, stdout=subprocess.DEVNULL)
    with open(os.path.join(ROOT, "media", "the", out_name), encoding="utf-8") as f:
        return json.load(f)


def read_cards():
    return in_media_image("b1.sql", "cards-data.ts", "the.json")


def main():
    from vidgen import call
    before = load(SENT) or {}
    cards = read_cards()
    after = send(cards, before, call)
    if after != before:
        keep(SENT, after)
        n = sum(1 for code, sig in after.items() if before.get(code) != sig)
        print(time.strftime("%m-%d %H:%M"), "đã gửi chữ của", n, "thẻ sang 232", flush=True)
    had = load(PICTURES)
    pictures = send_pictures(cards, had, call, read_picture)
    if pictures != had:
        keep(PICTURES, pictures)
        if had is not None:
            n = sum(1 for code, url in pictures.items() if had.get(code) != url)
            print(time.strftime("%m-%d %H:%M"), "đã gửi tranh của", n, "thẻ sang 232", flush=True)
    had = load(SHORT_SENT)
    sig = send_short_cards(in_media_image("bai.sql", "cards-short.ts", "the-bai.json"), had, call, put_file)
    if sig != had:
        keep(SHORT_SENT, sig)
        print(time.strftime("%m-%d %H:%M"), "đã gửi chữ thẻ Book 2 trở đi cho short ảnh", flush=True)


if __name__ == "__main__":
    main()
