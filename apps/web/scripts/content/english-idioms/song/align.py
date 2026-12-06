"""Gióng lời bài hát với tệp nhạc: ra mốc thời gian từng chữ (cho karaoke).

Chạy trên 232, trong ảnh vidgen-lesson:2 (có faster_whisper, mô hình large-v3 chép sẵn, không cần mạng):
  docker run --rm --network none --user $(id -u):$(id -g) -e HOME=/tmp -e HF_HUB_OFFLINE=1 \
    -v ~/song:/song -v ~/vidgen-render/voiceclone/hf:/hf:ro --entrypoint python3 vidgen-lesson:2 \
    /song/code/align.py /song/in/leo-B.mp3 /song/code/lyrics-short.txt /song/out/leo-B.words.json

Whisper nghe lời hát (mốc từng chữ), rồi `sung_lines` ghép với lời gốc theo đúng những gì được hát (máy hát hay bỏ/lặp dòng).
"""
import difflib, json, re, sys


def norm(w):
    return re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'"))


def parse_lyrics(text):
    """[{section, lines:[[chữ...]]}] theo nhãn [Verse 1: Monday]…"""
    sections, cur = [], None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.fullmatch(r"\[(.+)\]", line)
        if m:
            cur = {"section": m.group(1), "lines": []}
            sections.append(cur)
        elif cur is not None:
            cur["lines"].append(line.split())
    return sections


def sung_lines(heard, sections):
    """Máy hát có thể bỏ dòng, lặp dòng hoặc đổi chữ. Karaoke phải theo ĐÚNG những gì được hát: đi dọc dòng chữ nghe được, mỗi lần chọn
    dòng lời gốc khớp nhất (ưu tiên dòng kế tiếp), nếu khớp ≥ 55% số chữ thì phát dòng đó (chữ hiển thị là lời gốc, mốc lấy từ chữ nghe được);
    chữ nghe được không khớp dòng nào thì bỏ. Trả ([{section, text, words:[{w,start,end}]}], tỉ lệ chữ hát khớp lời gốc)."""
    lines = [(si, li, ln) for si, s in enumerate(sections) for li, ln in enumerate(s["lines"])]
    norms = [[norm(w) for w in ln] for _, _, ln in lines]
    heard_n = [norm(h[0]) for h in heard]
    out, p, prev = [], 0, -1
    while p < len(heard):
        best = None
        for k, ln in enumerate(norms):
            win = heard_n[p:p + len(ln) + 3]
            m = difflib.SequenceMatcher(a=ln, b=win, autojunk=False)
            blocks = [b for b in m.get_matching_blocks() if b.size]
            hit = sum(b.size for b in blocks)
            if not hit or blocks[0].b > 2:                       # dòng phải bắt đầu gần chỗ đang đứng
                continue
            score = hit / len(ln) + (0.08 if k == prev + 1 else 0) + (0.04 if k == prev else 0)
            if best is None or score > best[0]:
                best = (score, k, blocks)
        if best is None or best[0] < 0.55:
            p += 1
            continue
        _, k, blocks = best
        si, li, ln = lines[k]
        known = {}
        for b in blocks:
            for j in range(b.size):
                known[b.a + j] = (heard[p + b.b + j][1], heard[p + b.b + j][2])
        idx = sorted(known)
        t0, t1 = known[idx[0]][0], known[idx[-1]][1]
        words = []
        for j, w in enumerate(ln):
            if j in known:
                st, en = known[j]
            else:                                                # chữ nghe sai: nội suy giữa hai chữ đã biết
                lo = max((i for i in idx if i < j), default=None)
                hi = min((i for i in idx if i > j), default=None)
                a = known[lo][1] if lo is not None else t0
                b = known[hi][0] if hi is not None else t1
                n = (hi if hi is not None else len(ln)) - (lo if lo is not None else -1)
                pos = j - (lo if lo is not None else -1)
                st, en = a + (b - a) * (pos - 1) / n, a + (b - a) * pos / n
            words.append({"w": w, "start": round(st, 3), "end": round(max(en, st + 0.1), 3), "heard": j in known})
        for i in range(1, len(words)):                           # mốc không lùi
            words[i]["start"] = max(words[i]["start"], words[i - 1]["start"] + 0.04)
            words[i]["end"] = max(words[i]["end"], words[i]["start"] + 0.1)
        out.append({"section": sections[si]["section"], "text": " ".join(ln), "words": words, "src": [si, li]})
        p += max(blocks[-1].b + blocks[-1].size, 1)
        prev = k
    heard_words = sum(w["heard"] for l in out for w in l["words"])
    return out, heard_words / max(1, len(heard))


def main(audio, lyrics, dest):
    from faster_whisper import WhisperModel
    model = WhisperModel("large-v3", device="cpu", compute_type="int8", download_root="/hf/whisper", local_files_only=True, cpu_threads=16)
    segments, _ = model.transcribe(audio, language="en", word_timestamps=True, vad_filter=False, condition_on_previous_text=False,
                                   initial_prompt="Song lyrics, sung clearly: Leo's first week, Rosie, Mr. Pike, Ms. Harper, Grandpa, idioms.")
    heard = [(w.word.strip(), w.start, w.end) for s in segments for w in (s.words or []) if w.word.strip()]
    lines, quality = sung_lines(heard, parse_lyrics(open(lyrics, encoding="utf-8").read()))
    json.dump({"audio": audio, "quality": round(quality, 3), "heard": " ".join(h[0] for h in heard), "raw": [[h[0], round(h[1], 3), round(h[2], 3)] for h in heard], "lines": lines},
              open(dest, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("nghe được", len(heard), "chữ,", len(lines), "dòng được hát, khớp lời gốc", f"{quality:.0%}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
