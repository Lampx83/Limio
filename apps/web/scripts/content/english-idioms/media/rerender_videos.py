"""Dựng lại video giải thích của khoá English Idioms (thầy Lâm 03/12/2026). Bản đầu có ba lỗi: một nửa số video dùng «giọng thử» (dry, chỉ là
tiếng ngân, không đọc lời), cảnh kết mang link bịa, một số cảnh là khung dòng lệnh. Bản mới: giọng NEU, kịch bản đã sửa bằng fix_script.py,
kèm phụ đề WebVTT (nút CC trong bài học).

  python3 rerender_videos.py --lessons 2,3        # vài bài
  python3 rerender_videos.py --from 2 --to 249    # chạy lại tiếp được (v2state.json)
Ra: out/w<NNN>.mp4 + out/w<NNN>.vtt (bản cũ out/v<NNN>.mp4 giữ nguyên).
"""
import json, os, re, sys, time, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from vidgen import call
from fix_script import fix
from gen_videos import plan_for, lesson_source
OUT = os.path.join(HERE, "out"); F = os.path.join(HERE, "v2state.json")
v2 = json.load(open(F)) if os.path.exists(F) else {}
old = json.load(open(os.path.join(HERE, "vstate.json")))
src = json.load(open(os.path.join(HERE, "combined.json")))
MAXQ = 4


def save():
    with open(F + ".tmp", "w") as f: json.dump(v2, f, ensure_ascii=False, indent=1)
    os.replace(F + ".tmp", F)


def err_text(e):
    return e.read().decode(errors="ignore")[:200] if isinstance(e, urllib.error.HTTPError) else str(e)[:200]


def submit(n):
    key, les, p = f"{n:03d}", src[str(n)]["lesson"], plan_for(n)
    body = {"kind": "explainer", "name": f"English Idioms - Bài {n} {les['topic']} (bản 2)",
            "brief": f"Giới thiệu {len(les['idioms'])} thành ngữ tiếng Anh chủ đề {les['topic']} cho người Việt tự học: " + ", ".join(i["i"] for i in les["idioms"]),
            "source": lesson_source({**les, "n": n}), "format": "long", "layout": "long", "quality": "1080", "lang": "vi", "voice": "neu",
            "seconds": p["seconds"], "look": p["look"], "review_first": True, "external_id": f"english-idioms-{key}-v2"}
    if p["look"] == "motion": body["style"] = p["style"]; body["cinema"] = p["cinema"]
    r = call("POST", "/videos", body)
    v2[key] = {"id": r.get("id") or (r.get("video") or {}).get("id"), "step": "script"}; save(); print("gửi", key, les["topic"], flush=True)


def approve(key, s):
    n = int(key); les = {**src[str(n)]["lesson"], "n": n}
    new = call("GET", f"/videos/{s['id']}/script")
    base = new
    if old.get(key, {}).get("file"):                      # giữ nguyên lời của bản đã có, chỉ sửa chỗ lỗi
        base = call("GET", f"/videos/{old[key]['id']}/script")
    call("PUT", f"/videos/{s['id']}/script", {"title": base.get("title") or new.get("title"), "scenes": fix(base["scenes"], les, classic=plan_for(n)["look"] == "classic")})
    call("POST", f"/videos/{s['id']}/render", {})
    s["step"] = "render"; save(); print("duyệt", key, flush=True)


def to_vtt(srt):
    return "WEBVTT\n\n" + re.sub(r"(\d\d:\d\d:\d\d),(\d\d\d)", r"\1.\2", srt.replace("\r", "").lstrip("﻿"))


def fetch(key, s):
    data = call("GET", f"/videos/{s['id']}/video", raw=True)
    srt = call("GET", f"/videos/{s['id']}/srt", raw=True).decode("utf-8")
    with open(os.path.join(OUT, f"w{key}.vtt"), "w", encoding="utf-8") as f: f.write(to_vtt(srt))
    with open(os.path.join(OUT, f"w{key}.part"), "wb") as f: f.write(data)
    os.replace(os.path.join(OUT, f"w{key}.part"), os.path.join(OUT, f"w{key}.mp4"))
    s.update(step="done", file=f"w{key}.mp4"); save(); print("tải", key, flush=True)


def step():
    """Đẩy mọi video đang làm đi một bước. Trả số video đang chờ hoặc đang làm trên Vidgen."""
    lst = {v["id"]: v for v in call("GET", "/videos?limit=500").get("videos", [])}
    busy = 0
    for key, s in sorted(v2.items()):
        if s.get("step") in ("done", "error"): continue
        v = lst.get(s["id"]) or call("GET", f"/videos/{s['id']}")
        st = v["status"]
        try:
            if st == "review" and s["step"] == "script": approve(key, s); busy += 1
            elif st == "done": fetch(key, s)
            elif st in ("failed", "error", "canceled"): s.update(step="error", err=v.get("error")); save(); print("lỗi", key, v.get("error"), flush=True)
            else: busy += 1
        except Exception as e:
            msg = err_text(e)
            if "đang chờ hoặc đang làm" in msg: busy += 1; continue          # Vidgen đủ 4 việc: đợi có chỗ, không tính là lỗi
            s["tries"] = s.get("tries", 0) + 1; print("bước lỗi", key, msg, flush=True)
            if s["tries"] >= 8: s.update(step="error", err="bước lỗi nhiều lần")
            save(); busy += 1
    return busy


if __name__ == "__main__":
    a = sys.argv
    if "--lessons" in a: ns = [int(x) for x in a[a.index("--lessons") + 1].split(",")]
    else: ns = list(range(int(a[a.index("--from") + 1]), int(a[a.index("--to") + 1]) + 1))
    todo = [n for n in ns if str(n) in src and f"{n:03d}" not in v2]
    while todo or any(s.get("step") not in ("done", "error") for s in v2.values()):
        try:
            busy = step()
            while todo and busy < MAXQ:
                submit(todo[0]); todo.pop(0); busy += 1
        except Exception as e:
            print("lượt lỗi:", err_text(e), flush=True); time.sleep(60)
        time.sleep(30)
    print("XONG", sum(1 for s in v2.values() if s.get("step") == "done"), "xong,", sum(1 for s in v2.values() if s.get("step") == "error"), "lỗi")
