"""Qwen viết «Practice tip» (mẹo nhớ) cho thành ngữ còn thiếu trên bài web (thầy 09/12/2026: «rà soát lại, thiếu gì bổ sung hết»).

Chạy trên máy 232:
    python3 tips_gen.py <thư mục d của trang xem (~/idiom-film/xem/d)> <tệp ra tips-all.json>

Đọc các thành ngữ đã có nghĩa + ví dụ nhưng chưa có mẹo nhớ (thành phần `tip` ở trạng thái todo). Chạy tiếp được: tên đã có trong tệp ra thì bỏ qua.
Luật (kiểm bằng máy, sai thì hỏi lại tối đa 5 lần): tiếng Anh, 1–2 câu, 50–280 ký tự, không chữ ngoài La-tinh, không khẳng định nguồn gốc/lịch sử
(mẹo nhớ là mẹo, không phải chuyện nguồn gốc: không bịa), không chép nguyên câu nghĩa.
"""
import glob
import json
import os
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.expanduser("~/idiom-film/code-b/film"))
from book_gen import chat  # noqa: E402

SHOTS = [
    ("practice makes perfect", "Visualize a musician playing the same song daily until their fingers move without thinking, showing how repetition builds skill."),
    ("don't keep a dog and bark yourself", "Imagine paying a guard dog to bark, then you standing there barking too. It is a waste of money to do the work you already paid someone else to handle."),
    ("bide one's time", "Memory tip: 'bide' means 'stay' or 'wait'. Imagine a leopard stalking its prey."),
    ("the tide has turned", "How to remember: The tide rises, then suddenly falls. You can use: the tide turned / has turned / is turning."),
    ("sleep with one eye open", "Memory tip: Imagine one eye closed and one eye open to watch for danger."),
]
ORIGIN_WORDS = re.compile(r"\b(comes? from|originat|derived|etymolog|dates? back|first used|in the \d{2,4}s|century|according to legend|was coined)\b", re.I)


def problems(tip, meaning):
    out = []
    if not (50 <= len(tip) <= 280):
        out.append(f"length {len(tip)} must be 50-280 characters")
    if re.search(r"[^\x00-\x7f‘’“”—–…]", tip):
        out.append("use plain English letters only")
    if ORIGIN_WORDS.search(tip):
        out.append("do not state where the idiom comes from or any history; a memory tip is only a way to remember")
    if tip.lower().strip(" .") == meaning.lower().strip(" ."):
        out.append("do not just repeat the meaning")
    if tip.count("\n"):
        out.append("one paragraph only")
    return out


def make(name, meaning, examples):
    shots = "\n".join(f"- {n}: {t}" for n, t in SHOTS)
    base = (f"Write one short memory tip (a «Practice tip» box) for English learners about the idiom «{name}», meaning: {meaning}\n"
            f"Example sentences: {' | '.join(examples)}\n"
            "The tip is a mnemonic or a usage hint: a picture to imagine, a link between the words and the meaning, or how to use the idiom in a sentence. "
            "One or two sentences, simple words (A2-B1). Do NOT say where the idiom comes from and do NOT mention history. "
            f"Good examples of the style:\n{shots}\nAnswer with the tip text only.")
    prob = []
    for t in range(5):
        p = base if not prob else base + "\n\nYour previous tip had these problems, fix them:\n- " + "\n- ".join(prob)
        tip = chat(p, temperature=0.7 if t < 3 else 0.9, max_tokens=200).strip().strip('"').strip()
        tip = re.sub(r"\s+", " ", tip)
        prob = problems(tip, meaning)
        if not prob:
            return tip, []
    return None, prob


def main():
    d, out = sys.argv[1], sys.argv[2]
    done = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {}
    todo = []
    for f in sorted(glob.glob(os.path.join(d, "b[0-9][0-9].json"))):
        for l in json.load(open(f, encoding="utf-8"))["lessons"]:
            for i in l["idioms"]:
                c = {x["k"]: x for x in i["comps"]}
                if c["tip"]["st"] == "ok" or i["name"] in done:
                    continue
                m, ex = c["meaning"]["v"], c["examples"]["v"]
                if not m or not ex:
                    continue                      # chưa có chữ nền (Book 34–35 chưa nhập): làm ở bước nhập bài
                todo.append((i["name"], m, ex))
    print("cần viết", len(todo), flush=True)
    lock, fails = threading.Lock(), []

    def work(item):
        name, m, ex = item
        try:
            tip, prob = make(name, m, ex)
        except Exception as e:      # noqa: BLE001
            tip, prob = None, [str(e)[:80]]
        with lock:
            if tip:
                done[name] = tip
                json.dump(done, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            else:
                fails.append((name, prob))
            print(f"{len(done)} xong, {len(fails)} lỗi", flush=True)

    with ThreadPoolExecutor(6) as ex:
        list(ex.map(work, todo))
    for n, p in fails:
        print("KHÔNG QUA:", n, p)
    print(f"tổng {len(done)} mẹo → {out}")


if __name__ == "__main__":
    main()
