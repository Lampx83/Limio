"""Giữ giọng mỗi nhân vật giống nhau giữa các clip (thầy 10/12/2026).

LTX tự tạo giọng cho từng clip nên cùng một nhân vật mà mỗi clip nghe một khác. Ở đây giữ nguyên hình và nhịp nói, chỉ đổi chất giọng
của đoạn có lời sang một giọng mẫu cố định của nhân vật (CosyVoice2, đổi giọng nói-sang-nói). Không ghi đè clip gốc.

Chạy trên 232, CPU, không đụng GPU. Mọi thứ nằm ở thư mục làm việc W (mặc định ~/idiom-film/giong):

  python3 giong.py lap bai601a-c1 bai601a-c3 …   # trên máy: ai nói câu nào → W/ke-hoach.json, tách tiếng từng clip
  giong.py nghe   (ảnh vidgen-voiceclone-eval:1) # tìm đoạn có lời, đo giọng; nhân vật chưa có giọng mẫu thì chọn một lần
  giong.py doi    (ảnh cosyvoice-cpu:1)          # đổi giọng đoạn có lời, trộn lại vào tiếng gốc
  giong.py do     (ảnh vidgen-voiceclone-eval:1) # đo lại: giống giọng mẫu hơn không, còn nghe đúng câu không
  python3 giong.py ghep                          # trên máy: chép nguyên hình, thay tiếng → W/ra/<khoá>.mp4
  bash giong.sh <khoá> …                         # chạy cả năm chặng

Giọng mẫu W/mau/<nhân vật>.wav đã có thì giữ nguyên, để clip làm sau vẫn đúng giọng cũ.
"""
import difflib
import json
import os
import re
import subprocess
import sys

W = os.environ.get("GIONG_W", os.path.expanduser("~/idiom-film/giong"))
PAD_BEFORE, PAD_AFTER, FADE = 0.12, 0.18, 0.04
REF_SECONDS = (12.0, 20.0)


