"""Gắn media đã sinh xong vào các bài (dev hoặc prod), chỉ những bài đã đủ 4 ảnh + 4 audio.

  python3 attach_batch.py --env dev [--from 51 --to 245] [--with-video] [--dry-run]
  (prod: mở đường hầm + đặt DATABASE_URL, S3_* trước, rồi --env prod — xem memory prod-script-gotchas)

Mỗi bài có thư mục attach-<env>/l<NNN>/ (bản sao tệp + plan.json + media-map.json) nên chạy lại không tải trùng.
Video bài N: out/v<NNN>.mp4 (nếu có và --with-video). Tiêu đề bài khớp tiền tố "Bài N ·".
"""
import json, os, shutil, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
a = sys.argv
env = a[a.index("--env") + 1]; lo = int(a[a.index("--from") + 1]) if "--from" in a else 1; hi = int(a[a.index("--to") + 1]) if "--to" in a else 249
withv = "--with-video" in a; dry = "--dry-run" in a
state = json.load(open(os.path.join(HERE, "state.json"))); vs = json.load(open(os.path.join(HERE, "vstate.json")))
nums = json.load(open(os.path.join(HERE, "combined.json")))  # 1–50 (bài gốc) + 51–249 (Qwen)
done = []
for n in range(lo, hi + 1):
    les = nums.get(str(n), {}).get("lesson")
    if not les: continue
    slugs = [f"l{n:03d}-{i}" for i in range(1, 5)]
    if not all(state.get(s, {}).get("image") for s in slugs): continue  # chỉ cần đủ 4 ảnh; audio gắn kèm nếu đã có
    d = os.path.join(HERE, f"attach-{env}", f"l{n:03d}"); os.makedirs(d, exist_ok=True)
    plan = []
    for i, (s, it) in enumerate(zip(slugs, les["idioms"]), 1):
        shutil.copyfile(os.path.join(HERE, "out", f"{s}.webp"), os.path.join(d, f"{s}.webp"))
        p = {"n": i, "image": f"{s}.webp", "alt": f"Minh hoạ: {it['i']}"}
        if state.get(s, {}).get("audio"):
            shutil.copyfile(os.path.join(HERE, "out", f"{s}.mp4"), os.path.join(d, f"{s}-a.mp4"))
            p["audio"] = f"{s}-a.mp4"
        plan.append(p)
    json.dump(plan, open(os.path.join(d, "plan.json"), "w"), ensure_ascii=False)
    cmd = ["pnpm", "exec", "tsx", "scripts/attach-idiom-media.ts", "--course", "english-idioms", "--lesson", f"Bài {n} ·", "--dir", d, "--plan", os.path.join(d, "plan.json")]
    vf = os.path.join(HERE, "out", f"v{n:03d}.mp4")
    if withv and os.path.exists(vf):
        shutil.copyfile(vf, os.path.join(d, "video.mp4")); cmd += ["--video", "video.mp4", "--video-title", f"Video: {les['topic']}"]
    if dry: cmd.append("--dry-run")
    r = subprocess.run(cmd, cwd=WEB, capture_output=True, text=True)
    ok = r.returncode == 0
    print(("✔" if ok else "✘"), "bài", n, les["topic"], "" if ok else (r.stderr or r.stdout)[-300:], flush=True)
    done.append(n)
print("đã xử lý", len(done), "bài")
