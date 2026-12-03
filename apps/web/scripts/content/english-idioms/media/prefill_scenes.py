"""Viết sẵn mô tả cảnh (đề ảnh) cho mọi thành ngữ chưa gửi, ghi ra scenes.json (không đụng state.json).

Để server chỉ cần gọi Vidgen, không cần Qwen. Chạy lại được: bỏ qua mục đã có.
"""
import json, os, sys, threading
from concurrent.futures import ThreadPoolExecutor, as_completed

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_media as g

OUT = os.path.join(HERE, "scenes.json")
scenes = json.load(open(OUT)) if os.path.exists(OUT) else {}
src = json.load(open(os.path.join(HERE, "combined.json")))
todo = []
for n, ix, it in g.want_items(src, 1, 249):
    slug = f"l{n:03d}-{ix}"
    s = g.state.get(slug, {})
    if slug in scenes or s.get("scene") or s.get("image") or s.get("image_id"):
        continue
    todo.append((slug, it))
print("cần viết", len(todo), flush=True)
lock = threading.Lock()


def one(x):
    slug, it = x
    return slug, g.scene_prompt(it["i"], it["m"])


fail = 0
with ThreadPoolExecutor(6) as ex:
    for k, f in enumerate(as_completed([ex.submit(one, x) for x in todo]), 1):
        try:
            slug, scene = f.result()
            with lock:
                scenes[slug] = scene
                json.dump(scenes, open(OUT, "w"), ensure_ascii=False, indent=1)
        except BaseException as e:
            fail += 1
            print("lỗi", type(e).__name__, str(e)[:80], flush=True)
        if k % 50 == 0:
            print(k, "/", len(todo), flush=True)
print("XONG", len(scenes), "mô tả, lỗi", fail)