def p(*parts):
    path = os.path.join(W, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return path


def load(name, default=None):
    path = p(name)
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else default


def save(name, data):
    with open(p(name), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


def words(text):
    return re.findall(r"[a-z']+", text.lower().replace("’", "'"))


def speech_span(heard, line):
    """Đoạn có câu thoại trong những chữ Whisper nghe được [(chữ, bắt đầu, kết thúc)]: (bắt đầu, kết thúc, tỉ lệ chữ khớp)."""
    flat = [(w, a, b) for text, a, b in heard for w in words(text)]
    want = words(line)
    if not flat or not want:
        return None
    match = difflib.SequenceMatcher(a=[w for w, _, _ in flat], b=want, autojunk=False)
    blocks = [m for m in match.get_matching_blocks() if m.size]
    if not blocks:
        return None
    first, last = blocks[0].a, blocks[-1].a + blocks[-1].size - 1
    return flat[first][1], flat[last][2], sum(m.size for m in blocks) / len(want)


def voice_id(voice, series):
    """Mã nhân vật theo câu tả giọng. Book 1 tả giọng Anh, Book sau tả giọng Mỹ: cùng một người."""
    norm = lambda v: re.sub(r"\s+", " ", re.sub(r"\b(British|American)\b", "", v)).strip().lower()
    for c in series:
        if norm(c["voice"]) == norm(voice):
            return c["id"]
    return re.sub(r"[^a-z]+", "-", norm(voice)).strip("-")[:40]


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


# ———————————————— trên máy ————————————————

def lap(keys):
    code = os.environ.get("FILM_CODE", os.path.expanduser("~/idiom-film/code/film"))
    sys.path[:0] = [code]
    os.chdir(code)
    import lessons  # noqa: PLC0415
    sys.path.append(os.path.expanduser("~/idiom-film/code-b/film"))
    from series_cast import SERIES  # noqa: PLC0415
    out = os.environ.get("FILM_OUT", os.path.expanduser("~/idiom-film/out"))
    plan = []
    for key in keys:
        film, n = key.rsplit("-c", 1)
        shot = lessons.LESSON_FILMS[film]["shots"][int(n) - 1]
        clip = os.path.join(out, "clips", key + ".mp4")
        ffmpeg("-i", clip, "-vn", "-ac", "2", "-ar", "48000", p("tieng", key + ".wav"))
        ffmpeg("-i", clip, "-vn", "-ac", "1", "-ar", "16000", p("tieng", key + ".16k.wav"))
        plan.append(dict(key=key, who=voice_id(shot["voice"], SERIES), line=shot["en"], clip=clip))
    save("ke-hoach.json", plan)
    print("lập xong", len(plan), "clip:", sorted({x["who"] for x in plan}))


def ghep():
    for x in load("ke-hoach.json"):
        wav = p("doi", x["key"] + ".wav")
        if os.path.exists(wav):
            ffmpeg("-i", x["clip"], "-i", wav, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", p("ra", x["key"] + ".mp4"))
    print("ghép xong")


# ———————————————— trong docker ————————————————

def models():
    from faster_whisper import WhisperModel  # noqa: PLC0415
    from speechbrain.inference.speaker import EncoderClassifier  # noqa: PLC0415
    whisper = WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=12, download_root="/hf/whisper", local_files_only=True)
    ecapa = EncoderClassifier.from_hparams(source="/hf/ecapa", savedir="/tmp/ecapa")
    return whisper, ecapa


def listen(whisper, path):
    segments, _ = whisper.transcribe(path, language="en", word_timestamps=True, condition_on_previous_text=False)
    return [(w.word, w.start, w.end) for s in segments for w in s.words]


def embed(ecapa, audio):
    import torch  # noqa: PLC0415
    e = ecapa.encode_batch(torch.from_numpy(audio).float().unsqueeze(0)).squeeze()
    return (e / e.norm()).tolist()


def cos(a, b):
    return sum(x * y for x, y in zip(a, b))


def nghe():
    import numpy as np  # noqa: PLC0415
    import soundfile as sf  # noqa: PLC0415
    whisper, ecapa = models()
    got = {}
    for x in load("ke-hoach.json"):
        audio, sr = sf.read(p("tieng", x["key"] + ".16k.wav"), dtype="float32")
        span = speech_span(listen(whisper, p("tieng", x["key"] + ".16k.wav")), x["line"])
        if not span or span[2] < 0.5:
            print("bỏ", x["key"], "không nghe ra câu thoại", flush=True)
            continue
        start, end = max(0.0, span[0] - PAD_BEFORE), min(len(audio) / sr, span[1] + PAD_AFTER)
        cut = audio[int(start * sr):int(end * sr)]
        sf.write(p("doan", x["key"] + ".wav"), cut, sr)
        got[x["key"]] = dict(who=x["who"], start=start, end=end, match=span[2], emb=embed(ecapa, cut))
        print("nghe", x["key"], x["who"], f"{start:.2f}–{end:.2f}s khớp {span[2]:.0%}", flush=True)
    save("nghe.json", got)
    for who in sorted({v["who"] for v in got.values()}):
        ref = p("mau", who + ".wav")
        if os.path.exists(ref):
            continue
        pool = [(k, v) for k, v in got.items() if v["who"] == who and v["match"] >= 0.8 and v["end"] - v["start"] >= 1.0] or [(k, v) for k, v in got.items() if v["who"] == who]
        mean = np.mean([v["emb"] for _, v in pool], axis=0)
        pool.sort(key=lambda kv: -cos(kv[1]["emb"], mean))          # câu giống giọng chung nhất đứng trước
        parts, total = [], 0.0
        for k, v in pool:
            seconds = v["end"] - v["start"]
            if total >= REF_SECONDS[0] or total + seconds > REF_SECONDS[1]:
                continue
            cut, sr = sf.read(p("doan", k + ".wav"), dtype="float32")
            parts += [cut, np.zeros(int(0.15 * sr), dtype="float32")]
            total += seconds
        sf.write(ref, np.concatenate(parts), 16000)
        print("giọng mẫu", who, f"{total:.1f}s", flush=True)


def doi():
    import torch  # noqa: PLC0415
    import torchaudio  # noqa: PLC0415
    import soundfile as sf  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415
    from cosyvoice.cli.cosyvoice import CosyVoice2  # noqa: PLC0415
    torch.set_num_threads(16)
    cv = CosyVoice2("/work/pretrained/CosyVoice2-0.5B", load_jit=False, load_trt=False, fp16=False)
    for key, v in load("nghe.json").items():
        new = torch.cat([o["tts_speech"] for o in cv.inference_vc(p("doan", key + ".wav"), p("mau", v["who"] + ".wav"), stream=False)], dim=1)
        full, sr = sf.read(p("tieng", key + ".wav"), dtype="float32", always_2d=True)
        new = torchaudio.functional.resample(new, cv.sample_rate, sr).squeeze(0).numpy()
        a, b = int(v["start"] * sr), min(len(full), int(v["end"] * sr))
        piece = np.zeros(b - a, dtype="float32")
        piece[:min(len(new), b - a)] = new[:b - a]
        old = full[a:b]
        gain = np.sqrt(np.mean(old ** 2) + 1e-9) / np.sqrt(np.mean(piece ** 2) + 1e-9)
        piece *= float(np.clip(gain, 0.3, 3.0))
        n = min(int(FADE * sr), (b - a) // 2)
        weight = np.ones(b - a, dtype="float32")
        weight[:n] = np.linspace(0, 1, n)
        weight[len(weight) - n:] = np.linspace(1, 0, n)
        full[a:b] = old * (1 - weight[:, None]) + piece[:, None] * weight[:, None]
        sf.write(p("doi", key + ".wav"), np.clip(full, -1, 1), sr)
        print("đổi", key, v["who"], flush=True)


def do():
    import soundfile as sf  # noqa: PLC0415
    import torch  # noqa: PLC0415
    import torchaudio  # noqa: PLC0415
    whisper, ecapa = models()
    got, lines = load("nghe.json"), {x["key"]: x["line"] for x in load("ke-hoach.json")}
    rows, after = [], {}
    for key, v in got.items():
        full, sr = sf.read(p("doi", key + ".wav"), dtype="float32", always_2d=True)
        cut = torch.from_numpy(full[int(v["start"] * sr):int(v["end"] * sr)].mean(axis=1))
        cut = torchaudio.functional.resample(cut, sr, 16000).numpy()
        sf.write(p("doan-moi", key + ".wav"), cut, 16000)
        after[key] = embed(ecapa, cut)
        ref, _ = sf.read(p("mau", v["who"] + ".wav"), dtype="float32")
        ref_emb = embed(ecapa, ref)
        span = speech_span(listen(whisper, p("doan-moi", key + ".wav")), lines[key])
        rows.append(dict(key=key, who=v["who"], truoc=round(cos(v["emb"], ref_emb), 3), sau=round(cos(after[key], ref_emb), 3),
                         chu_truoc=round(v["match"], 2), chu_sau=round(span[2] if span else 0.0, 2)))
        print(rows[-1], flush=True)
    summary = {}
    for who in sorted({r["who"] for r in rows}):
        ks = [r["key"] for r in rows if r["who"] == who]
        pairs = [(a, b) for i, a in enumerate(ks) for b in ks[i + 1:]]
        mean = lambda xs: round(sum(xs) / len(xs), 3) if xs else None
        mine = [r for r in rows if r["who"] == who]
        summary[who] = dict(clip=len(ks), giong_nhau_truoc=mean([cos(got[a]["emb"], got[b]["emb"]) for a, b in pairs]),
                            giong_nhau_sau=mean([cos(after[a], after[b]) for a, b in pairs]),
                            dung_chu_truoc=mean([r["chu_truoc"] for r in mine]), dung_chu_sau=mean([r["chu_sau"] for r in mine]))
        print(who, summary[who], flush=True)
    save("do.json", dict(clips=rows, theo_nhan_vat=summary))


if __name__ == "__main__":
    step = sys.argv[1]
    if step == "lap":
        lap(sys.argv[2:])
    else:
        {"nghe": nghe, "doi": doi, "do": do, "ghep": ghep}[step]()
