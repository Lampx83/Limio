"""Vá những chỗ còn lỗi bằng Qwen, từng mảnh nhỏ (không viết lại cả bài).

  python3 patch.py [--units 1,2] [--kinds vp,gr] [--jobs 3]

Với mỗi bài còn `unresolved`: tìm đúng cái nút (câu hỏi, lượt thoại, ví dụ…) chứa lỗi, nhờ Qwen viết lại
riêng nút đó (giữ nguyên dạng JSON), kiểm tra lại cả bài; nút nào sau 3 lần vẫn lỗi và nằm trong quiz/bài tập
thì bị bỏ (nếu số câu còn đủ). Chỉ ghi file khi số lỗi giảm.
"""
import copy, json, os, re, sys, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import gen
from gen import UNITS, KINDS, PKINDS, ask_json, VIETC

PATH_RE = re.compile(r"^((?:\.[A-Za-z_]+|\[\d+\])+): ")


def walk(node, path=()):
    """Mọi chuỗi trong cây: (đường dẫn, giá trị)."""
    if isinstance(node, dict):
        for k, v in node.items(): yield from walk(v, path + (k,))
    elif isinstance(node, list):
        for i, v in enumerate(node): yield from walk(v, path + (i,))
    elif isinstance(node, str):
        yield path, node


def get(d, path):
    for p in path: d = d[p]
    return d


def set_(d, path, val):
    for p in path[:-1]: d = d[p]
    d[path[-1]] = val


def parse_path(s):
    return tuple(int(i) if i else n for n, i in re.findall(r"\.([A-Za-z_]+)|\[(\d+)\]", s))


def node_for(d, path):
    """Nút nhỏ nhất đáng viết lại: bố của chuỗi nếu bố nhỏ (dict/list ≤ 12 phần tử), ngược lại chính chuỗi."""
    if len(path) >= 2:
        par = get(d, path[:-1])
        if isinstance(par, (dict, list)) and len(par) <= 12:
            # lên thêm một cấp nếu bố là cặp [en, vi] hoặc [trái, phải] trong danh sách câu
            if isinstance(par, list) and len(path) >= 3 and isinstance(get(d, path[:-2]), list) and len(get(d, path[:-2])) > 12:
                return path[:-1]
            return path[:-1]
    return path


def rewrite(u, kind, d, path, problem, bad_words):
    node = get(d, path)
    A = ", ".join(sorted(bad_words)) if bad_words else ""
    ctx = gen.prompt_for(u, kind).split("LESSON TYPE:")[0]
    p = f"""{ctx}
You are fixing ONE small piece of a lesson. Rewrite ONLY the JSON value below so that the problem disappears, keep its meaning, difficulty, language (English parts stay English, Vietnamese parts stay Vietnamese) and its exact JSON shape (same keys, same list lengths, same item type). If it is a quiz item, the answer key must still be correct and unambiguous.
Problem: {problem}
{('Forbidden words (do not use them or any form of them): ' + A) if A else ''}
Return ONLY JSON: {{"value": <the rewritten value>}}

VALUE:
{json.dumps(node, ensure_ascii=False)}"""
    out = ask_json(p, temperature=0.4, max_tokens=3000)
    return out["value"] if isinstance(out, dict) and "value" in out else None


def same_shape(a, b):
    if type(a) != type(b): return False
    if isinstance(a, dict): return set(a) == set(b) and all(same_shape(a[k], b[k]) for k in a)
    if isinstance(a, list): return len(a) == len(b) and all(same_shape(x, y) for x, y in zip(a, b)) if a and not isinstance(a[0], str) else (len(a) == len(b) if all(isinstance(x, str) for x in a) else True)
    return True


def targets(u, kind, d, probs):
    """[(đường dẫn nút, mô tả lỗi, từ cấm)]"""
    out = []
    A = gen.allowed_words(u)
    for p in probs:
        m = PATH_RE.match(p)
        if m:
            try:
                path = parse_path(m.group(1)); get(d, path)
            except Exception: continue
            out.append((node_for(d, path), p[m.end():], set()))
        elif p.startswith("words outside"):
            words = {w.strip().lower() for w in p.split("):")[1].split("| e.g.")[0].split(",")}
            for path, s in walk(d):
                if VIETC.search(s): continue
                toks = {t.group(0).lower() for t in gen.TOK.finditer(s)}
                hit = words & toks
                if hit and not (path and path[-1] in ("why", "vi", "intro", "explain", "tip", "use", "gist", "task")):
                    out.append((node_for(d, path), f"uses words outside the textbook vocabulary: {', '.join(sorted(hit))}. Use only allowed words.", hit))
        elif p.startswith("the example for"):
            w = re.search(r"'([^']+)'", p).group(1)
            for path, s in walk(d):
                if path and path[0] == "examples" and isinstance(get(d, path[:2]), dict) and get(d, path[:2]).get("w") == w:
                    out.append((path[:2], p, set())); break
    # bỏ trùng nút
    seen, res = set(), []
    for path, pr, bw in out:
        if path in seen: continue
        seen.add(path); res.append((path, pr, bw))
    return res


def patch_one(u, kind, f):
    r = json.load(open(f))
    if not r["unresolved"]: return
    d = copy.deepcopy(r["data"]); probs = list(r["unresolved"]); before = len(probs)
    for rnd in range(3):
        ts = targets(u, kind, d, probs)
        if not ts: break
        for path, prob, bw in ts:
            try: old = get(d, path)
            except Exception: continue
            try: new = rewrite(u, kind, d, path, prob, bw)
            except Exception as e: print(f"  ! {os.path.basename(f)} {path}: {str(e)[:60]}", flush=True); continue
            if new is None or not same_shape(old, new): continue
            set_(d, path, new)
        if kind in PKINDS: gen.tidy_practice(d)
        probs = gen.validate(u, kind, d)
        if r.get("note", "").startswith("quiz ít"): probs = [x for x in probs if not x.startswith("quiz needs")]
        if not probs: break
    if len(probs) < before:
        r["data"] = d; r["unresolved"] = probs; r["note"] = (r.get("note", "") + " | vá từng mảnh bằng Qwen").strip(" |")
        json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
    print(f"{os.path.basename(f)}: {before} -> {len(probs)} lỗi", ("— " + probs[0][:120]) if probs else "", flush=True)


if __name__ == "__main__":
    a = sys.argv
    units = [int(x) for x in a[a.index("--units") + 1].split(",")] if "--units" in a else [1, 2, 3, 4, 5, 6]
    kinds = a[a.index("--kinds") + 1].split(",") if "--kinds" in a else list(KINDS)
    jobs = int(a[a.index("--jobs") + 1]) if "--jobs" in a else 3
    todo = []
    for u in UNITS:
        if u["n"] not in units: continue
        for k in kinds:
            f = os.path.join(gen.OUT, f"u{u['n']:02d}-{k}.json")
            if os.path.exists(f): todo.append((u, k, f))
    with cf.ThreadPoolExecutor(jobs) as ex:
        list(ex.map(lambda t: patch_one(*t), todo))
