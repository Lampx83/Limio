"""Nghe các clip rồi in một dòng JSON {tên tệp: [[chữ, đầu, cuối]]}. Chạy trong ảnh vidgen-lesson:2 trên 232 (auto_shorts.py gọi)."""
import json
import os
import sys

from faster_whisper import WhisperModel

model = WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=16, download_root="/hf/whisper", local_files_only=True)
out = {}
for path in sys.argv[1:]:
    segments, _ = model.transcribe(path, language="en", word_timestamps=True, beam_size=5, condition_on_previous_text=False)
    out[os.path.basename(path)] = [[w.word.strip(), float(w.start), float(w.end)] for s in segments for w in s.words]
print(json.dumps(out, ensure_ascii=False))
