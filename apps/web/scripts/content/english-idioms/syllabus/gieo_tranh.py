"""Giao tranh đang vẽ của đợt thay thành ngữ cho máy tự gắn tranh (auto/tranh-tu-dong.sh), để tranh qua máy soát rồi mới vào bài.

  python3 gieo_tranh.py <patch.json> <bản xuất khoá.json> slots.json                     # trên máy soạn: mã cụm → <mã bài>-<mục>
  python3 gieo_tranh.py --gieo slots.json <thư mục media đợt thay> <thư mục tranh-tu-dong>  # trên 224, giữ khoá /tmp/idiom-tranh.lock

Chạy bước thứ hai sau khi đã dừng container gen_thay.py (nó cũng thu ảnh và xoá khỏi Vidgen).
"""
import json
import os
import re
import shutil
import sys
import time


def slots(patch, dump):
    lesson_of = {c["id"]: lesson["id"] for lesson in dump["lessons"] for c in lesson["contentItems"]}
    out = {}
    for block in patch["content"]:
        for part in re.split(r'(?=<h3 id="muc-\d+-)', block["html"]):
            head = re.match(r'<h3 id="muc-(\d+)-', part)
            sound = re.search(r"\{\{AUD:([\w-]+)\}\}", part)
            if head and sound:
                out[sound[1]] = f"{lesson_of[block['id']]}-{head[1]}"
    return out


def seed(auto, drawn, where):
    """Trạng thái mới của máy tự gắn tranh, kèm danh sách (tệp nguồn, tên mới) phải chép."""
    state, copies = dict(auto), []
    for entry, slot in where.items():
        state.pop(slot, None)                       # tranh cũ của mục này là tranh của cụm đã bỏ
        s = drawn.get(entry) or {}
        if not (s.get("image_id") or s.get("image")):
            continue
        state[slot] = {k: s[k] for k in ("image_id", "scene") if s.get(k)}
        if s.get("image"):
            state[slot]["image"] = f"{slot}.webp"
            copies.append((s["image"], f"{slot}.webp"))
    return state, copies


def main(argv):
    if argv[0] != "--gieo":
        patch, dump = (json.load(open(p, encoding="utf-8")) for p in argv[:2])
        found = slots(patch, dump)
        missing = [i for i in patch["replaced"] if i not in found]
        if missing:
            raise SystemExit(f"không thấy mục của: {', '.join(missing)}")
        with open(argv[2], "w", encoding="utf-8") as f:
            json.dump(found, f, indent=1)
        return print(f"{len(found)} mục")

    where_file, source, target = argv[1:4]
    state_file = os.path.join(target, "state.json")
    where = json.load(open(where_file))
    drawn = json.load(open(os.path.join(source, "state.json")))
    auto = json.load(open(state_file)) if os.path.exists(state_file) else {}
    stamp = int(time.time())
    if os.path.exists(state_file):
        shutil.copy(state_file, f"{state_file}.truoc-gieo-{stamp}")
    state, copies = seed(auto, drawn, where)
    for slot in where.values():                     # tệp tranh cũ của mục: đổi tên, không xoá
        old = os.path.join(target, f"{slot}.webp")
        if os.path.exists(old):
            os.replace(old, os.path.join(target, f"{slot}.cu-{stamp}.webp"))
    for name, new in copies:
        shutil.copy(os.path.join(source, name), os.path.join(target, new))
    with open(state_file + ".tmp", "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    os.replace(state_file + ".tmp", state_file)
    print(f"giao {sum(1 for s in where.values() if s in state)}/{len(where)} mục, trong đó đã vẽ xong {len(copies)}")


if __name__ == "__main__":
    main(sys.argv[1:])
