"""Bước 3: thử tệp nhận diện bằng đúng mã của trang AR, với «camera giả» là một khung vẽ đặt tranh nghiêng trên mặt bàn.

    python3 verify.py <tranh có plan.json> <thư mục public của web> <thư mục .mind> <thư mục có engine.js>

engine.js đóng gói từ src/components/ar/engine.ts (xem docs/tieu-chi/ar-sach.md). Với mỗi tranh: bộ nhận diện phải báo
đúng số thứ tự, và bốn góc nó trả về phải sát chỗ tranh thật sự được vẽ. Thêm một lượt đối chứng: tranh của bài khác
không được nhận nhầm.
"""
import json
import sys
from pathlib import Path

from chrome import run_page

PAGE = """<!doctype html><meta charset="utf-8"><video id="v" playsinline muted></video><canvas id="c" width="640" height="480"></canvas><script type="module">
import { startMindArEngine } from "/engine/engine.js";
const send = (name, body) => fetch("/result/" + name, { method: "POST", body });
const canvas = document.getElementById("c"), g = canvas.getContext("2d");
let WIDTH = 430;
const TILT = 7 * Math.PI / 180;
let picture = null;
setInterval(() => {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#8a7a66"; g.fillRect(0, 0, 640, 480);
  for (let i = 0; i < 640; i += 37) { g.fillStyle = i % 2 ? "#7d6e5c" : "#94836d"; g.fillRect(i, 0, 3, 480); }
  if (!picture) return;
  const h = WIDTH * picture.height / picture.width;
  g.translate(320, 240); g.rotate(TILT); g.drawImage(picture, -WIDTH / 2, -h / 2, WIDTH, h);
}, 40);
Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => canvas.captureStream(25) } });
const expected = () => {
  const h = WIDTH * picture.height / picture.width, c = Math.cos(TILT), s = Math.sin(TILT);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: 320 + c * x * WIDTH / 2 - s * y * h / 2, y: 240 + s * x * WIDTH / 2 + c * y * h / 2 }));
};
const decode = (f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(f)); i.src = "/files/" + f; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function trial(mind, file, want, wait, exact = true) {
  picture = await decode(file);
  WIDTH = picture.height > picture.width ? 340 : 430; // cả trang sách đứng: nhỏ lại cho vừa khung 640×480
  const video = document.getElementById("v");
  let hits = [];
  const began = performance.now();
  const engine = await startMindArEngine({ video, mind: "/mind/" + mind, onPose: (target, pose) => pose && hits.push({ target, pose, at: performance.now() - began }) });
  while (performance.now() - began < wait && hits.length < 12) await sleep(100);
  engine.stop();
  const last = hits.at(-1);
  const error = last && exact ? expected().reduce((sum, p, i) => sum + Math.hypot(p.x - last.pose.quad[i].x, p.y - last.pose.quad[i].y), 0) / 4 : null;
  return { found: last ? last.target : null, want, error, seconds: hits.length ? hits[0].at / 1000 : null };
}
// Hai tranh khác thứ tự nhưng cùng thành ngữ (tranh sách = tranh trong bài) đều là đáp án đúng.
const norm = (x) => x.replace(/[’‘]/g, "'").toLowerCase();
const same = (lesson, t, i, r) => (r.found !== null && norm(lesson.targets[r.found].term) === norm(t.term) ? { ...r, found: i } : r);
try {
  const plan = await (await fetch("/files/plan.json")).json();
  for (const [n, lesson] of plan.entries()) {
    for (const [i, t] of lesson.targets.entries()) {
      const r = same(lesson, t, i, await trial(lesson.lessonId + ".mind", t.file, i, 25000));
      await send("row", JSON.stringify({ lesson: lesson.title, term: t.term, ...r }));
      if (t.page) {
        const q = same(lesson, t, i, await trial(lesson.lessonId + ".mind", t.page, i, 25000, false));
        await send("row", JSON.stringify({ lesson: lesson.title, term: t.term + " (cả trang sách)", page: true, ...q }));
      }
    }
    const other = plan[(n + 1) % plan.length];
    const r = await trial(lesson.lessonId + ".mind", other.targets[0].file, null, 8000);
    await send("row", JSON.stringify({ lesson: lesson.title, term: "đối chứng: " + other.targets[0].term, ...r }));
  }
  await send("done", "");
} catch (e) { await send("error", String(e && e.stack || e)); }
</script>"""


def main():
    pictures, public, minds, engine = (Path(a).resolve() for a in sys.argv[1:5])
    rows = []

    def show(_name, body):
        r = json.loads(body)
        rows.append(r)
        ok = r["found"] == r["want"] and (r["want"] is None or r.get("page") or r["error"] < 15)
        where = "" if r["error"] is None else f" lệch {r['error']:.1f} px sau {r['seconds']:.1f}s"
        print(("đạt " if ok else "HỎNG ") + f"{r['lesson'][:8]} | {r['term']} | báo {r['found']} cần {r['want']}{where}", flush=True)

    run_page(PAGE, {"files": pictures, "vendor": public / "vendor", "mind": minds, "engine": engine}, show, timeout=1500)
    real = [r for r in rows if r["want"] is not None]
    good = [r for r in real if r["found"] == r["want"] and (r.get("page") or r["error"] < 15)]
    false = [r for r in rows if r["want"] is None and r["found"] is not None]
    print(f"nhận đúng {len(good)}/{len(real)} tranh; nhận nhầm tranh bài khác {len(false)}/{len(rows) - len(real)}")


if __name__ == "__main__":
    main()
