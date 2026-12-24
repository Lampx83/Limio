"""Gộp kết quả thu.py (nguồn đã đọc) và viet.py (hộp đã duyệt) thành hop-data.json cho them-hop.ts (chạy trên server 232):

  python3 xuat.py [đường dẫn ra]       # mặc định $NGUON_OUT/hop-data.json

Khoá là tên thành ngữ chữ thường, dấu nháy thẳng. Mỗi mục: {origin?: {kind,title,paragraphs,sources}, more?: {label,url}}.
Thành ngữ mà trang nguồn chưa tải được (còn `loi`) thì bỏ qua, không ghi như «không có»."""
import json, os, sys
import thu


def key(idiom):
    return idiom.lower().replace("’", "'").replace("‘", "'").strip()


def entry(cache, origin):
    """Mục cho một thành ngữ; None nếu lần tải còn lỗi (chưa biết trang có hay không)."""
    if cache.get("loi"): return None
    out = {}
    if origin: out["origin"] = {k: v for k, v in origin.items() if k != "tay"}      # `tay` (ngày sửa tay) chỉ để viet.py khỏi viết đè
    if cache.get("wikt"): out["more"] = {"label": f"Wiktionary: {cache['idiom']}", "url": cache["wikt"]["url"]}
    elif cache.get("pf"): out["more"] = {"label": f"The Phrase Finder: {cache['idiom']}", "url": cache["pf"]["url"]}
    return out


def main(argv):
    path = argv[0] if argv else os.path.join(thu.OUT, "hop-data.json")
    origins = json.load(open(os.path.join(thu.OUT, "nguon-goc.json")))
    data, skipped = {}, []
    for lesson, idiom, _ in thu.idioms():
        cp = thu.cache_path(idiom)
        if not os.path.exists(cp): skipped.append(idiom); continue
        e = entry(json.load(open(cp)), origins.get(idiom))
        if e is None: skipped.append(idiom); continue
        if e: data[key(idiom)] = e
    json.dump(data, open(path, "w"), ensure_ascii=False, indent=1, sort_keys=True)
    kinds = {}
    for e in data.values():
        k = (e.get("origin") or {}).get("kind", "chưa xác minh")
        kinds[k] = kinds.get(k, 0) + 1
    print(f"{len(data)} thành ngữ | {kinds} | bỏ qua (chưa tải được): {len(skipped)}")


if __name__ == "__main__":
    main(sys.argv[1:])
