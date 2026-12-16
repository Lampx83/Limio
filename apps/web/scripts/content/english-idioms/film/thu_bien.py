"""Thử ba cách tả nền cho cảnh hội chợ, xem cách nào bớt sinh biển chữ méo (13/12/2026).
P = lời dặn đang dùng (nhắc «signs») · Q = bỏ câu dặn · R = đổi nơi chốn thành bãi cỏ cạnh lều sọc, không nhắc «fair» hay «sign»."""
import json, os, random, re, sys, time, urllib.error
import books, doi_canh, kiem_de, worker

soat = worker.soat
D = os.path.expanduser("~/idiom-film/thu-bien"); KQ = f"{D}/ket-qua.json"
N, INFLIGHT, FAIR = 10, 6, "at the county fair"
R_PLACE = "on a grassy field beside plain striped tents and balloons"


def load():
    return json.load(open(KQ)) if os.path.exists(KQ) else {}


def keep(kq):
    with open(KQ + ".moi", "w") as f: json.dump(kq, f, ensure_ascii=False, indent=1)
    os.replace(KQ + ".moi", KQ)


def pool():
    keys = [f"{code}-{doi_canh.FRAMES[i]}" for _, d in sorted(books.load().items()) for code, f in d["films"].items()
            for i, s in enumerate(f["shots"]) if i != 2 and not s.get("ref") and s["img"].startswith(FAIR) and len(s["who"]) == 2]
    random.Random(1530).shuffle(keys)
    return keys[:N]


def prompt_of(key, kind):
    prompt, refs = worker.frame_parts(key)
    if kind in "QR": prompt = prompt.replace(f" {worker.PLAIN_SIGNS}", "")
    if kind == "R": prompt = prompt.replace(FAIR, R_PLACE)
    return prompt, refs


def writing(path):
    j = soat._jpeg(path)
    if soat.look(j, soat.ASK_GARBLE).get("garbled") is not True: return False
    return bool(re.search(r"[A-Za-z]{3}", str(soat.look(j, soat.ASK_ALL_WORDS).get("words") or "")))


def main():
    os.makedirs(D, exist_ok=True)
    kq, todo = load(), [(k, v) for k in pool() for v in "PQR"]
    random.Random(3).shuffle(todo)
    started = time.time()
    while time.time() - started < 4 * 3600:
        flying = [n for n, e in kq.items() if "garbled" not in e and "err" not in e]
        if flying:
            try: rows = {r["id"]: r for r in (worker.call("GET", "/images?ids=" + ",".join(kq[n]["img"] for n in flying)) or {}).get("items") or []}
            except OSError as e: print("hỏi ảnh lỗi", e, flush=True); rows = None
            for n in flying if rows is not None else []:
                r = rows.get(kq[n]["img"])
                if r is None or r.get("state") == "failed": kq[n]["err"] = (r or {}).get("error") or "mất ảnh"; keep(kq); continue
                if r.get("state") != "done": continue
                p = f"{D}/{n.replace('@', '-')}.png"
                try:
                    worker.to_png(worker.call("GET", f"/images/{kq[n]['img']}/file", raw=True), p)
                    kq[n]["garbled"] = writing(p)
                except (OSError, RuntimeError, ValueError) as e: print("lỗi", n, str(e)[:120], flush=True); continue
                keep(kq); print(n, "chữ méo" if kq[n]["garbled"] else "sạch", flush=True)
        busy = sum(1 for e in kq.values() if "garbled" not in e and "err" not in e)
        for key, kind in todo:
            n = f"{key}@{kind}"
            if busy >= INFLIGHT: break
            if n in kq: continue
            prompt, refs = prompt_of(key, kind)
            try: iid = worker.call("POST", "/images", {"prompt": prompt, "ratio": "hd", "count": 1, "reference": [worker.lib_id(r) for r in refs]})["ids"][0]
            except (urllib.error.HTTPError, OSError) as e: print("gửi lỗi", n, e, flush=True); break
            kq[n] = {"img": iid, "prompt": prompt}; keep(kq); busy += 1
        if all(f"{k}@{v}" in kq and ("garbled" in kq[f"{k}@{v}"] or "err" in kq[f"{k}@{v}"]) for k, v in todo): break
        time.sleep(20)
    for kind in "PQR":
        x = [e for n, e in kq.items() if n.endswith("@" + kind) and "garbled" in e]
        print(f"{kind}: {len(x)} ảnh | chữ méo {sum(e['garbled'] for e in x)}", flush=True)


if __name__ == "__main__":
    main()
