#!/usr/bin/env python3
"""Trang «Duyệt nhanh» tự cập nhật, phần chạy trên 232 (dịch vụ idiom-duyet, xem idiom-duyet.service).

Mỗi 10 phút dựng lại dữ liệu bằng duyet_build.py; chỉ phần đổi (ảnh vẽ lại, phim quay lại, tệp dữ liệu) được đóng gói
và gửi qua hàng đợi Vidgen (232 và 224 không gọi thẳng được nhau). 224 lấy về bằng ../video/fetch_duyet.py rồi đăng.
Nhờ vậy cảnh bị chê, khi làm lại xong, tự hiện lại ở trang để chấm tiếp.
Trang «từng mục» (ô xem khi bấm một bước ở /admin/tien-do-hoc-lieu) đi cùng đường này, mỗi giờ dựng một lần.

  python3 duyet_auto.py            # một lượt
  python3 duyet_auto.py --loop     # chạy mãi (dịch vụ)
  python3 duyet_auto.py --seed     # coi bản đang có là đã đăng (sau khi đăng tay bằng duyet-publish.sh)
"""
import fcntl
import functools
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.expanduser(os.environ.get("DUYET_OUT", "~/idiom-duyet/out"))
KIND, WORKER, EVERY = "idiom-duyet", "idiom-duyet-232", 600
PAGE_FILE = re.compile(r"duyet\.html|duyet/(index|b\d\d)\.json|duyetm/[fc]-bai\d{3}[a-f]-\w+-[0-9a-f]{10}\.(jpg|mp4)")


# Hai trang tĩnh cùng tự làm mới: nơi dựng ra, tệp được gửi, tệp luôn đi kèm, bao nhiêu lượt dựng một lần, chỗ nhớ đã gửi.
SITES = {
    "duyet": dict(out=OUT, files=PAGE_FILE, page="duyet.html", every=1, state="sent.json", code=os.path.join(HERE, "duyet_build.py")),
    "xem": dict(out=os.path.expanduser(os.environ.get("XEM_OUT", "~/idiom-film/xem")),
                files=re.compile(r"xem\.html|d/(index|b\d\d)\.json|m/[A-Za-z0-9_-]+\.[a-z0-9]+"), page="xem.html", every=6,
                state="sent-xem.json", code=os.path.expanduser("~/idiom-film/code-b/xem/build_xem.py")),
}


def due(round_number):
    """Những trang tới lượt dựng ở vòng này."""
    return [name for name, site in SITES.items() if round_number % site["every"] == 0]


def sha(path, kind=hashlib.sha1):
    with open(path, "rb") as f:
        return kind(f.read()).hexdigest()


def manifest(out, files=PAGE_FILE):
    """Mọi tệp của trang trong thư mục ra, kèm mã băm nội dung."""
    found = {}
    for folder, _, names in os.walk(out):
        for name in names:
            path = os.path.join(folder, name)
            rel = os.path.relpath(path, out).replace(os.sep, "/")
            if files.fullmatch(rel):
                found[rel] = sha(path)
    return found


def changed(now, sent):
    return sorted(rel for rel, digest in now.items() if sent.get(rel) != digest)


def package(out, rels, path, page="duyet.html"):
    """Gói phần đổi; tệp trang luôn đi kèm vì bộ đăng trên 224 cần nó."""
    with zipfile.ZipFile(path, "w", zipfile.ZIP_STORED) as z:
        for rel in sorted(set(rels) | {page}):
            z.write(os.path.join(out, rel), rel)


def read(path, default):
    if not os.path.isfile(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save(path, data):
    with open(path + ".tam", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(path + ".tam", path)


def once(out, state, send, files=PAGE_FILE, page="duyet.html"):
    """Gửi phần đổi so với lần gửi trước; trả số tệp đã gửi. Gửi chưa được thì lượt sau gửi lại cả phần ấy."""
    now = manifest(out, files)
    rels = changed(now, read(state, {}))
    if not rels:
        return 0
    path = os.path.join(os.path.dirname(state), "goi.zip")
    package(out, rels, path, page)
    if not send(path, rels):
        return 0
    save(state, now)
    return len(rels)


def send(path, rels, name_of_site="duyet"):
    """Đưa gói qua hàng đợi Vidgen. True khi việc đã ghi là xong."""
    from vidgen import call
    built = time.time()
    made = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms cập nhật trang {name_of_site} · {len(rels)} tệp", "group": KIND,
                                            "group_label": "English Idioms: trang Duyệt nhanh, trang từng mục", "media": "video", "gpu_plan": "none",
                                            "est_seconds": 60, "params": {"files": len(rels)}, "dedupe_key": f"{KIND}:{name_of_site}:{int(built)}"}]})
    job = (made.get("jobs") or [made.get("job") or made])[0]
    wanted = (job.get("job") or job)["id"]
    for _ in range(50):
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}).get("job")
        if not job:
            return False
        if job["id"] == wanted:
            break
        call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": "đã có gói mới hơn", "retry": False})
    else:
        return False
    name, size = "duyet-doi.zip", os.path.getsize(path)
    try:
        link = call("POST", f"/jobs/{wanted}/upload", {"file": name, "size": size, "worker": WORKER})
        with open(path, "rb") as f:
            request = urllib.request.Request(link["url"], data=f, method="PUT",
                                             headers={"Content-Length": str(size), "Content-Type": "application/zip"})
            with urllib.request.urlopen(request, timeout=3600) as r:
                r.read()
        call("POST", f"/jobs/{wanted}/uploaded", {"file": name, "worker": WORKER})
        call("POST", f"/jobs/{wanted}/done", {"worker": WORKER, "result": {"name": name, "sha256": sha(path, hashlib.sha256),
                                                                         "size": size, "built": built, "site": name_of_site}})
    except OSError:
        call("POST", f"/jobs/{wanted}/release", {"worker": WORKER, "note": "chưa gửi được, thử lại lượt sau"})
        raise
    return True


def build(code):
    """Dựng lại dữ liệu trang; khoá chung với duyet-publish.sh để hai lượt dựng không đè tệp tạm của nhau."""
    with open(os.path.join(os.path.dirname(OUT), "build.lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        subprocess.run(["nice", "-n", "10", sys.executable, code], cwd=os.path.dirname(code), check=True, timeout=3600,
                       stdout=subprocess.DEVNULL)


def main():
    base = os.path.dirname(OUT)
    if "--seed" in sys.argv:                  # chỉ trang Duyệt nhanh: vừa đăng tay bằng duyet-publish.sh
        save(os.path.join(base, SITES["duyet"]["state"]), manifest(OUT))
        print("đã ghi nhận bản đang có là đã đăng", flush=True)
        return
    rounds = 0
    while True:
        for name in due(rounds):
            site = SITES[name]
            try:
                build(site["code"])
                count = once(site["out"], os.path.join(base, site["state"]), functools.partial(send, name_of_site=name), site["files"], site["page"])
                if count:
                    print(time.strftime("%d/%m %H:%M"), f"trang {name}: đã gửi {count} tệp đổi sang 224", flush=True)
            except Exception as e:  # noqa: BLE001 - máy không bỏ cuộc: ghi lý do, lượt sau làm lại
                print(time.strftime("%d/%m %H:%M"), f"trang {name} chưa cập nhật được:", f"{type(e).__name__}: {e}"[:300], flush=True)
                if "--loop" not in sys.argv:
                    raise
        if "--loop" not in sys.argv:
            return
        rounds += 1
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
