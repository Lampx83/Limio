"""Trên máy chủ 224 (cron 15 phút): lấy các bộ video dọc 232 đã gửi qua Vidgen (short/auto_shorts.py) rồi thêm vào kênh
English Idioms trên limio.vn/shorts bằng ../up-shorts.sh --them. Một lượt rồi thoát:

  python3 fetch_shorts.py [--dry-run]

Mỗi thành ngữ chỉ đăng bản dựng mới nhất; bản đã đăng ghi ở video/shorts-applied.json. Tệp tải về ở video/shorts-tai-ve/.

Bản MẪU loại ảnh (short/anh.py, thầy 13/12/2026) không đăng lên /shorts: đưa vào trang chỉ người dạy xem được
(/read/english-idioms-xem/duyet/short-mau.html) rồi ghi một dòng vào auto/notes.txt để thư tiến độ kế tiếp báo cho thầy.
"""
import html, json, os, re, shutil, subprocess, sys, time, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.insert(0, HERE)

APPLIED = os.path.join(HERE, "shorts-applied.json")
UP = os.path.join(HERE, "..", "up-shorts.sh")
NAME = re.compile(r"[a-z0-9][a-z0-9-]*\.(mp4|jpg)|index\.json")
MAU = os.path.join(HERE, "shorts-mau.json")
UP_MAU = os.path.join(HERE, "..", "up-mau.sh")
NOTES = os.path.join(HERE, "..", "auto", "notes.txt")
MAU_URL = "https://limio.vn/read/english-idioms-xem/duyet/short-mau.html"
PAGE = """<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Short mẫu</title>
<style>body{{margin:0;background:#0f2a26;color:#f0e9d6;font:18px/1.5 system-ui,sans-serif;text-align:center}}
main{{max-width:480px;margin:0 auto;padding:16px}}video{{width:100%;border-radius:12px;background:#000}}a{{color:#f2c75c}}</style></head>
<body><main><h1>Short mẫu loại ảnh</h1>
{body}
<p><a href="../duyet.html">Về trang Duyệt nhanh</a></p></main></body></html>
"""


def choose(jobs, applied):
    """Mỗi thành ngữ lấy việc gửi có bản dựng mới nhất, mới hơn bản đã đăng. Trả danh sách theo mã."""
    best = {}
    for job in jobs:
        r = job.get("result") or {}
        if not job.get("file") or not {"code", "fp", "name", "sha256", "built"} <= set(r):
            continue
        if r["code"] not in best or r["built"] > best[r["code"]]["result"]["built"]:
            best[r["code"]] = job
    out = []
    for code, job in sorted(best.items()):
        done = applied.get(code) or {}
        if job["result"]["fp"] != done.get("fp") and job["result"]["built"] > done.get("built", -1):
            out.append(job)
    return out


def unpack(zip_path, folder):
    """Giải nén một bộ video: chỉ nhận tên tệp gọn nằm ngay trong gói. Trả các dòng của index.json, đủ tệp mới nhận."""
    with zipfile.ZipFile(zip_path) as z:
        odd = [m.filename for m in z.infolist() if not NAME.fullmatch(m.filename)]
        if odd:
            raise RuntimeError(f"gói video có tên tệp lạ: {odd[0]}")
        z.extractall(folder)
    with open(os.path.join(folder, "index.json"), encoding="utf-8") as f:
        rows = json.load(f)
    missing = [r[k] for r in rows for k in ("video", "poster") if not os.path.exists(os.path.join(folder, r[k]))]
    if not rows or missing:
        raise RuntimeError(f"gói video thiếu tệp: {missing[:2]}")
    return rows


def newest_preview(jobs, had):
    """Bản mẫu mới nhất chưa đưa lên trang xem; không có thì None."""
    full = [j for j in jobs if j.get("file") and {"code", "fp", "name", "sha256", "built", "title", "style", "video"} <= set(j.get("result") or {})]
    if not full:
        return None
    job = max(full, key=lambda j: j["result"]["built"])
    r = job["result"]
    return job if r["fp"] != had.get("fp") and r["built"] > had.get("built", -1) else None


def sample_page(title=None, video=None, style=None):
    if not video:
        body = ("<p>Chưa có bản mẫu. Máy tự dựng ngay khi một thành ngữ Book 2 trở đi đủ 4 tranh cảnh được bấm [Đạt] "
                "ở trang Duyệt nhanh, rồi video hiện ở đây.</p>")
    else:
        body = (f'<p><b>{html.escape(title)}</b> · kiểu {html.escape(style)}</p><video src="{html.escape(video)}" controls playsinline '
                'preload="metadata"></video><p>Chưa đăng lên /shorts, chờ xem và góp ý. Tranh cảnh đã duyệt thay cho 4 đoạn phim, '
                'lời đọc bằng giọng máy.</p>')
    return PAGE.format(body=body)


