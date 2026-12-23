"""Nghe các clip rồi in một dòng JSON {tên tệp: [[chữ, đầu, cuối]]}. Chạy trong ảnh vidgen-lesson:2 trên 232 (auto_shorts.py gọi).
--goi-y=<tệp json {tên tệp: câu kịch bản}>: cho máy biết trước câu, chỉ dùng cho tiếng đọc từ chính câu đó."""
import json
import os
import sys

from faster_whisper import WhisperModel

model = WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=8, download_root="/hf/whisper", local_files_only=True)
hints = next((json.load(open(a[8:], encoding="utf-8")) for a in sys.argv[1:] if a.startswith("--goi-y=")), {})
out = {}
for path in (a for a in sys.argv[1:] if not a.startswith("--")):
    segments, _ = model.transcribe(path, language="en", word_timestamps=True, beam_size=5, condition_on_previous_text=False,
                                     initial_prompt=hints.get(os.path.basename(path)))
    out[os.path.basename(path)] = [[w.word.strip(), float(w.start), float(w.end)] for s in segments for w in s.words]
print(json.dumps(out, ensure_ascii=False))
