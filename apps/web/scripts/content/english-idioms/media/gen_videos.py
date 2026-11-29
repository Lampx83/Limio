"""Video giải thích cho từng bài, QUA VIDGEN (POST /videos, kind=explainer), mỗi bài một phong cách khác nhau.

  python3 gen_videos.py --lessons 2,3,4              # thử vài bài (bài 1–50: lấy từ build.load_lessons)
  python3 gen_videos.py --from 51 --to 250 [--src ../qwen/numbered.json]
  python3 gen_videos.py --collect                     # tải video đã xong về out/vNNN.mp4

Phong cách xoay vòng theo số bài: look motion (36 kiểu `style` × 5 `cinema`) xen kiểu classic, giọng neu/dry luân phiên,
thứ tự được xáo cố định (seed) để hai bài liền nhau không giống nhau. Trạng thái: vstate.json (chạy lại tiếp được, có external_id).
"""
import json, os, random, sys, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vidgen import call
OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
VS_F = os.path.join(HERE, "vstate.json")
vs = json.load(open(VS_F)) if os.path.exists(VS_F) else {}
def vsave(): json.dump(vs, open(VS_F, "w"), ensure_ascii=False, indent=1)

STYLES = ["glass","neon","cyber","aurora","cosmic","luxe","noir","vapor","midnight","holo","ember","ocean","blueprint","clean",
          "pastel","paper","brutal","bold","editorial","mint","sunrise","memphis","kids","sakura","forest","chalk","amber","ice",
          "popart","soft","frost","studio","corporate","mono","bokeh"]
CINEMAS = ["cinematic", "film", "noir", "neon", "clean"]

def plan_for(n):
    rng = random.Random(7000 + n)
    order = STYLES[:]; random.Random(99).shuffle(order)
    style = order[(n * 11) % len(order)]              # 11 nguyên tố cùng nhau với 35: 35 bài liền không trùng kiểu
    look = "classic" if n % 6 == 0 else "motion"
    return dict(look=look, style=("" if look == "classic" else style), cinema=("" if look == "classic" else CINEMAS[(n * 3) % 5]),
                voice=("neu" if n % 2 else "dry"), seconds=rng.choice([60, 75, 90]))

def lesson_source(les):
    lines = [f"Bài {les['n']}: {les['topic']} — {les['vi']}", les["hook"], ""]
    for it in les["idioms"]:
        lines.append(f"- {it['i']}: {it['v']} ({it['m']}). Ví dụ: {it['e'][0][0]} — {it['e'][0][1]}")
    return "\n".join(lines)

def submit(n, les):
    key = f"{n:03d}"
    if key in vs and vs[key].get("id"): return
    p = plan_for(n)
    body = {"kind": "explainer", "name": f"English Idioms - Bài {n} {les['topic']}",
            "brief": f"Giới thiệu {len(les['idioms'])} thành ngữ tiếng Anh chủ đề {les['topic']} cho người Việt tự học: " + ", ".join(i["i"] for i in les["idioms"]),
            "source": lesson_source(les), "format": "long", "layout": "long", "quality": "1080", "lang": "vi",
            "voice": p["voice"], "seconds": p["seconds"], "look": p["look"], "external_id": f"english-idioms-{key}-{p['style'] or p['look']}"}
    if p["look"] == "motion": body["style"] = p["style"]; body["cinema"] = p["cinema"]
    try:
        r = call("POST", "/videos", body)
    except urllib.error.HTTPError as e:
        msg = e.read().decode()[:300]
        print("video", key, "bị từ chối:", e.code, msg, flush=True)
        return "wait" if "đang chờ hoặc đang làm" in msg else None
    vs[key] = {"id": r.get("id") or (r.get("video") or {}).get("id"), "plan": p, "topic": les["topic"]}; vsave()
    print("gửi video", key, les["topic"], p, flush=True)

def collect():
    lst = call("GET", "/videos?limit=500").get("videos", []); by = {v["id"]: v for v in lst}
    for key, s in vs.items():
        if s.get("file") or not s.get("id"): continue
        v = by.get(s["id"])
        if not v: continue
        if v["status"] == "done":
            open(os.path.join(OUT, f"v{key}.mp4"), "wb").write(call("GET", f"/videos/{s['id']}/video", raw=True)); s["file"] = f"v{key}.mp4"; vsave(); print("tải", key, flush=True)
        elif v["status"] in ("failed", "error"):
            s["err"] = v.get("error"); vsave(); print("lỗi", key, v.get("error"), flush=True)

if __name__ == "__main__":
    a = sys.argv
    if "--collect" in a: collect(); sys.exit()
    sys.path.insert(0, os.path.join(HERE, "..")); import build as B
    lessons = B.load_lessons()
    if "--src" in a or "--from" in a:
        src = json.load(open(a[a.index("--src") + 1] if "--src" in a else os.path.join(HERE, "..", "qwen", "numbered.json")))
        for k, v in src.items(): lessons[int(k)] = v["lesson"]
    if "--lessons" in a: ns = [int(x) for x in a[a.index("--lessons") + 1].split(",")]
    else: ns = [n for n in sorted(lessons) if int(a[a.index("--from") + 1]) <= n <= int(a[a.index("--to") + 1])]
    MAXQ = 4
    for n in ns:
        while True:
            lst = call("GET", "/videos?limit=500").get("videos", [])
            busy = sum(1 for v in lst if v["status"] not in ("done", "failed", "error") and (v.get("origin") or {}).get("system") == "limio-hsk")
            if busy < MAXQ: break
            collect(); time.sleep(60)
        while submit(n, lessons[n]) == "wait":
            time.sleep(90); collect()
        collect()
    while any(s.get("id") and not s.get("file") and not s.get("err") for s in vs.values()):
        collect(); time.sleep(60)
    print("XONG video")
