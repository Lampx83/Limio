"""Gắn ảnh và audio phát âm vào bài của đề cương 6 cụm, theo mã thành ngữ (media sinh theo số bài cũ). Chạy trong container idiom-attach:

    python3 attach_new.py [--dry-run]

Đọc prod/manifest.json (bản đã nhập) và prod/state.json (mã bài thật, do apply-syllabus.ts ghi). Mục nào trong bài đã có ảnh hay audio từ khối cũ
thì không đụng. Bài nào gắn xong ghi vào attach/l<NNN>/done.json, nên chạy lặp được và chỉ làm phần mới sinh thêm.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WEB = ROOT.parents[2]
MEDIA = (ROOT / "media", ROOT / "media-moi")  # bộ cũ (bài 1–249) và bộ của 10 cụm mới


def media_key(idiom_id):
    old = re.fullmatch(r"l(\d+)-(\d)", idiom_id)
    if old:
        return f"l{int(old[1]):03d}-{old[2]}"
    k = int(idiom_id.split("-")[1]) - 1
    return f"l{901 + k // 4:03d}-{k % 4 + 1}"


def sections_of(body):
    return {int(m[1]): m[2] for m in re.finditer(r'<h3 id="muc-(\d)-[^"]*".*?</h3>(.*?)(?=<h3 |<h2 |$)', body, re.S)}


def is_full(body, idioms, done):
    """Bài đủ ảnh và tiếng (chưa phải bài hoàn chỉnh): cả sáu mục đều đã có (sẵn trong bài nhập hoặc đã gắn)."""
    sections = sections_of(body)
    return len(idioms) == 6 and all(
        f"<{tag}" in sections.get(k, "") or f"{media_key(idiom['id'])}:{kind}" in done
        for k, idiom in enumerate(idioms, 1)
        for tag, kind in (("img", "image"), ("audio", "audio"))
    )


def plan_for(body, idioms, media):
    """Việc cần gắn cho một bài: mục thiếu ảnh/audio mà tệp đã sinh xong."""
    sections = sections_of(body)
    plan = []
    for k, idiom in enumerate(idioms, 1):
        key = media_key(idiom["id"])
        have, made = sections.get(k, ""), media.get(key, {})
        op = {"n": k, "key": key}
        if "<img" not in have and made.get("image"):
            op.update(image=f"{key}.webp", alt=idiom["i"])
        if "<audio" not in have and made.get("audio"):
            op["audio"] = f"{key}-a.mp4"
        if len(op) > 2:
            plan.append(op)
    return plan


def generated():
    """{mã media: {"image": thư mục chứa, "audio": thư mục chứa}}"""
    out = {}
    for folder in MEDIA:
        for name in ("state.json", "astate.json"):
            path = folder / name
            for key, s in (json.loads(path.read_text()) if path.exists() else {}).items():
                for kind in ("image", "audio"):
                    if s.get(kind):
                        out.setdefault(key, {})[kind] = folder / "out" / s[kind]
    return out


def old_urls(key):
    """Tệp này đã tải lên cho bài cũ thì dùng lại địa chỉ, không tải lần nữa."""
    path = ROOT / "media" / "attach-prod" / key.split("-")[0] / "media-map.json"
    urls = json.loads(path.read_text()) if path.exists() else {}
    return {name: url for name, url in urls.items() if name in (f"{key}.webp", f"{key}-a.mp4")}


def main(dry):
    manifest = json.loads((HERE / "prod" / "manifest.json").read_text())
    state = json.loads((HERE / "prod" / "state.json").read_text())
    syllabus = {l["n"]: l for l in json.loads((HERE / "syllabus.json").read_text())["lessons"]}
    media = generated()
    counts = {"gắn": 0, "lỗi": 0, "ảnh": 0, "audio": 0}
    full = []
    for mi, module in enumerate(manifest["modules"]):
        for li, lesson in enumerate(module["lessons"]):
            found = re.match(r"Lesson (\d+) ·", lesson["title"])
            lesson_id = state["lessons"].get(f"{mi}/{li}")
            if not found or not lesson_id:
                continue
            n = int(found[1])
            folder = HERE / "attach" / f"l{n:03d}"
            done_path = folder / "done.json"
            done = json.loads(done_path.read_text()) if done_path.exists() else []
            body = lesson["contents"][1]
            plan = plan_for(body, syllabus[n]["idioms"], media)
            plan = [op for op in plan if any(op.get(k) and f"{op['key']}:{k}" not in done for k in ("image", "audio"))]
            if plan:
                folder.mkdir(parents=True, exist_ok=True)
                map_path = folder / "media-map.json"
                urls = json.loads(map_path.read_text()) if map_path.exists() else {}
                for op in plan:
                    urls = {**old_urls(op["key"]), **urls}
                    for kind in ("image", "audio"):
                        if op.get(kind):
                            shutil.copyfile(media[op["key"]][kind], folder / op[kind])
                map_path.write_text(json.dumps(urls, indent=1))
                (folder / "plan.json").write_text(json.dumps([{k: v for k, v in op.items() if k != "key"} for op in plan], ensure_ascii=False))
                cmd = ["pnpm", "exec", "tsx", "scripts/attach-idiom-media.ts", "--course", "english-idioms", "--lesson-id", lesson_id,
                       "--dir", str(folder), "--plan", str(folder / "plan.json")] + (["--dry-run"] if dry else [])
                run = subprocess.run(cmd, cwd=WEB, capture_output=True, text=True)
                if run.returncode:
                    counts["lỗi"] += 1
                    print("✘", lesson["title"], (run.stderr or run.stdout)[-300:], flush=True)
                    continue
                counts["gắn"] += 1
                print("✔", lesson["title"], len(plan), "mục", flush=True)
                if not dry:
                    done += [f"{op['key']}:{k}" for op in plan for k in ("image", "audio") if op.get(k)]
                    done_path.write_text(json.dumps(done))
            sections = re.split(r"(?=<h3 )", body.split('id="muc-on-nhanh"')[0])[1:]
            for k, idiom in enumerate(syllabus[n]["idioms"], 1):
                key = media_key(idiom["id"])
                counts["ảnh"] += "<img" in sections[k - 1] or f"{key}:image" in done
                counts["audio"] += "<audio" in sections[k - 1] or f"{key}:audio" in done
            if is_full(body, syllabus[n]["idioms"], done):
                full.append({"n": n, "id": lesson_id, "title": lesson["title"]})
    print(f"lượt này gắn {counts['gắn']} bài, lỗi {counts['lỗi']} · mục có ảnh {counts['ảnh']}/996, có audio {counts['audio']}/996 · bài đủ {len(full)}", flush=True)
    if not dry:
        (HERE / "attach").mkdir(exist_ok=True)
        (HERE / "attach" / "summary.json").write_text(json.dumps({**counts, "đủ": sorted(full, key=lambda x: x["n"]), "updated": int(time.time())}, ensure_ascii=False))
    return counts


def fill_card_audio(dry):
    """Thẻ flashcard tạo trước khi có tiếng: sau mỗi lượt gắn, lấy audio trong bài đưa sang thẻ."""
    cmd = ["pnpm", "exec", "tsx", "scripts/content/english-idioms/syllabus/fill-card-audio.ts"] + (["--dry-run"] if dry else [])
    run = subprocess.run(cmd, cwd=WEB, capture_output=True, text=True)
    print((run.stdout if run.returncode == 0 else "✘ thẻ từ: " + (run.stderr or run.stdout)[-300:]).strip().splitlines()[-1], flush=True)
    return run.returncode


if __name__ == "__main__":
    result = main("--dry-run" in sys.argv)
    failed = fill_card_audio("--dry-run" in sys.argv)
    sys.exit(1 if result["lỗi"] or failed else 0)
