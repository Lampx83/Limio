"""Cron trên 224: gửi góp ý chấm của trang «Duyệt nhanh» sang 232 qua hàng đợi Vidgen (hai máy không gọi được nhau), và đánh dấu đã xử lý
những góp ý 232 báo đã vẽ lại (film/gop_y.py). Một lượt rồi thoát:

  python3 gop_y_224.py [--dry-run]

Đọc SiteSetting `content-note:english-idioms:*`; chỉ ghi đúng một việc: đặt done=true cho góp ý đang mở mà 232 đã làm xong.
"""
import datetime
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
PREFIX = "content-note:english-idioms:"
SENT = os.path.join(HERE, "da-gui-gop-y.json")
OWNER = "Phạm Xuân Lâm"       # lời chê của chính thầy đi thẳng, không chờ soát (18/12/2026)
ITEM = re.compile(r"bai\d{3}[a-f]:(?:frame-(?:den|F|T|P)|clip-[1-4])")
SRC = re.compile(r"-([0-9a-f]{10})\.(?:jpg|mp4)$")


def psql(sql):
    r = subprocess.run(["docker", "exec", "-i", os.environ.get("PG_CONTAINER", "feedbackme-postgres-1"),
                        "psql", "-U", "feedbackme", "-d", "feedbackme", "-At", "-v", "ON_ERROR_STOP=1"],
                       input=sql.encode(), capture_output=True, check=True, timeout=120)
    return r.stdout.decode()


def notes_of(rows):
    for row in rows:
        try:
            yield row["key"][len(PREFIX):], json.loads(row["value"])
        except (ValueError, KeyError, TypeError):
            continue


def to_send(rows, sent):
    """Góp ý chưa gửi mà 232 cần biết: chê còn mở đã được soát, và đạt (để không vẽ đè). Cũ trước."""
    out = []
    for uid, n in notes_of(rows):
        text, src = str(n.get("text", "")), SRC.search(str(n.get("src", "")))
        # Người chấm có lúc chê sai (13/12): lời chê nằm chờ đến khi được soát («verified»); lời đạt đi ngay để khoá ảnh.
        trusted = n.get("verified") is True or n.get("author") == OWNER
        wanted = text.startswith("[Đạt]") or (text.startswith("[Không đạt]") and not n.get("done") and trusted)
        if uid in sent or not wanted or not src or not ITEM.fullmatch(str(n.get("item", ""))):
            continue
        out.append({"note": uid, "item": n["item"], "hash": src.group(1), "text": text[:1200], "at": str(n.get("createdAt", ""))})
    return sorted(out, key=lambda n: n["at"])


def job_of(n):
    return {"kind": "idiom-review", "label": f"Idioms góp ý · {n['item']}"[:120], "group": "idiom-review", "group_label": "English Idioms: góp ý duyệt",
            "media": "image", "params": n, "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"idiom-review:{n['note']}"}


def close_sql(uid, now=None):
    if not re.fullmatch(r"[0-9a-f-]{36}", uid):
        raise ValueError("mã góp ý lạ")
    now = now or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    patch = json.dumps({"done": True, "doneBy": "máy vẽ lại", "doneAt": now}, ensure_ascii=False)
    return (f'UPDATE "SiteSetting" SET value = (value::jsonb || \'{patch}\'::jsonb)::text '
            f"WHERE key = '{PREFIX}{uid}' AND value::jsonb->>'done' = 'false';")


def finished(jobs, open_ids):
    """Việc `idiom-review-done` 232 gửi: (góp ý còn mở cần đóng, việc cần huỷ cho khỏi nằm hàng)."""
    notes = [(j.get("params") or {}).get("note") for j in jobs]
    return [n for n in dict.fromkeys(notes) if n in open_ids], [j["id"] for j in jobs]


def main(argv):
    from vidgen import call
    rows = json.loads(psql("SELECT coalesce(json_agg(json_build_object('key', key, 'value', value)), '[]') "
                           f"FROM \"SiteSetting\" WHERE key LIKE '{PREFIX}%';") or "[]")
    sent = {}
    if os.path.exists(SENT):
        with open(SENT, encoding="utf-8") as f:
            sent = json.load(f)
    new = to_send(rows, sent)
    reports = call("GET", "/jobs?state=queued&group=idiom-review-done&limit=500").get("jobs", [])
    close, seen = finished(reports, {uid for uid, n in notes_of(rows) if not n.get("done")})
    if "--dry-run" in argv:
        print("sẽ gửi", [n["item"] for n in new][:20], "| sẽ đóng", len(close)); return 0
    for start in range(0, len(new), 50):
        batch = new[start:start + 50]
        call("POST", "/jobs", {"jobs": [job_of(n) for n in batch]})
        sent.update({n["note"]: n["at"] for n in batch})
        with open(SENT + ".tmp", "w", encoding="utf-8") as f:
            json.dump(sent, f, indent=1)
        os.replace(SENT + ".tmp", SENT)
    for uid in close:
        psql(close_sql(uid))
    for job in seen[:40]:                                          # đóng xong mới huỷ; huỷ không được thì lượt sau huỷ tiếp
        call("DELETE", f"/jobs/{job}")
    if new or close:
        print(datetime.datetime.now().strftime("%m-%d %H:%M"), "gửi", len(new), "góp ý, đóng", len(close), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
