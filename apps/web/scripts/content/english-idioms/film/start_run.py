"""Xếp việc, đưa đúng thứ tự lên đầu hàng rồi in danh sách khoá. Dùng trước `worker.py keys`: RETAKE=… python3 start_run.py <khoá …>."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import worker
from worker import call, st, save, media_of, RETAKE, KIND, WORKER
keys = sys.argv[1:]
for j in call("GET", "/jobs?state=running&limit=20")["jobs"]:     # việc còn do worker cũ giữ thì trả về hàng, không tính lần thử
    if j.get("kind") == KIND:
        call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "khởi động lại hàng sinh"}); print("trả về hàng:", j["params"]["key"])
todo = [k for k in keys if k in RETAKE or not st.get(k, {}).get("file")]
dd = {k: f"idiom-film:v5:{k}:{RETAKE.get(k, 11)}" for k in todo}
r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms phim mẫu · {k}", "group": "idiom-film-mau", "group_label": "English Idioms: phim mẫu",
                                     "media": media_of(k), "params": {"key": k}, "est_seconds": 200 if "-c" in k else 80, "gpu_plan": "share", "dedupe_key": dd[k]} for k in todo]})
states = {k: j.get("state") for k, j in zip(todo, r["jobs"])}
print("trạng thái:", {s: list(states.values()).count(s) for s in set(states.values())})
bad = [k for k, s in states.items() if s not in ("queued", "running")]
if bad: sys.exit("việc không còn chờ: " + " ".join(f"{k}={states[k]}" for k in bad))
queued = [j for j in call("GET", "/jobs?state=queued&limit=500")["jobs"] if j.get("kind") == KIND]
first = [dd[k] for k in todo]
ids = {j["id"] for j in r["jobs"] if j["id"]}
rest = [j["id"] for j in queued if j["id"] not in ids]
print(call("POST", "/jobs/reorder", {"order": first + rest}))
head = [j.get("params", {}).get("key") for j in call("GET", "/jobs?state=queued&limit=500")["jobs"] if j.get("kind") == KIND]
print("đầu hàng:", head[:10])