def add_note(text, line):
    """Ghi chú của thư tiến độ: giữ các dòng khác, chỉ một dòng «Short mẫu» mới nhất."""
    kept = [x for x in text.splitlines() if not x.startswith("Short mẫu:")]
    return "\n".join(kept + [f"Short mẫu: {line}"]) + "\n"


def show_sample(call, download):
    had = {}
    if os.path.exists(MAU):
        with open(MAU) as f: had = json.load(f)
    job = newest_preview(call("GET", "/jobs?state=done&group=idiom-shorts-preview&limit=50").get("jobs", []), had)
    if not job:
        return
    r = job["result"]
    folder = os.path.join(HERE, "shorts-tai-ve", f"mau-{r['code']}-{r['fp']}")
    os.makedirs(os.path.join(folder, "trang", "duyet"), exist_ok=True)
    unpack(download(job, folder), folder)
    name = f"short-mau-{r['fp']}.mp4"                                  # đổi tên theo bản để trình duyệt không lấy bản cũ
    shutil.copyfile(os.path.join(folder, r["video"]), os.path.join(folder, "trang", "duyet", name))
    with open(os.path.join(folder, "trang", "duyet", "short-mau.html"), "w", encoding="utf-8") as f:
        f.write(sample_page(r["title"], name, r["style"]))
    if "--dry-run" in sys.argv:
        print("sẽ đưa bản mẫu lên trang xem:", r["code"], flush=True)
        return
    subprocess.run(["bash", UP_MAU, os.path.join(folder, "trang")], check=True, timeout=1800)
    text = ""
    if os.path.exists(NOTES):
        with open(NOTES, encoding="utf-8") as f: text = f.read()
    line = (f"bản ảnh của «{r['title']}» đã dựng ({time.strftime('%d/%m')}), chưa đăng công khai, chờ thầy xem: {MAU_URL} "
            "(đăng nhập tài khoản người dạy; trang Duyệt nhanh cũng có link «Short mẫu»).")
    with open(NOTES + ".tmp", "w", encoding="utf-8") as f: f.write(add_note(text, line))
    os.replace(NOTES + ".tmp", NOTES)
    with open(MAU, "w") as f: json.dump({"fp": r["fp"], "built": r["built"], "code": r["code"]}, f)
    print("đã đưa bản mẫu lên trang xem:", r["code"], flush=True)


def main():
    from vidgen import call
    from fetch import download
    try:
        show_sample(call, download)
    except Exception as e:  # noqa: BLE001 - bản mẫu lỗi không chặn việc đăng; lượt sau làm lại
        print("chưa đưa được bản mẫu:", f"{type(e).__name__}: {e}"[:300], flush=True)
    applied = {}
    if os.path.exists(APPLIED):
        with open(APPLIED) as f: applied = json.load(f)
    jobs = choose(call("GET", "/jobs?state=done&group=idiom-shorts-publish&limit=500").get("jobs", []), applied)
    if not jobs:
        return 0
    base = os.path.join(HERE, "shorts-tai-ve")
    batch = os.path.join(base, "dot-" + time.strftime("%m%d-%H%M%S"))
    os.makedirs(batch, exist_ok=True)
    rows, got = [], []
    for job in jobs:
        r = job["result"]
        try:
            folder = os.path.join(base, f"{r['code']}-{r['fp']}")
            os.makedirs(folder, exist_ok=True)
            mine = unpack(download(job, folder), folder)
            for row in mine:
                for k in ("video", "poster"):
                    target = os.path.join(batch, row[k])
                    if not os.path.exists(target): os.link(os.path.join(folder, row[k]), target)
            rows += mine
            got.append(r)
        except Exception as e:
            print("bộ video", r["code"], "chưa lấy được:", f"{type(e).__name__}: {e}"[:300], flush=True)
    if not rows:
        return 1
    with open(os.path.join(batch, "index.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    if "--dry-run" in sys.argv:
        print("sẽ đăng", len(rows), "video:", [r["code"] for r in got], flush=True)
        return 0
    subprocess.run(["bash", UP, batch, "--them"], check=True, timeout=3600)
    for r in got:
        applied[r["code"]] = {"fp": r["fp"], "built": r["built"]}
    with open(APPLIED + ".tmp", "w") as f: json.dump(applied, f, indent=1)
    os.replace(APPLIED + ".tmp", APPLIED)
    print("đã đăng video dọc của", [r["code"] for r in got], flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
