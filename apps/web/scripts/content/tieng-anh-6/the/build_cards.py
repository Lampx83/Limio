"""Dựng bộ thẻ lật từ vựng 6 Unit của khoá Tiếng Anh 6 → cards.json (khuôn VocabListPayload của khối vocab_list).

  python3 build_cards.py            # ghi cards.json cạnh tệp này, in số thẻ từng Unit

Không gọi mạng, không tốn GPU. Từ, loại từ, phiên âm, nghĩa lấy từ ../syllabus.py (khớp Glossary của sách);
câu ví dụ lấy từ ../lessons/uNN-vp.json (bài «Từ vựng và phát âm»), trừ các câu sai ở FIX.
"""
import json, os, sys, uuid

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
from syllabus import UNITS

# Câu ví dụ trong bài đang sai ngữ pháp hoặc gượng: (unit, từ) → (tiếng Anh, tiếng Việt)
FIX = {
    (1, "art"): ("We have an art lesson on Monday.", "Chúng tôi có tiết Mỹ thuật vào thứ Hai."),
    (1, "remember"): ("I remember my first day at school.", "Tôi nhớ ngày đầu tiên đi học."),
    (3, "creative"): ("She is creative and has lots of new ideas.", "Bạn ấy sáng tạo và có nhiều ý tưởng mới."),
    (4, "faraway"): ("They live in a faraway village.", "Họ sống ở một ngôi làng xa xôi."),
    (5, "join in"): ("We are playing a game. Do you want to join in?", "Chúng mình đang chơi trò chơi. Bạn có muốn tham gia không?"),
    (6, "firework"): ("We watch the fireworks at midnight.", "Chúng tôi xem pháo hoa lúc nửa đêm."),
    (6, "temple"): ("We visit a temple at Tet.", "Chúng tôi đi lễ chùa vào dịp Tết."),
}
POS = {"n": "danh từ", "v": "động từ", "adj": "tính từ", "adv": "trạng từ", "pre": "giới từ", "n/v": "danh từ, động từ"}


def build():
    out = {}
    for u in UNITS:
        n = u["n"]
        data = json.load(open(os.path.join(ROOT, "lessons", f"u{n:02d}-vp.json")))["data"]
        examples = {e["w"]: e["ex"] for e in data["examples"]}
        items = []
        for word, pos, ipa, vi in u["vocab"]:
            en, tr = FIX.get((n, word)) or examples[word]
            items.append({
                # id cố định theo Unit + từ: chạy lại không làm mất tiến độ ôn của học viên
                "id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"limio:tieng-anh-6:u{n:02d}:{word}")),
                "term": word, "reading": ipa, "meaning": vi, "note": POS[pos],
                "example": en, "exampleMeaning": tr,
            })
        out[str(n)] = {"title": f"Thẻ từ vựng Unit {n}", "readingLabel": "IPA", "items": items}
    return out


if __name__ == "__main__":
    cards = build()
    ids = [i["id"] for p in cards.values() for i in p["items"]]
    assert len(ids) == len(set(ids)), "trùng id thẻ"
    json.dump(cards, open(os.path.join(HERE, "cards.json"), "w"), ensure_ascii=False, indent=1)
    for n, p in cards.items():
        print(f"Unit {n}: {len(p['items'])} thẻ")
    print("tổng:", len(ids))
