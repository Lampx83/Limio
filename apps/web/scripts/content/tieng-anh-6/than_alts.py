"""Câu so sánh 'A is ADJ-er than B' hoán đổi A và B vẫn đúng ngữ pháp (không có ngữ cảnh nào cho biết nghĩa) -> thêm làm thứ tự thay thế."""
import json, glob, os
DET = {"The", "This", "That", "These", "Those", "My", "Your"}
n = 0
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "lessons", "u*-p[23].json"))):
    r = json.load(open(f)); ch = False
    for e in r["data"]["exercises"]:
        for it in e["items"]:
            tk = it.get("tokens")
            if it["type"] != "order" or not tk or tk.count("than") != 1 or "is" not in tk: continue
            i, t = tk.index("is"), tk.index("than")
            if not (0 < i < t < len(tk) - 1): continue
            np1, mid, np2 = tk[:i], tk[i:t + 1], tk[t + 1:]
            if np1[0] not in DET: continue
            low = lambda w: w[0].lower() + w[1:] if w in DET else w
            alt = [np2[0][0].upper() + np2[0][1:]] + np2[1:] + mid + [low(np1[0])] + np1[1:]
            if alt != tk and alt not in it.setdefault("alts", []): it["alts"].append(alt); ch = True; n += 1; print(" ".join(tk), "→", " ".join(alt))
    if ch: json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
print(n)
