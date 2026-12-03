"""Sửa kịch bản video giải thích Vidgen cho khoá tiếng Anh (thầy Lâm 03/12/2026): bỏ khung mã/dòng lệnh, bỏ link bịa (example.com,
kênh YouTube không có), bỏ lời xin «đăng ký kênh»; cảnh kết dùng chung một mẫu trỏ về khoá học."""
import re
URL = "limio.vn/learn/english-idioms"
CODE = ("terminal", "code", "prompt")
SUBSCRIBE = re.compile(r"đăng ký (theo dõi )?kênh|subscribe|theo dõi kênh|kênh của (chúng|mình|tôi)", re.I)
CTA = {"type": "cta", "title": "Đến lượt *bạn*", "subtitle": "Đặt câu của bạn ngay trong bài học", "button": "Làm bài luyện tập", "url": URL,
       "narration": "Bạn đã nắm được bốn thành ngữ của bài này chưa? Hãy làm bài luyện tập ngay bên dưới và tự đặt một câu cho mỗi thành ngữ."}


def clean_narration(text):
    parts = re.split(r"(?<=[.!?])\s+", text or "")
    return " ".join(p for p in parts if not SUBSCRIBE.search(p)).strip()


def find_idiom(scene, lesson):
    hay = (scene.get("title", "") + " " + scene.get("narration", "")).lower().replace("*", "")
    hits = [it for it in lesson["idioms"] if it["i"].lower() in hay]
    return min(hits, key=lambda it: hay.index(it["i"].lower())) if hits else None


def replace_code(scene, lesson):
    it = find_idiom(scene, lesson) if scene["type"] != "code" else None
    base = {"narration": scene.get("narration", "")}
    if scene.get("transition"): base["transition"] = scene["transition"]
    if it:
        return {**base, "type": "chat", "title": f"Hỏi đáp: *{it['i']}*", "bot": "Gia sư Limio", "status": "đang trực tuyến", "placeholder": "Nhập câu hỏi…",
                "messages": [{"from": "user", "text": f"“{it['i']}” là gì?"}, {"from": "ai", "text": it["v"]},
                             {"from": "user", "text": "Cho mình một ví dụ?"}, {"from": "ai", "text": it["e"][0][0]}]}
    items = scene.get("items") or [it["e"][0][0] for it in lesson["idioms"]]
    return {**base, "type": "features", "title": scene.get("title") or "Câu ví dụ", "items": [str(x) for x in items][:5]}


# Video «classic» (video dài, bài số chia hết cho 6) không nhận cảnh `cta`: cảnh kết là `outro`.
OUTRO = {"type": "outro", "title": "Đến lượt bạn", "subtitle": "Làm bài luyện tập ngay trong bài học", "narration": CTA["narration"], "emoji": "zap"}


def fix(scenes, lesson, classic=False):
    out = []
    for s in scenes:
        if s.get("type") in ("cta", "outro"): continue
        s = replace_code(s, lesson) if s.get("type") in CODE else dict(s)
        for k in ("url", "broll", "bg", "bg_dim", "overlays"): s.pop(k, None)     # hình nền cũ thuộc video cũ, video mới tự gắn lại
        s["narration"] = clean_narration(s.get("narration"))
        out.append(s)
    return out + [dict(OUTRO if classic else CTA)]
