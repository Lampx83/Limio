"""Thử đối chứng ba kiểu đề trên cùng các khung chưa vẽ (13/12/2026, theo đề nghị của Vidgen).
A = đề đang lưu · B = đề do doi_canh viết lại (mỗi người một lần, một hành động chung) · C = B kèm câu chỉ người nào là ảnh mẫu nào.
  python3 thu_de.py chon     # chọn khung, viết đề B (Qwen)
  python3 thu_de.py ve       # gửi Vidgen, nhận ảnh, soát
Kết quả: ~/idiom-film/thu-de/{chon.json, ket-qua.json, <khung>-<A|B|C>.png}. Không đụng tới trạng thái phim."""
import collections, copy, json, os, random, sys, time, urllib.error
import books, doi_canh, kiem_de, worker

soat = worker.soat
D = os.path.expanduser("~/idiom-film/thu-de")
CHON, KQ = f"{D}/chon.json", f"{D}/ket-qua.json"
N, INFLIGHT = 40, 8


def load(path, default):
    return json.load(open(path)) if os.path.exists(path) else default


def keep(path, data):
    with open(path + ".moi", "w") as f: json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".moi", path)


def chon():
    pool = []
    for key, why in doi_canh.flagged():
        code, i = doi_canh.split(key)
        if i == 2 or worker.st.get(key, {}).get("file") or worker.st.get(key, {}).get("img") or not any("described twice" in w for w in why): continue
        path, data, film = doi_canh.find(code)
        cast = doi_canh.cast_of(film, i)
        if len(cast) != 2 or any(w in books.PETS for w in cast.values()) or doi_canh.held({"x": data}).get(key): continue
        if film["shots"][i].get("ref") and not os.path.exists(worker.path_of(f"{code}-{film['shots'][i]['ref']}")): continue
        pool.append(key)
    random.Random(1312).shuffle(pool)
    out = load(CHON, {})
    for key in pool:
        if len(out) >= N: break
        if key in out: continue
        code, i = doi_canh.split(key)
        path, data, film = doi_canh.find(code)
        new = copy.deepcopy(film)
        why = kiem_de.scene_problems(film["shots"][i]["img"], doi_canh.tags_of(film, i, data["outfits"]), i, doi_canh.children_of(film, i))
        try: ok = doi_canh.rewrite_shot(new, i, data["outfits"], why)
        except (RuntimeError, OSError, ValueError, KeyError) as e: print("lỗi Qwen", key, str(e)[:120], flush=True); continue
        if not ok: print("Qwen chưa viết đạt", key, flush=True); continue
        out[key] = {"A": film["shots"][i], "B": new["shots"][i], "head": new["heads"][i]}
        keep(CHON, out)
        print(len(out), key, "|", new["shots"][i]["img"], flush=True)
    print("chọn xong", len(out), "khung trong", len(pool), flush=True)


def prompt_of(key, kind, pick):
    code, i = doi_canh.split(key)
    shot = dict(worker.LESSON_FILMS[code]["shots"][i], img=pick["A" if kind == "A" else "B"]["img"])
    old = worker.LESSON_FILMS[code]["shots"][i]
    worker.LESSON_FILMS[code]["shots"][i] = shot
    try: prompt, refs = worker.frame_parts(key)
    finally: worker.LESSON_FILMS[code]["shots"][i] = old
    if kind == "C":
        _, data, film = doi_canh.find(code)
        tags = doi_canh.tags_of(film, i, data["outfits"])
        who = shot["who"]; first = 2 if shot.get("ref") else 1
        named = dict(zip(doi_canh.cast_of(film, i).values(), tags.values()))
        lines = [f"the person in reference picture {first + n} is {named[books.base(w)]}" for n, w in enumerate(who) if first + n <= len(refs) and books.base(w) in named]
        prompt += f" Cast: {'; '.join(lines)}. Each of them appears exactly once in the new picture."
    return prompt, refs


def ve():
    picks, kq = load(CHON, {}), load(KQ, {})
    todo = [(k, v) for k in picks for v in "ABC"]
    random.Random(7).shuffle(todo)
    started = time.time()
    while time.time() - started < 5 * 3600:
        flying = [n for n, e in kq.items() if e.get("img") and "problems" not in e and "err" not in e]
        if flying:
            try: rows = {r["id"]: r for r in (worker.call("GET", "/images?ids=" + ",".join(kq[n]["img"] for n in flying)) or {}).get("items") or []}
            except OSError as e: print("hỏi ảnh lỗi", e, flush=True); rows = None
            for n in flying if rows is not None else []:
                r = rows.get(kq[n]["img"])
                if r is None or r.get("state") == "failed": kq[n]["err"] = (r or {}).get("error") or "mất ảnh"; keep(KQ, kq); continue
                if r.get("state") != "done": continue
                key, kind = n.rsplit("@", 1); code, i = doi_canh.split(key); p = f"{D}/{key}-{kind}.png"
                try: worker.to_png(worker.call("GET", f"/images/{kq[n]['img']}/file", raw=True), p)
                except (OSError, RuntimeError) as e: print("tải lỗi", n, e, flush=True); continue
                old = worker.LESSON_FILMS[code]["shots"][i]
                worker.LESSON_FILMS[code]["shots"][i] = dict(old, img=picks[key]["A" if kind == "A" else "B"]["img"])
                try: kq[n]["problems"] = soat.inspect(key, p)
                except (OSError, RuntimeError, ValueError) as e: print("soát lỗi", n, str(e)[:120], flush=True); continue
                finally: worker.LESSON_FILMS[code]["shots"][i] = old
                keep(KQ, kq); print(n, "; ".join(kq[n]["problems"]) or "đạt", flush=True)
        busy = sum(1 for e in kq.values() if e.get("img") and "problems" not in e and "err" not in e)
        for key, kind in todo:
            n = f"{key}@{kind}"
            if busy >= INFLIGHT: break
            if n in kq: continue
            prompt, refs = prompt_of(key, kind, picks[key])
            try: iid = worker.call("POST", "/images", {"prompt": prompt, "ratio": "hd", "count": 1, "reference": [worker.lib_id(r) for r in refs]})["ids"][0]
            except (urllib.error.HTTPError, OSError) as e: print("gửi lỗi", n, e, flush=True); break
            kq[n] = {"img": iid, "prompt": prompt}; keep(KQ, kq); busy += 1
        if all(f"{k}@{v}" in kq and ("problems" in kq[f"{k}@{v}"] or "err" in kq[f"{k}@{v}"]) for k, v in todo): break
        time.sleep(20)
    for kind in "ABC":
        done = [e for n, e in kq.items() if n.endswith("@" + kind) and "problems" in e]
        extra = sum(1 for e in done if any(p.startswith("người: thấy") and int(p.split("thấy ")[1].split(",")[0]) > 2 for p in e["problems"]))
        print(f"{kind}: {len(done)} ảnh | thừa người {extra} | đạt lần đầu {sum(1 for e in done if not e['problems'])}", flush=True)


if __name__ == "__main__":
    os.makedirs(D, exist_ok=True)
    {"chon": chon, "ve": ve}[sys.argv[1]]()
