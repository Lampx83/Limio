"""Trên 232: gom trạng thái luồng English (phim Book 1, mô hình 3D) và báo về thư tiến độ chung qua hàng đợi Vidgen.

  python3 status232.py            # một lượt: in trạng thái, KHÔNG gửi
  python3 status232.py --push     # một lượt rồi gửi (luồng en-film)
  python3 status232.py --loop     # dịch vụ idiom-status: gửi mỗi 30 phút

Số đếm lấy từ nhật ký worker (`xong <khoá>`) và thư mục ảnh của ComfyUI; nguồn nào không đọc được thì chặng đó ghi done = null
(thư hiện «chưa biết»), không đoán. Dạng trạng thái: xem auto/status_channel.py.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.expanduser("~/idiom-film")
KEYS, LOG = os.path.join(ROOT, "keys.txt"), os.path.join(ROOT, "worker.log")
FRAMES_3D = 96
MODELS_3D = [("potato", "củ khoai"), ("woman", "người phụ nữ")]
EVERY = 1800


def done_keys(keys, log_text, exists=lambda key: False):
    """Khoá đã xong: có dòng `xong` trong nhật ký, hoặc tệp đã có sẵn (phim dùng lại bản cũ, vd. bai601c = bai001d, không có dòng nhật ký)."""
    logged = set(re.findall(r"^xong (\S+)", log_text, re.M))
    return {k for k in keys if k in logged or exists(k)}


def file_exists(key):
    out = os.path.join(ROOT, "out")
    return os.path.exists(os.path.join(out, "clips" if re.search(r"-c\d$", key) else "khung-bai", key + (".mp4" if re.search(r"-c\d$", key) else ".png")))


def film_counts(keys, log_text, exists=lambda key: False):
    """({loại: (xong, tổng)}) theo đuôi khoá: den/F/T/P là khung hình, c1..c4 là clip."""
    done = done_keys(keys, log_text, exists)
    out = {"khung": [0, 0], "clip": [0, 0]}
    for k in keys:
        kind = "clip" if re.search(r"-c\d$", k) else "khung"
        out[kind][1] += 1
        out[kind][0] += k in done
    return {k: tuple(v) for k, v in out.items()}


def films_ready(keys, log_text, exists=lambda key: False):
    """Số phim đã đủ khung và clip (mọi khoá của phim đều xong)."""
    done = done_keys(keys, log_text, exists)
    films = {}
    for k in keys:
        films.setdefault(k.split("-", 1)[0], []).append(k in done)
    return sum(all(v) for v in films.values()), len(films)


def stages(keys, log_text, three_d, soat_note="", exists=lambda key: False):
    counts = film_counts(keys, log_text, exists)
    ready, films = films_ready(keys, log_text, exists)
    out = [
        {"name": "Phim Book 1: khung hình (30 phim × 4 khung)", "done": counts["khung"][0], "total": counts["khung"][1], "note": "máy sinh 232, theo nhật ký worker và tệp có sẵn"},
        {"name": "Phim Book 1: clip (30 phim × 4 clip)", "done": counts["clip"][0], "total": counts["clip"][1], "note": "GPU chia lượt với luồng Vietnamese"},
        {"name": "Phim Book 1: phim đủ khung và clip", "done": ready, "total": films, "note": soat_note or "chưa ráp và gắn vào bài, sách lật"},
    ]
    for name, label in MODELS_3D:
        n = three_d.get(name)
        out.append({"name": f"Mô hình 3D {label}: khung xoay 360°", "done": n, "total": FRAMES_3D, "note": "" if n is not None else "chưa đọc được thư mục ComfyUI"})
    out.append({"name": "Bài hát «Leo's First Week» (nhạc do AI tạo)", "done": None, "total": None, "note": "chờ Vidgen có API nhạc; không chạy tay"})
    return out


IDLE_LIMIT = 90                                       # phút không có tiến triển (khi còn việc) thì báo kẹt


def needs_review(verdicts, st=None):
    """{khoá: lý do} cho mục hỏng nhiều lần, đang nghỉ chờ tự làm lại: soát hết lượt, hoặc máy sinh lỗi từ 3 vòng."""
    out = {k: "; ".join(v.get("problems") or ["không đạt"]) for k, v in (verdicts or {}).items() if v.get("review")}
    for k, v in (st or {}).items():
        if v.get("err") and v.get("rounds", 0) >= 3: out[k] = f"máy sinh lỗi {v['rounds']} vòng: {v['err'][:80]}"
    return out


def blockers(service_active, comfy_running, disk_free_gb, three_d, review=None, idle_minutes=None, unfinished=0):
    b = []
    if review:
        shown = "; ".join(f"{k} ({why[:60]})" for k, why in sorted(review.items())[:6])
        b.append(f"{len(review)} mục hỏng nhiều lần, máy nghỉ rồi tự làm lại: {shown}")
    if idle_minutes is not None and idle_minutes > IDLE_LIMIT and unfinished and not review:
        b.append(f"worker không có tiến triển {int(idle_minutes)} phút dù còn {unfinished} mục chưa xong")
    if service_active is False:
        b.append("dịch vụ idiom-film (232) đang dừng")
    if comfy_running is False:
        b.append("container ComfyUI trên 232 không chạy")
    if disk_free_gb is not None and disk_free_gb < 20:
        b.append(f"đĩa 232 chỉ còn {disk_free_gb} GB")
    return b


def sh(*cmd, timeout=90):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return r.returncode, r.stdout
    except (OSError, subprocess.SubprocessError):
        return 1, ""


def read_3d():
    """Số khung `turn_*` đã ra cho mỗi mô hình; None nếu không đọc được."""
    script = ("import os,json\nd='/comfy/output/t3d/'\nprint(json.dumps({n: (len([f for f in os.listdir(d+n) if f.startswith('turn')]) if os.path.isdir(d+n) else 0) "
              "for n in %r}))" % [m for m, _ in MODELS_3D])
    code, out = sh("docker", "exec", "-i", "comfyui", "python3", "-c", script)
    try:
        return json.loads(out) if code == 0 else {}
    except ValueError:
        return {}


def read_json(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return {}


def collect():
    keys = open(KEYS).read().split() if os.path.exists(KEYS) else []
    log = open(LOG, encoding="utf-8", errors="replace").read() if os.path.exists(LOG) else ""
    three_d = read_3d()
    active = sh("systemctl", "--user", "is-active", "idiom-film")[1].strip() == "active"
    running = sh("docker", "inspect", "-f", "{{.State.Running}}", "comfyui")[1].strip() == "true"
    free = shutil.disk_usage(ROOT).free // 10**9
    out = os.path.join(ROOT, "out")
    state = {name: read_json(os.path.join(out, name + ".json")) for name in ("soat", "film")}
    touched = [os.path.getmtime(os.path.join(out, n + ".json")) for n in ("soat", "film") if os.path.exists(os.path.join(out, n + ".json"))]
    idle = (time.time() - max(touched)) / 60 if touched else None
    ready, films = films_ready(keys, log, file_exists)
    counts = film_counts(keys, log, file_exists)
    unfinished = sum(t - d for d, t in counts.values()) + (films - ready)
    return {"updatedAt": time.time(), "stages": stages(keys, log, three_d, exists=file_exists),
            "blockers": blockers(active, running, free, three_d, needs_review(state["soat"], state["film"]), idle, unfinished)}


def main(argv):
    status = collect()
    print(json.dumps(status, ensure_ascii=False, indent=1))
    if "--push" in argv or "--loop" in argv:
        sys.path.insert(0, os.path.join(HERE, "..", "auto"))
        sys.path.insert(0, os.path.join(HERE, "..", "media"))
        import status_channel
        from vidgen import call
        while True:
            try:
                status_channel.push(call, "en-film", collect() if "--loop" in argv else status)
                print(time.strftime("%H:%M"), "đã báo en-film", flush=True)
            except Exception as e:  # noqa: BLE001 — mạng/Vidgen chập chờn: thử lại lượt sau
                print(time.strftime("%H:%M"), "báo chưa được:", str(e)[:150], flush=True)
            if "--loop" not in argv:
                break
            time.sleep(EVERY)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
