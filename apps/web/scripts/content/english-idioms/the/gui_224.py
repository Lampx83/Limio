"""Cron trên 224: đọc chữ trên thẻ Book 1 từ bài học trên web; chữ đổi thì gửi sang 232 qua hàng đợi Vidgen (224 và 232 không gọi
được nhau). 232 nhận và vẽ lại thẻ (auto_cards.py). Cần lib/idiomCards.ts, lib/bookLinks.ts chép từ apps/web/src/lib.

    python3 gui_224.py
"""
import hashlib
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "media"))

KIND = "idiom-cards"
SENT = os.path.join(HERE, "da-gui.json")
INSIDE = "/app/apps/web/scripts/content/english-idioms"


def signature(card):
    return hashlib.md5(json.dumps(card, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def send(cards, before, call, now=None):
    """Gửi những thẻ có chữ khác lần gửi trước, mỗi thẻ một việc (Vidgen chỉ nhận params dưới 4096 ký tự). Trả {mã: dấu} đang ở 232."""
    after = {c["code"]: signature(c) for c in cards}
    changed = [c for c in cards if after[c["code"]] != before.get(c["code"])]
    if changed:
        now = int(time.time()) if now is None else now
        call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms flashcard · {c['name']}"[:120], "group": KIND,
                                         "group_label": "English Idioms: flashcard", "media": "image", "params": {"built": now, "card": c},
                                         "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"{KIND}:{c['code']}:{after[c['code']]}:{now}"}
                                        for c in changed]})
    return after


def read_cards():
    os.makedirs(os.path.join(ROOT, "media", "the"), exist_ok=True)
    live = os.path.join(ROOT, "media", "the", "b1-live.json")
    with open(os.path.join(HERE, "b1.sql"), "rb") as sql, open(live, "wb") as out:
        subprocess.run(["docker", "exec", "-i", "feedbackme-postgres-1", "psql", "-U", "feedbackme", "-d", "feedbackme", "-At"],
                       stdin=sql, stdout=out, check=True, timeout=120)
    mounts = [f"{ROOT}:{INSIDE}"] + [f"{HERE}/lib/{n}:/app/apps/web/src/lib/{n}:ro" for n in ("idiomCards.ts", "bookLinks.ts")]
    subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp",
                    *[x for m in mounts for x in ("-v", m)], "--entrypoint", "sh", "limio-idiom-media:2", "-c",
                    f"cd /app/apps/web && npx tsx {INSIDE}/the/cards-data.ts {INSIDE}/media/the/b1-live.json {INSIDE}/media/the/the.json"],
                   check=True, timeout=600, stdout=subprocess.DEVNULL)
    with open(os.path.join(ROOT, "media", "the", "the.json"), encoding="utf-8") as f:
        return json.load(f)


def main():
    from vidgen import call
    before = {}
    if os.path.exists(SENT):
        with open(SENT) as f:
            before = json.load(f)
    cards = read_cards()
    after = send(cards, before, call)
    if after != before:
        with open(SENT + ".tmp", "w") as f:
            json.dump(after, f, indent=1)
        os.replace(SENT + ".tmp", SENT)
        n = sum(1 for code, sig in after.items() if before.get(code) != sig)
        print(time.strftime("%m-%d %H:%M"), "đã gửi chữ của", n, "thẻ sang 232", flush=True)


if __name__ == "__main__":
    main()
