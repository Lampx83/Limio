"""Thông tin kèm khi báo /jobs/<id>/done để trang Hàng đợi của Vidgen (0.173) hiện đúng: khổ hình, máy chạy, cách dựng.

  call("POST", f"/jobs/{id}/done", {"worker": W, "result": {"key": k, **meta(path, "232", "cpu-anh4")}})
Không đọc được khổ (tệp hỏng, thiếu ffprobe) thì chỉ ghi máy và cách dựng, không chặn việc báo xong.
"""
import json, subprocess


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", path],
                         capture_output=True, text=True, timeout=60).stdout
    s = (json.loads(out or "{}").get("streams") or [{}])[0]
    return s.get("width"), s.get("height")


def meta(path, machine, model, probe=probe):
    r = {"machine": machine, "model": model}
    try: w, h = probe(path)
    except Exception: w = h = None
    if w and h: r.update(width=int(w), height=int(h))
    return r
