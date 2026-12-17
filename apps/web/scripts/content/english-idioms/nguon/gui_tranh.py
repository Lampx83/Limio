"""Máy 232: gửi tranh hộp nguồn gốc («Did you know?», «Behind the words») đã đạt sang 224 qua hàng đợi Vidgen (17/12/2026).

232 và 224 không ssh được vào nhau; việc chuyển tệp giữa hai máy đi qua Vidgen (xem short/auto_shorts.send). Mỗi lượt gói tối đa BATCH tranh
mới (chưa nằm trong da-gui.json) thành một tệp zip (Vidgen chỉ nhận mp4, webm, mp3, wav, png, jpg, jpeg, zip), gửi một việc `idiom-nguon-tranh-publish`; 224 lấy về và đưa lên bài học
(video/fetch_nguon_tranh.py). Chạy lại an toàn: chỉ đánh dấu đã gửi khi Vidgen nhận xong tệp và báo done.

  python3 gui_tranh.py [--dry-run]          # cron 30 phút trên 232, trong ~/idiom-nguon/code/nguon
"""
import hashlib, json, os, sys, time, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.insert(0, HERE)

HOME = os.path.expanduser("~/idiom-nguon")
PICTURES, STATE, SENT = os.path.join(HOME, "tranh", "anh"), os.path.join(HOME, "tranh", "state.json"), os.path.join(HOME, "tranh", "da-gui.json")
KIND, WORKER = "idiom-nguon-tranh-publish", "limio-idiom-nguon-tranh"
BATCH = 150                      # tranh mỗi gói (~100 KB mỗi tranh): đủ nhỏ để đường 232 → Vidgen chịu được


def read(path, default):
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else default


def passed(state, items, exists=os.path.exists, folder=PICTURES):
    """{slug: tên thành ngữ (chữ thường)} của các tranh máy soát cho đạt và đã có tệp. Tranh bị bỏ (hết lượt vẽ) không có verdict nên không vào."""
    return {i["slug"]: i["key"] for i in items if (state.get(i["slug"]) or {}).get("verdict") and exists(os.path.join(folder, i["slug"] + ".webp"))}


def pending(ok, sent, limit=BATCH):
    """Tranh đạt mà chưa gửi, theo thứ tự slug, tối đa `limit`."""
    return sorted(s for s in ok if s not in sent)[:limit]


def package(slugs, ok, folder=PICTURES, out=None):
    """Zip gồm map.json ({slug: tên thành ngữ}) và <slug>.webp (không nén thêm: webp đã nén); trả đường dẫn tệp."""
    out = out or os.path.join(HOME, "tranh", f"gui-{time.strftime('%m%d-%H%M%S')}.zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        z.writestr("map.json", json.dumps({s: ok[s] for s in slugs}, ensure_ascii=False))
        for s in slugs: z.write(os.path.join(folder, s + ".webp"), arcname=s + ".webp")
    return out


def send(path, count, call):
    """Gửi một gói qua Vidgen; True khi 224 đã có thể lấy. `call` là media/vidgen.call."""
    name = os.path.basename(path)
    digest = hashlib.sha256(open(path, "rb").read()).hexdigest()
    made = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms gửi tranh nguồn gốc · {count} tranh", "group": KIND,
                                            "group_label": "English Idioms: gửi tranh nguồn gốc", "media": "image", "gpu_plan": "none", "est_seconds": 60,
                                            "params": {"count": count, "sha": digest[:16]}, "dedupe_key": f"{KIND}:{digest[:16]}"}]})
    job = (made.get("jobs") or [made.get("job") or made])[0]
    wanted = (job.get("job") or job)["id"]
    for _ in range(20):
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}).get("job")
        if not job: return False
        if job["id"] == wanted: break
        call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": "gói cũ chưa gửi xong, gói mới sẽ gửi lại các tranh đó", "retry": False})
    else:
        return False
    try:
        if not job.get("file"):
            link = call("POST", f"/jobs/{wanted}/upload", {"file": name, "size": os.path.getsize(path), "worker": WORKER})
            with open(path, "rb") as f:
                request = urllib.request.Request(link["url"], data=f, method="PUT", headers={"Content-Length": str(os.path.getsize(path)), "Content-Type": "application/zip"})
                with urllib.request.urlopen(request, timeout=3600) as r: r.read()
            call("POST", f"/jobs/{wanted}/uploaded", {"file": name, "worker": WORKER})
        call("POST", f"/jobs/{wanted}/done", {"worker": WORKER, "result": {"name": name, "sha256": digest, "size": os.path.getsize(path), "count": count, "built": int(time.time())}})
    except OSError:
        call("POST", f"/jobs/{wanted}/release", {"worker": WORKER, "note": "chưa gửi được, thử lại lượt sau"})
        raise
    return True


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    import thu, tranh_lib as L
    from vidgen import call
    data = os.environ.get("NGUON_DATA") or os.path.join(HOME, "hop-data-final.json")
    items = L.items(thu.idioms(), json.load(open(data, encoding="utf-8")))
    ok, sent = passed(read(STATE, {}), items), read(SENT, {})
    todo = pending(ok, sent)
    print(f"{time.strftime('%H:%M')} tranh đạt {len(ok)}, đã gửi {len(sent)}, chờ gửi {len([s for s in ok if s not in sent])}", flush=True)
    if not todo or "--dry-run" in argv: return 0
    path = package(todo, ok)
    if not send(path, len(todo), call):
        print("chưa gửi được gói, lượt sau thử lại", flush=True); return 1
    now = int(time.time())
    for s in todo: sent[s] = now
    json.dump(sent, open(SENT + ".tmp", "w"), indent=1); os.replace(SENT + ".tmp", SENT)
    os.rename(path, path + ".da-gui")
    print(f"đã gửi {len(todo)} tranh", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
