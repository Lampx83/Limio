"""Kênh báo trạng thái giữa 232 và 224 cho thư tiến độ chung (English + Vietnamese Idioms).

224 và 232 không gọi nhau được, nên dùng đúng kênh đã chạy thật cho video: hàng đợi Vidgen (`/jobs`).
Mỗi lần báo là một việc kind `idiom-status` mang trạng thái trong `params.payload`; bên báo tự nhận (claim) rồi đánh dấu xong
để hàng đợi không đầy việc treo. Bên đọc (container idiom-report trên 224) lấy bản mới nhất của từng luồng.

Dạng trạng thái (luồng `vi-run` ghi theo đúng dạng này):
  {"updatedAt": <epoch giây | chuỗi ISO>, "stages": [{"name", "done", "total", "note"}], "blockers": ["…"]}

Dòng lệnh (khoá Vidgen ở ~/.config/vidgen/limio-hsk-api.env, giống mọi công cụ khác của khoá):
  python3 status_channel.py push <luồng> <tệp.json>     # trên 232: luồng = vi | en-film
  python3 status_channel.py pull <luồng> [tệp ra.json]  # trên 224 hoặc bất cứ đâu: in bản mới nhất
"""
import datetime
import json
import os
import sys

KIND = "idiom-status"
WORKER = "limio-idiom-status"
STREAMS = ("vi", "en-film")
MAX_STAGES = 40


def to_epoch(value):
    """updatedAt có thể là epoch giây, epoch mili giây hoặc chuỗi ISO; không hiểu thì None (không đoán)."""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value) / 1000 if value > 1e11 else float(value)
    if isinstance(value, str):
        try:
            dt = datetime.datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt.timestamp()
    return None


def _num(x):
    return x if isinstance(x, (int, float)) and not isinstance(x, bool) and x >= 0 else None


def normalize(obj):
    """Trả bản sạch của trạng thái, hoặc None khi không phải trạng thái hợp lệ."""
    if not isinstance(obj, dict) or not isinstance(obj.get("stages"), list):
        return None
    at = to_epoch(obj.get("updatedAt"))
    if at is None:
        return None
    stages = []
    for s in obj["stages"][:MAX_STAGES]:
        if not isinstance(s, dict) or not isinstance(s.get("name"), str):
            continue
        stages.append({"name": s["name"][:120], "done": _num(s.get("done")), "total": _num(s.get("total")), "note": str(s.get("note") or "")[:300]})
    blockers = [str(b)[:300] for b in (obj.get("blockers") or []) if b][:20] if isinstance(obj.get("blockers"), list) else []
    return {"updatedAt": at, "stages": stages, "blockers": blockers}


def latest(jobs, stream):
    """Bản mới nhất của một luồng trong danh sách việc Vidgen (chỉ lấy bản hợp lệ)."""
    best = None
    for job in jobs:
        params = job.get("params") or {}
        if params.get("stream") != stream:
            continue
        status = normalize(params.get("payload") if isinstance(params.get("payload"), dict) else job.get("result"))
        if status and (best is None or status["updatedAt"] > best["updatedAt"]):
            best = status
    return best


def push(call, stream, status):
    if stream not in STREAMS:
        raise ValueError(f"luồng lạ: {stream}")
    clean = normalize(status)
    if clean is None:
        raise ValueError("trạng thái không hợp lệ (cần updatedAt và stages)")
    stamp = int(clean["updatedAt"])
    call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms trạng thái · {stream}", "group": KIND, "group_label": "Idioms: báo trạng thái",
                                      "media": "video", "params": {"stream": stream, "payload": clean}, "est_seconds": 1, "gpu_plan": "none",
                                      "dedupe_key": f"{KIND}:{stream}:{stamp}"}]})
    for _ in range(20):  # nhận và đóng việc (của bất kỳ luồng nào): trạng thái đã nằm trong params, kết quả chép lại cho chắc
        job = (call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}) or {}).get("job")
        if not job:
            break
        payload = (job.get("params") or {}).get("payload") or {}
        call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "result": payload})
    return clean


def pull(call, stream):
    jobs = call("GET", f"/jobs?state=done&group={KIND}&limit=200").get("jobs", [])
    return latest(jobs, stream)


def main(argv):
    if len(argv) < 2 or argv[0] not in ("push", "pull") or (argv[0] == "push" and len(argv) < 3):
        print(__doc__)
        return 2
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media"))
    from vidgen import call
    if argv[0] == "push":
        push(call, argv[1], json.load(open(argv[2], encoding="utf-8")))
        print("đã báo", argv[1])
        return 0
    status = pull(call, argv[1])
    text = json.dumps(status, ensure_ascii=False)
    if len(argv) > 2:
        open(argv[2], "w", encoding="utf-8").write(text)
    print(text)
    return 0 if status else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
