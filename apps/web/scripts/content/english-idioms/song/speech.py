"""Quét lời nói trong clip phim: ra {tên clip: [[bắt đầu, kết thúc], ...]} (giây) để bg_clips.py chỉ lấy đoạn KHÔNG có người nói làm nền bài hát.

Chạy trên 232 (CPU, không đụng GPU), trong ảnh vidgen-lesson:2 (có faster_whisper, mô hình large-v3 chép sẵn):
  docker run --rm --network none --user $(id -u):$(id -g) -e HOME=/tmp -e HF_HUB_OFFLINE=1 -v ~/song:/song -v ~/idiom-film:/film:ro \
    -v ~/vidgen-render/voiceclone/hf:/hf:ro --entrypoint python3 vidgen-lesson:2 /song/code/speech.py /film/out/clips /song/out/clip-speech.json
Chạy lại thì bỏ qua clip đã quét. Whisper nghe được chữ nào thì khoảng chữ đó là «có người nói» (nới 0,25 s hai đầu cho miệng mở, khép).
"""
import json, os, re, subprocess, sys, tempfile

PAD = 0.25


def spans(words):
    """Gộp các khoảng chữ liền nhau (hở < 0,5 s) thành khoảng nói, nới PAD hai đầu."""
    out = []
    for st, en in words:
        st, en = max(0.0, st - PAD), en + PAD
        if out and st - out[-1][1] < 0.5:
            out[-1][1] = max(out[-1][1], en)
        else:
            out.append([st, en])
    return [[round(a, 2), round(b, 2)] for a, b in out]


def main(clips, dest):
    from faster_whisper import WhisperModel
    model = WhisperModel("large-v3", device="cpu", compute_type="int8", download_root="/hf/whisper", local_files_only=True, cpu_threads=8)
    done = json.load(open(dest, encoding="utf-8")) if os.path.exists(dest) else {}
    names = sorted(f for f in os.listdir(clips) if re.fullmatch(r"bai60\d[a-f]-c\d\.mp4", f))
    for f in names:
        key = f[:-4]
        if key in done:
            continue
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, "a.wav")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(clips, f), "-vn", "-ac", "1", "-ar", "16000", wav], check=True)
            segs, _ = model.transcribe(wav, language="en", word_timestamps=True, vad_filter=False, condition_on_previous_text=False)
            words = [(w.start, w.end) for s in segs for w in (s.words or []) if w.word.strip()]
        done[key] = spans(words)
        json.dump(done, open(dest, "w", encoding="utf-8"), indent=0)
        print(key, done[key], flush=True)
    print("xong", len(done), "clip")


if __name__ == "__main__":
    main(*sys.argv[1:3])
