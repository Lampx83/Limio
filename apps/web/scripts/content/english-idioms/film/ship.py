"""Gửi tệp khung/clip đã sinh lên Vidgen (NAS) để trang Hàng đợi của vidgen.vn phát được (07/12/2026).

Trước đó việc idiom-film chỉ báo `done` với result {"key": ...}, tệp nằm ở đĩa 232 nên trang Hàng đợi không có gì để phát (0/488 việc có tệp).
Giao thức (vidgen/cloud/extq.py): POST /jobs/<id>/upload → PUT lên link tạm (30 phút) → POST /jobs/<id>/uploaded. Làm trước hay sau `done` đều được.
Lỗi mạng/NAS chỉ ghi nhật ký, không chặn việc sinh phim; chạy lại ship.py backfill để gửi bù.
"""
import os
import urllib.request

KINDS = {".mp4": "video/mp4", ".png": "image/png", ".jpg": "image/jpeg"}


def put(url, path, kind):
    with open(path, "rb") as f: body = f.read()
    request = urllib.request.Request(url, data=body, method="PUT", headers={"Content-Length": str(len(body)), "Content-Type": kind})
    with urllib.request.urlopen(request, timeout=1800) as r: r.read()


def upload(call, job_id, path, worker, put=put):
    """True nếu Vidgen đã nhận tệp. Không ném lỗi mạng."""
    if not os.path.exists(path): return False
    name = os.path.basename(path)
    try:
        link = call("POST", f"/jobs/{job_id}/upload", {"file": name, "size": os.path.getsize(path), "worker": worker})
        put(link["url"], path, KINDS.get(os.path.splitext(name)[1], "application/octet-stream"))
        call("POST", f"/jobs/{job_id}/uploaded", {"file": name, "worker": worker})
        return True
    except (OSError, KeyError) as e:                      # gồm HTTPError
        print("chưa gửi được tệp", name, f"{type(e).__name__}: {e}"[:150], flush=True)
        return False


def backfill(prefix="bai60", state=None, worker="limio-idiom-film"):
    """Gửi bù tệp hiện có của mọi mục có tiền tố `prefix` (việc đã xong từ trước khi có ship). Trả (đã gửi, tổng)."""
    import json, sys
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, os.path.join(here, "..", "media"))
    from vidgen import call
    st = json.load(open(state or os.path.expanduser("~/idiom-film/out/film.json"), encoding="utf-8"))
    todo = [(k, v) for k, v in sorted(st.items()) if k.startswith(prefix) and v.get("file") and v.get("job")]
    sent = sum(upload(call, v["job"], v["file"], worker) for k, v in todo)
    return sent, len(todo)


if __name__ == "__main__":
    import sys
    print("gửi bù: %d/%d" % backfill(*sys.argv[2:3])) if sys.argv[1:2] == ["backfill"] else print(__doc__)
