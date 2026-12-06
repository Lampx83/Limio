"""Bước 2 dựng tệp nhận diện tranh: chạy bộ biên dịch của mind-ar trong Chromium không giao diện.

    python3 compile.py <thư mục tranh có plan.json> <thư mục mind-ar (public/vendor/mind-ar-1.2.5)> <thư mục kết quả>

Chạy trên máy chủ, trong ảnh mcr.microsoft.com/playwright/python (chỉ cần Chromium trong ảnh và Python chuẩn, không cài
thêm gì, không cần mạng). Trang tự gửi kết quả về máy chủ nhỏ ở localhost. Kết quả: <lessonId>.mind mỗi bài.
"""
import json
import sys
import time
from pathlib import Path

from chrome import run_page

PAGE = """<!doctype html><meta charset="utf-8"><script type="module">
import { Compiler } from "/lib/mindar-image.prod.js";
const send = (name, body) => fetch("/result/" + name, { method: "POST", body });
const decode = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src.slice(0, 80))); i.src = src; });
// 480 px bề ngang đủ cho khung camera 640×480; tranh to hơn chỉ làm tệp .mind nặng thêm.
const load = async (f) => {
  const full = await decode("/files/" + f);
  const scale = Math.min(1, 480 / full.width);
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(full.width * scale), height: Math.round(full.height * scale) });
  canvas.getContext("2d").drawImage(full, 0, 0, canvas.width, canvas.height);
  return decode(canvas.toDataURL("image/png"));
};
try {
  const plan = await (await fetch("/files/plan.json")).json();
  for (const lesson of plan) {
    const compiler = new Compiler();
    await compiler.compileImageTargets(await Promise.all(lesson.targets.map((t) => load(t.file))), () => {});
    await send(lesson.lessonId + ".mind", await compiler.exportData());
  }
  await send("done", "");
} catch (e) { await send("error", String(e && e.stack || e)); }
</script>"""


def main():
    pictures, library, out = (Path(a).resolve() for a in sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    plan = {l["lessonId"] + ".mind": l for l in json.loads((pictures / "plan.json").read_text(encoding="utf-8"))}
    began = time.time()

    def save(name, body):
        (out / name).write_bytes(body)
        lesson = plan[name]
        print(f"{lesson['title']}: {len(lesson['targets'])} tranh, {len(body) // 1024} KB, tới giây {time.time() - began:.0f}", flush=True)

    run_page(PAGE, {"files": pictures, "lib": library}, save, timeout=3600)
    missing = [n for n in plan if not (out / n).exists()]
    if missing:
        sys.exit(f"thiếu {missing}")


if __name__ == "__main__":
    main()
