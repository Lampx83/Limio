"""Gửi tệp khung/clip/chân dung phim Vietnamese Idioms lên Vidgen để mục «Đã xong» của trang Hàng đợi xem được (07/12/2026).

Thầy Lâm (qua luồng Vidgen): việc nào gửi lên hàng đợi Vidgen thì làm xong phải có tệp xem được. Theo english-idioms/film/ship.py (PR 246).
Giao thức (vidgen/cloud/extq.py): POST /jobs/<id>/upload → PUT lên link tạm (30 phút) → POST /jobs/<id>/uploaded, rồi mới /done.
Lỗi mạng/NAS chỉ ghi nhật ký, không chặn việc sinh; gửi bù bằng `python3 ship.py backfill <id_việc> <đường_tệp> [tên]`.
"""
import os
import urllib.request

KINDS = {".mp4": "video/mp4", ".png": "image/png", ".jpg": "image/jpeg"}


def put(url, path, kind):
    with open(path, "rb") as f: body = f.read()
    request = urllib.request.Request(url, data=body, method="PUT", headers={"Content-Length": str(len(body)), "Content-Type": kind})
    with urllib.request.urlopen(request, timeout=1800) as r: r.read()


def upload(call, job_id, path, worker, put=put, name=None):
    """True nếu Vidgen đã nhận tệp. Không ném lỗi mạng. `name`: tên hiện trên trang (mặc định tên tệp)."""
    if not os.path.exists(path): return False
    name = name or os.path.basename(path)
    try:
        link = call("POST", f"/jobs/{job_id}/upload", {"file": name, "size": os.path.getsize(path), "worker": worker})
        put(link["url"], path, KINDS.get(os.path.splitext(name)[1], "application/octet-stream"))
        call("POST", f"/jobs/{job_id}/uploaded", {"file": name, "worker": worker})
        return True
    except (OSError, KeyError) as e:                      # gồm HTTPError
        print("chưa gửi được tệp", name, f"{type(e).__name__}: {e}"[:150], flush=True)
        return False


if __name__ == "__main__":
    import sys
    if sys.argv[1:2] != ["backfill"] or len(sys.argv) < 4: sys.exit(__doc__)
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media"))
    from vidgen import call
    print("đã gửi" if upload(call, sys.argv[2], sys.argv[3], "limio-vi-idiom-film", name=(sys.argv[4:5] or [None])[0]) else "CHƯA GỬI", sys.argv[2])
