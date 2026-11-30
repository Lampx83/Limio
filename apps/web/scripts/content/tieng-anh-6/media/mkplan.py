"""Ghi plan.json + sao chép media đã xong vào attach-<env>/ rồi gọi attach-lesson-media.ts.  python3 mkplan.py --env dev --lesson 1-gs --title "Unit 1 · Mở đầu" [--dry-run]"""
import json, os, shutil, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
a = sys.argv; env = a[a.index("--env") + 1]; les = a[a.index("--lesson") + 1]; title = a[a.index("--title") + 1]
src = os.path.join(HERE, "out", les); d = os.path.join(HERE, f"attach-{env}"); os.makedirs(d, exist_ok=True)
un, kind = les.split("-"); data = json.load(open(os.path.join(HERE, "..", "lessons", f"u{int(un):02d}-{kind}.json")))["data"]
plan = []
def cp(f):
    if os.path.exists(os.path.join(src, f)): shutil.copyfile(os.path.join(src, f), os.path.join(d, f)); return f
if cp("dialogue.mp4"): plan.append({"anchor": "muc-hoi-thoai", "audio": "dialogue.mp4"})
for i, k in enumerate(data["key"], 1):
    op = {"anchor": f"muc-{i}-"}
    if cp(f"img{i}.webp"): op.update(image=f"img{i}.webp", alt=f"Minh hoạ: {k['w']}")
    if cp(f"k{i}.mp4"): op["audio"] = f"k{i}.mp4"
    plan.append(op)
json.dump(plan, open(os.path.join(d, "plan.json"), "w"), ensure_ascii=False)
cmd = ["pnpm", "exec", "tsx", "scripts/attach-lesson-media.ts", "--course", "tieng-anh-6-tap-1", "--lesson", title, "--dir", d, "--plan", os.path.join(d, "plan.json")]
if cp("video.mp4"): cmd += ["--video", "video.mp4", "--video-title", "Video giới thiệu bài"]
if "--dry-run" in a: cmd.append("--dry-run")
r = subprocess.run(cmd, cwd=WEB); sys.exit(r.returncode)
