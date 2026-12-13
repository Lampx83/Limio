"""Trên máy chủ 224 (cron 10 phút): lấy các gói cập nhật trang «Duyệt nhanh» 232 đã gửi (xem/duyet_auto.py) rồi đăng
bằng ~/duyet-idioms/up-duyet.sh, theo đúng thứ tự gửi. Một lượt rồi thoát:

  python3 fetch_duyet.py [--dry-run]

Gói đã đăng ghi ở video/duyet-applied.json. Tệp tải về ở video/duyet-tai-ve/.
"""
import json
import os
import re
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.insert(0, HERE)

APPLIED = os.path.join(HERE, "duyet-applied.json")
SITE = os.path.expanduser("~/duyet-idioms")
NAME = re.compile(r"duyet\.html|duyet/(index|b\d\d)\.json|duyetm/[\w-]+\.(jpg|mp4)")


def pending(jobs, built):
    """Các gói chưa đăng, cũ trước."""
    fresh = [j for j in jobs if j.get("file") and {"name", "sha256", "built"} <= set(j.get("result") or {}) and j["result"]["built"] > built]
    return sorted(fresh, key=lambda j: j["result"]["built"])


def unpack(zip_path, folder):
    """Giải nén một gói: chỉ nhận đúng tên tệp của trang."""
    with zipfile.ZipFile(zip_path) as z:
        odd = [n for n in z.namelist() if not NAME.fullmatch(n)]
        if odd:
            raise RuntimeError(f"gói trang duyệt có tên tệp lạ: {odd[0]}")
        z.extractall(folder)


def run(jobs, state, apply):
    """Đăng lần lượt; hỏng gói nào thì dừng ở đó, lượt sau làm lại từ gói ấy."""
    built = 0
    if os.path.isfile(state):
        with open(state) as f:
            built = json.load(f)["built"]
    for job in pending(jobs, built):
        apply(job)
        with open(state + ".tmp", "w") as f:
            json.dump({"built": job["result"]["built"]}, f)
        os.replace(state + ".tmp", state)


def main():
    from vidgen import call
    from fetch import download

    def apply(job):
        folder = os.path.join(HERE, "duyet-tai-ve", str(job["id"]))
        os.makedirs(os.path.join(folder, "trang"), exist_ok=True)
        unpack(download(job, folder), os.path.join(folder, "trang"))
        if "--dry-run" in sys.argv:
            print("sẽ đăng gói", job["id"], flush=True)
            return
        subprocess.run(["bash", os.path.join(SITE, "up-duyet.sh"), os.path.join(folder, "trang"), os.path.join(SITE, "upload-duyet.ts")],
                       check=True, timeout=1800)

    state = APPLIED + ".thu" if "--dry-run" in sys.argv else APPLIED
    run(call("GET", "/jobs?state=done&group=idiom-duyet&limit=500").get("jobs", []), state, apply)


if __name__ == "__main__":
    main()
