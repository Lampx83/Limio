"""Trên máy chủ 224 (cron 15 phút): lấy các gói tranh hộp nguồn gốc 232 đã gửi qua Vidgen (nguon/gui_tranh.py), tải lên kho ảnh bài học
rồi chèn vào hộp «Did you know?» / «Behind the words» của bài (nguon/tai-tranh.ts, nguon/them-hop.ts, chạy trong container idiom-attach).
Một lượt rồi thoát:

  python3 fetch_nguon_tranh.py [--dry-run]

Mỗi gói chỉ áp một lần, ghi ở nguon-tranh-applied.json sau khi cả hai bước ra mã 0. Hai bước đều chạy lại an toàn (tranh đã tải thì bỏ qua,
hộp cũ của chính nó được thay), nên gói lỗi giữa chừng sẽ được làm lại ở lượt sau. Địa chỉ tranh tích lũy ở /idiom-home/tranh-url.json trong container.
"""
import json, os, re, subprocess, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.insert(0, HERE)

APPLIED = os.path.join(HERE, "nguon-tranh-applied.json")
NGUON = os.path.join(HERE, "..", "nguon")
GROUP = "idiom-nguon-tranh-publish"
CONTAINER, APP, HOME = "idiom-attach", "/app/apps/web", "/idiom-home"
SCRIPTS = ("tai-tranh.ts", "them-hop.ts", "chen-hop.ts", "hop-data.json")
DONE = re.compile(r"đã tải lên (\d+), đã có từ trước (\d+), chưa có tranh (\d+); tổng (\d+)")


def choose(jobs, applied):
    """Gói đã gửi xong (có tệp và kết quả) mà chưa áp, cũ trước mới sau."""
    ready = [j for j in jobs if j.get("file") and (j.get("result") or {}).get("sha256") and j["id"] not in applied]
    return sorted(ready, key=lambda j: (j["result"].get("built", 0), j["id"]))


def uploaded(output):
    """(đã tải lên, đã có, chưa có tệp, tổng) từ dòng cuối của tai-tranh.ts; None nếu không có dòng đó."""
    found = DONE.search(output or "")
    return tuple(int(x) for x in found.groups()) if found else None


def unpack(zip_path, folder):
    """Giải gói vào folder, chỉ nhận tên an toàn; trả {slug: tên thành ngữ}."""
    with zipfile.ZipFile(zip_path) as z:
        for name in z.namelist():
            if re.fullmatch(r"[a-z0-9][a-z0-9-]*\.webp|map\.json", name): z.extract(name, folder)
    with open(os.path.join(folder, "map.json"), encoding="utf-8") as f: return json.load(f)


def sh(args, run=subprocess.run, timeout=3600):
    done = run(args, capture_output=True, text=True, timeout=timeout)
    return done.returncode, (done.stdout or "") + (done.stderr or "")


def apply_package(job, folder, run=subprocess.run):
    """Đưa một gói lên bài học. Trả (đã tải lên, tổng) hoặc ném RuntimeError nêu bước lỗi."""
    pics = os.path.join(folder, "pics"); os.makedirs(pics, exist_ok=True)
    mine = unpack(os.path.join(folder, os.path.basename(job["result"]["name"])), pics)
    inside = f"{HOME}/nguon-tranh/{job['id']}"
    for name in SCRIPTS:
        code, out = sh(["docker", "cp", os.path.join(NGUON, name), f"{CONTAINER}:{APP}/scripts/content/english-idioms/nguon/{name}"], run)
        if code: raise RuntimeError(f"chép {name} vào container lỗi: {out[-200:]}")
    code, out = sh(["docker", "exec", CONTAINER, "mkdir", "-p", inside], run)
    code2, out2 = sh(["docker", "cp", pics + "/.", f"{CONTAINER}:{inside}"], run)          # «/.» để chép nội dung, chạy lại không lồng thư mục
    if code or code2: raise RuntimeError(f"chép gói vào container lỗi: {(out + out2)[-200:]}")
    code, out = sh(["docker", "exec", "-w", APP, CONTAINER, "npx", "tsx", "scripts/content/english-idioms/nguon/tai-tranh.ts",
                    "--dir", inside, "--map", f"{inside}/map.json", "--out", f"{HOME}/tranh-url.json"], run)
    got = uploaded(out)
    if code or not got: raise RuntimeError(f"tải tranh lên lỗi: {out[-300:]}")
    code, out = sh(["docker", "exec", "-w", APP, CONTAINER, "npx", "tsx", "scripts/content/english-idioms/nguon/them-hop.ts", "--data", "hop-data.json",
                    "--tranh", f"{HOME}/tranh-url.json", "--from", "6", "--to", "177", "--backup", f"{HOME}/hop-backups"], run)
    if code: raise RuntimeError(f"chèn tranh vào bài lỗi: {out[-300:]}")
    return got[0], len(mine), out.strip().splitlines()[-1][:200] if out.strip() else ""


def main():
    from vidgen import call
    from fetch import download
    applied = json.load(open(APPLIED)) if os.path.exists(APPLIED) else {}
    jobs = choose(call("GET", f"/jobs?state=done&group={GROUP}&limit=500").get("jobs", []), applied)
    if not jobs:
        return 0
    failed = 0
    for job in jobs:
        folder = os.path.join(HERE, "nguon-tranh-tai-ve", job["id"])
        os.makedirs(folder, exist_ok=True)
        try:
            path = download(job, folder)
            if "--dry-run" in sys.argv:
                print("sẽ áp gói", job["id"], job["result"].get("count"), "tranh", flush=True); continue
            up, count, tail = apply_package(job, folder)
        except Exception as e:  # noqa: BLE001 - gói lỗi không chặn gói sau; lượt sau làm lại gói này
            failed += 1
            print("gói", job["id"], "chưa áp được:", f"{type(e).__name__}: {e}"[:400], flush=True); continue
        applied[job["id"]] = {"count": count, "uploaded": up}
        with open(APPLIED + ".tmp", "w") as f: json.dump(applied, f, indent=1)
        os.replace(APPLIED + ".tmp", APPLIED)
        print(f"đã áp gói {job['id']}: {count} tranh, mới tải lên {up}. {tail}", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
