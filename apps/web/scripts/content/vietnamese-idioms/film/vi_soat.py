"""Soát khung và clip phim Vietnamese Idioms: phụ đề hay chữ vẽ chồng lên hình, người thừa tay chân là lỗi, sinh lại (thầy 07/12/2026).

Thầy 07/12 về clip English bai601a-c3: "bị 4 tay rồi". Khung và clip đều hỏi Qwen có ai thừa tay, bàn tay, chân không.

Thầy: "khi sinh video bằng LTX thì đừng cho phụ đề vào nhé, phụ đề nếu cần thì đưa vào sau" (clip English có phụ đề sai chính tả do LTX vẽ).
Lời nhắc clip không có chữ, câu thoại chỉ nằm ở phần lời nói; phụ đề nếu cần chỉ thêm ở bước ráp. Dịch vụ genai không nhận đề âm cho clip
(chỉ ảnh high/max), đề âm cố định NEG_CLIP của nó đã có subtitles, text, letters, watermark; nên phải soát sau khi sinh.
Cách soát theo english-idioms/film/soat.py: Qwen trên 232 nhìn 3 khung (giây 2; 4,5; 7). Chữ trên biển hiệu, áo, sách trong cảnh không tính.
Chạy trên 232 (cần ffmpeg, docker, ~/.config/qwen232/key.env).
"""
import base64, json, os, subprocess, urllib.request

AT = (2, 4.5, 7)
ASK_CLIP = ("Look carefully at this animation frame. Answer with JSON only: "
            '{"subtitle": <true only if a caption or subtitle is overlaid on the picture, as lines of text that belong to no object; '
            'text on signs, posters, buses, books or clothes is NOT a subtitle>, '
            '"signs": <true if there is text on signs, posters, vehicles, books or clothes>, '
            '"extra_limbs": <true if any person or animal has more than two arms, more than two hands, more than two legs, '
            'a duplicated or floating hand, or a hand with clearly more than five fingers; hands hidden or cut off by the frame are fine>, '
            '"people": <number of human characters in the main scene; ignore tiny passers-by far away in the street>, '
            '"dogs": <number of dogs>, '
            '"duplicate": <true if the same character appears twice, two figures with the same face, hair and clothes>}')


def parse(text):
    try: found = json.loads(text[text.index("{"):text.rindex("}") + 1])
    except ValueError: return {}
    return found if isinstance(found, dict) else {}


def subtitle_in(seen):
    """Có phụ đề chồng lên hình không. Máy soát không trả lời được thì ném lỗi, không coi là đạt."""
    if "subtitle" not in seen: raise RuntimeError("máy soát không trả lời được")
    return bool(seen["subtitle"])


def _jpeg(path, at=None):
    seek = ["-ss", str(at)] if at is not None else []
    return subprocess.run(["ffmpeg", "-v", "error", *seek, "-i", path, "-vf", "scale=1024:-2", "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-"],
                          capture_output=True, check=True, timeout=120).stdout


def look(jpeg, question=ASK_CLIP):
    key = next(l.split("=", 1)[1].strip() for l in open(os.path.expanduser("~/.config/qwen232/key.env")) if l.startswith("QWEN_KEY="))
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True, timeout=60).stdout.split()[0]
    body = {"model": "qwen3.5-35b-a3b-int4", "temperature": 0, "max_tokens": 300, "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()}},
                                                      {"type": "text", "text": question}]}]}
    request = urllib.request.Request(f"http://{ip}:8000/v1/chat/completions", data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=300) as r:
        return parse(json.loads(r.read())["choices"][0]["message"]["content"])


def judge(seen, expect=None):
    """expect = (số người, số chó) theo kịch bản cảnh; None thì không đếm (clip, chân dung)."""
    out = []
    if subtitle_in(seen): out.append("có chữ vẽ vào hình")
    if seen.get("extra_limbs"): out.append("thừa tay chân")
    if expect:
        if seen.get("duplicate"): out.append("một người vẽ hai lần")        # v02-k4 07/12: cảnh một Bống ra hai Bống
        for what, want in zip(("người", "chó"), expect):
            got = seen.get("people" if what == "người" else "dogs")
            if want is not None and isinstance(got, int) and got != want: out.append(f"sai số {what} ({got}, cần {want})")   # None: cảnh đông, không đếm
    return out


def problems_of(key, path, expect=None):
    """Danh sách lỗi của một khung (v01-k1) hay clip (v01-c1); rỗng là đạt. Clip xem 3 khung."""
    found = []
    for at in (AT if key[4:5] == "c" else (None,)):
        found += [p for p in judge(look(_jpeg(path, at)), expect) if p not in found]
    return found
