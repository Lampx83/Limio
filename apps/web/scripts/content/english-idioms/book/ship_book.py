"""Trên 232: gửi bản sách lật mới nhất sang 224 qua hàng đợi Vidgen (07/12/2026), để sách tự lên /read/english-idioms mà không cần ai chép tay.

auto_book.py gọi ship(state) sau mỗi lượt. 224 và 232 không gọi được nhau, nên bản sách đi đúng đường của video bài (video/build.py):
một việc `idiom-book-publish` mỗi bản, 232 đóng thư mục `lat` thành một tệp zip (không nén: ảnh, video đã nén sẵn), tải lên NAS của Vidgen
rồi báo xong kèm sha256; video/fetch_book.py trong container idiom-video-en trên 224 tải về, kiểm, rồi chạy upload-book.ts.
Gửi hỏng (Vidgen chưa nhận tệp, NAS không tới được) thì để lượt sau thử lại. Gửi xong, tệp zip đổi tên thành gui/da-gui.zip
(đè bản gửi trước): zip chỉ là bản chuyên chở, thư mục lat của mọi bản vẫn giữ nguyên.
"""
import hashlib
import os
import sys
import zipfile
import urllib.request

KIND, WORKER = "idiom-book-publish", "limio-idiom-book"
MEDIA = os.environ.get("IDIOM_MEDIA", os.path.expanduser("~/idiom-film/code/media"))


def _call():
    """Hàm gọi API Vidgen (media/vidgen.py); nạp khi cần để test không phải có khoá."""
    here = os.path.dirname(os.path.abspath(__file__))
    for path in (MEDIA, os.path.join(here, "..", "media")):
        if os.path.exists(os.path.join(path, "vidgen.py")) and path not in sys.path:
            sys.path.insert(0, path)
    from vidgen import call  # noqa: PLC0415
    return call


def signature(build_state, lessons):
    """Dấu của một bản sách: bản ráp (fp) của từng bài có trong sách. Phim làm lại làm đổi fp, nên sách được dựng và gửi lại."""
    return {str(n): ((build_state or {}).get(str(n)) or {}).get("fp", "") for n in lessons}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def pack(lat, dest):
    """Đóng thư mục sách lật thành tệp zip không nén, đường dẫn bên trong tính từ gốc sách (index.html, pages/…). Đã có thì dùng lại."""
    if os.path.exists(dest):
        return dest
    with zipfile.ZipFile(dest + ".part", "w", zipfile.ZIP_STORED, allowZip64=True) as z:
        for root, dirs, files in os.walk(lat):
            dirs.sort()
            for f in sorted(files):
                full = os.path.join(root, f)
                z.write(full, os.path.relpath(full, lat))
    os.replace(dest + ".part", dest)
    return dest


def put(url, path):
    size = os.path.getsize(path)
    with open(path, "rb") as f:
        request = urllib.request.Request(url, data=f, method="PUT", headers={"Content-Length": str(size), "Content-Type": "application/zip"})
        with urllib.request.urlopen(request, timeout=3600) as r:
            r.read()


def ship(state, out_dir, call=None, log=print):
    """Gửi bản sách trong state (latest.json) nếu chưa gửi. Trả state đã cập nhật (ship.job, ship.done). Lỗi mạng thì để nguyên cho lượt sau."""
    if not state or not state.get("lat") or (state.get("ship") or {}).get("done"):
        return state
    call = call or _call()
    number, info = state["number"], dict(state.get("ship") or {})
    name = f"sach-b1-{number}.zip"
    if info.get("name") not in (None, name):                         # lượt trước gói kiểu khác (tar): bỏ, tạo việc mới; việc cũ sẽ bị bỏ khi nhận
        info = {}
    held = None
    try:
        os.makedirs(out_dir, exist_ok=True)
        path = pack(state["lat"], os.path.join(out_dir, name))
        digest = info.get("sha256") or sha256(path)
        info.update({"name": name, "sha256": digest})
        if not info.get("job"):
            r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms gửi sách lật · bản {number}", "group": KIND,
                                                 "group_label": "English Idioms: gửi sách lật", "media": "video", "gpu_plan": "none", "est_seconds": 300,
                                                 "params": {"number": number}, "dedupe_key": f"{KIND}:{number}:{digest[:10]}"}]})
            job = (r.get("jobs") or [r.get("job") or r])[0]
            info["job"] = (job.get("job") or job)["id"]
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}).get("job")
        while job and job["id"] != info["job"]:                      # bản cũ còn sót: bỏ, chỉ bản mới nhất cần lên
            call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": "đã có bản sách mới hơn", "retry": False})
            job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}).get("job")
        if not job:
            log("chưa nhận được việc gửi sách bản", number)
            return {**state, "ship": info}
        held = job["id"]
        if not job.get("file"):
            link = call("POST", f"/jobs/{job['id']}/upload", {"file": name, "size": os.path.getsize(path), "worker": WORKER})
            put(link["url"], path)
            call("POST", f"/jobs/{job['id']}/uploaded", {"file": name, "worker": WORKER})
        call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "result": {
            "number": number, "lessons": state.get("lessons", []), "films": state.get("films", 0), "sig": state.get("sig") or {},
            "built": state.get("builtAt", 0), "rebuild": bool(state.get("rebuild")), "name": name, "size": os.path.getsize(path), "sha256": digest}})
        info["done"] = True
        log("đã gửi sách bản", number, f"{os.path.getsize(path) / 1e6:.0f} MB")
        os.replace(path, os.path.join(out_dir, "da-gui.zip"))     # chỉ giữ tệp vừa gửi; đóng lại được từ thư mục lat bất cứ lúc nào
    except OSError as e:                                             # gồm HTTPError
        log("chưa gửi được sách bản", number, f"{type(e).__name__}: {e}"[:200])
        if held:                                                     # trả việc để lượt sau nhận lại ngay, không chờ hết hạn giữ
            try: call("POST", f"/jobs/{held}/release", {"worker": WORKER, "note": f"chưa gửi được: {e}"[:120]})
            except OSError as e2: log("trả việc không được", e2)
    return {**state, "ship": info}
