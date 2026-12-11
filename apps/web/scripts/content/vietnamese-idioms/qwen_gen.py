#!/usr/bin/env python3
"""Qwen soạn bản nháp chữ cho Bài 2–5 của Book 1 (chạy trên máy 232, nơi có Qwen). Claude kiểm rồi mới chép sang lessons/.

    python3 qwen_gen.py 2 3 4 5            # sinh bản nháp vào lessons-qwen/bai-NN.json
    QWEN_BASE=http://<ip vllm>:8000/v1 ... # mặc định tự lấy địa chỉ container vllm-qwen35 nếu có docker

Qwen chỉ viết: truyện, ví dụ, mẹo, tình huống, câu đúng/sai, câu điền. Qwen KHÔNG viết nguồn gốc (luật cứng: nguồn gốc chỉ lấy từ tệp đã xác minh).
Mỗi lượt sinh được soát bằng chính build.check; sai thì gửi lại danh sách lỗi cho Qwen sửa, tối đa 3 lần. Bản nháp qua soát vẫn CHƯA là bản dùng: người soát đọc từng chữ.
"""
import importlib.util
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "media"))
from toi_luot import toi_luot  # noqa: E402


def _qwenlib():
    for cand in (os.path.join(HERE, "qwenlib.py"), os.path.join(HERE, "..", "english-idioms", "qwen", "qwenlib.py")):
        if os.path.exists(cand):
            spec = importlib.util.spec_from_file_location("qwenlib", cand)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            return mod
    raise SystemExit("không thấy qwenlib.py")


def _base():
    if os.environ.get("QWEN_BASE"):
        return
    try:
        ip = subprocess.check_output(["docker", "inspect", "vllm-qwen35", "--format",
                                      "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}"], text=True).strip()
        if ip:
            os.environ["QWEN_BASE"] = f"http://{ip}:8000/v1"
    except Exception:
        pass


_base()
Q = _qwenlib()

CAST = ("Bống (8 tuổi, hiểu mọi thứ theo nghĩa đen, hay hỏi «Nghĩa đen hay nghĩa bóng ạ?»); Ông Bách (74, ông nội, thầy Ngữ văn về hưu, người Hà Nội, giữ cuốn sổ bìa xanh chép tục ngữ, hay nói «Tục ngữ có câu…»); "
        "Bà Tư (70, bà ngoại, người Cần Thơ, gọi video mỗi tối, thẳng tính); Mẹ Thảo (38, mẹ Bống, người Cần Thơ, kế toán, thực tế); Bố Quân (41, chủ quán Phở Ngõ Nhỏ, ngại xung đột, hay nói «để bố tính»); "
        "Chú Út (27, em của bố, vừa nghỉ việc văn phòng, làm nội dung trên mạng, hay đứng núi này trông núi nọ); Bà Tám (58, hàng xóm đối diện, hay hóng chuyện, tốt bụng); Cốm (chó 3 tuổi).")

SEEDS = {
    2: "Dọn nhà đón Tết (tuần thứ hai trước Tết). Ông Bách kể chuyện nhà, chép tục ngữ vào cuốn sổ bìa xanh; Bống thắc mắc câu nào cũng «nghĩa đen hay nghĩa bóng ạ?». Xung đột nhẹ: ông và Mẹ Thảo bất đồng cách Bống học (chép tay, học thuộc hay học qua ứng dụng); ông và chú Út bất đồng về nghề «làm video». Kết: Mẹ Thảo đồng ý «học bằng hỏi», ông chịu cho Bống chụp ảnh cuốn sổ.",
    3: "Tin đồn trong ngõ (tuần thứ ba). Bà Tám nghe loáng thoáng «đóng cửa» (thật ra là «đóng cửa sổ cho đỡ rét») và kể cả ngõ rằng quán phở sắp đóng. Hiểu lầm lan, khách quen đến hỏi thăm. Kết: Bà Tám xin lỗi, mang nồi chè sang; cả ngõ họp bàn làm chợ Tết nhỏ (chín người mười ý).",
    4: "Quán phở và chuyện làm ăn (tuần thứ tư). Chú Út đề nghị bán qua ứng dụng và làm biển mới; Ông Bách tin «hữu xạ tự nhiên hương»; Mẹ Thảo tính chi phí. Giữ hay đổi, giá cao hay thấp. Kết: thử bán giới hạn, giữ nguyên nước dùng, đổi cách giao; không ai thắng hẳn. Không nêu tên ứng dụng giao hàng thật.",
    5: "Tết Bắc, Tết Nam (từ 29 Tết đến sáng mùng Một). Bà Tư lên Hà Nội với bánh tét; ông Bách mang bánh chưng. Bữa cơm có chuyện từ vựng (mẹ/má, bát/chén) và món ăn, hai bên thích khác nhau nhưng trìu mến, không ai thắng. Kết: hai nhà đổi món của nhau; Bống làm «từ điển Bắc–Nam» nhỏ; ông thêm một trang vào sổ bìa xanh. Chỉ viết khác biệt về từ vựng và món ăn bằng cách nói «nhiều nhà thường», không nêu tên chợ hay địa điểm cụ thể, không nói về nghi lễ cúng bái.",
}

CAUTION = {
    7: "Chỉ dùng trong bối cảnh gia đình, thầy cô, hàng xóm; KHÔNG gắn với lịch sử, chính trị, tưởng niệm.",
    8: "Giọng chê nặng; chỉ nói về hành vi, không gắn cho một người cụ thể có thật. Nhân vật Cốm có thể làm cảnh nghĩa đen nhưng đừng gọi Cốm là vô ơn.",
    10: "Lời khen; tránh ngầm chê cha mẹ.",
    14: "Chỉ giải nghĩa «nói kín cũng có thể bị nghe thấy». TUYỆT ĐỐI không giải thích «mạch rừng» là gì.",
    18: "Dùng cho chuyện nhỏ giữa người ngang hàng; tip phải nhắc: không dùng để khuyên người bị bắt nạt cam chịu.",
    24: "Chỉ ghi nghĩa và cách dùng; KHÔNG giải thích «bóc» hay hình ảnh gốc của câu.",
    29: "Không nhắc sách Trang Tử hay nguồn gốc; chỉ nghĩa và cách dùng.",
    30: "Không dùng để kỳ thị một nhóm người hay một vùng; chỉ nói về chọn bạn, thói quen.",
    13: "«Bán, mua» là cách nói ẩn dụ; ví dụ chỉ về tình hàng xóm.",
    21: "Đây là một cách nhìn, không phải chân lý; tip nên nhắc có người khuyên khác.",
    27: "Tip giải thích «đàng» là cách nói cũ của «đường» và «sàng» là cái nong, rá lớn.",
}

RULES = """Quy tắc cứng (vi phạm là bị loại):
- Viết tiếng Việt chuẩn, tự nhiên, giọng Hà Nội/phổ thông. Bản dịch tiếng Anh tự nhiên, không dịch máy từng chữ.
- KHÔNG viết nguồn gốc, xuất xứ, lịch sử, truyện cổ của bất kỳ thành ngữ nào. KHÔNG nhắc Lý Bạch, Trang Tử, «ngày xưa có».
- KHÔNG nhắc: chính trị, nhà nước, đảng, quân đội, công an, chiến tranh, tôn giáo, cúng bái, vàng mã, bói toán, rượu, thuốc lá, cờ bạc, thịt chó, chủ quyền, biên giới.
- KHÔNG nêu tên địa điểm cụ thể ngoài «Hà Nội» và «ngõ Cây Sấu», không tên cửa hàng, thương hiệu, ứng dụng, người nổi tiếng thật; không nêu con số nhiệt độ, tên chợ.
- Chỉ dùng đúng 8 nhân vật đã cho (Bống, Ông Bách, Bà Tư, Mẹ Thảo, Bố Quân, Chú Út, Bà Tám, Cốm); khách mời không đặt tên.
- Thành ngữ phải viết NGUYÊN DẠNG, đúng từng chữ, trong ví dụ, câu đúng/sai và truyện.
- Không có chữ «lì xì»; nếu cần nói tiền mừng tuổi thì dùng «mừng tuổi»."""


def lesson_prompt(n, its):
    names = "; ".join(f"«{i['idiom']}» ({i['meaning_vi']})" for i in its)
    return f"""Bạn là biên tập viên sách thiếu nhi và sách học tiếng Việt. Soạn phần truyện của Bài {n} khoá «Vietnamese Idioms» (người đọc: người học tiếng Việt từ trình độ trung cấp và người Việt; truyện vui, ấm, đời thường).
Nhân vật: {CAST}
Bối cảnh: một ngõ nhỏ hư cấu ở Hà Nội (ngõ Cây Sấu), quán phở gia đình «Phở Ngõ Nhỏ», năm tuần trước Tết, trời lạnh.
Mạch của bài: {SEEDS[n]}
Sáu thành ngữ phải xuất hiện NGUYÊN DẠNG, in đậm bằng **...**, ít nhất một lần mỗi câu trong truyện: {names}.
Chủ đề bài: «{build_topic(n)}».

{RULES}

Trả về DUY NHẤT một JSON, không lời dẫn:
{{"hook": "2–3 câu giới thiệu bài, không chứa dấu «", "story": ["5 đến 6 đoạn, mỗi đoạn 2–4 câu, đối thoại đặt trong «...»"], "discuss": "một câu hỏi mở cho người đọc, không có đáp án đúng sai, về chuyện đời thường (không chính trị, tôn giáo)", "speak": ["thử thách 3 phút bằng tiếng Việt (yêu cầu người học kể chuyện của mình, dùng ít nhất một thành ngữ của bài)", "câu trả lời mẫu 2–3 câu có dùng một thành ngữ của bài"], "summary": ["3 ý tổng kết, mỗi ý nhóm các thành ngữ liên quan và nói khác nhau ở đâu"]}}"""


def build_topic(n):
    book, _ = build.load_all()
    return next(i for i in book["idioms"] if i["lesson"] == n)["lesson_name"]


def idiom_prompt(n, it, want_true):
    caution = CAUTION.get(it["n"], "")
    return f"""Soạn phần học cho MỘT thành ngữ của khoá «Vietnamese Idioms» (người học tiếng Việt trình độ trung cấp và người Việt).
Thành ngữ: «{it['idiom']}» ({'tục ngữ' if it['type'] == 'TgN' else 'thành ngữ'})
Nghĩa: {it['meaning_vi']}
Nghĩa đen: {it['literal_vi']}
Gợi ý cách dùng: {it['usage_vi']}
{('Lưu ý riêng: ' + caution) if caution else ''}

{RULES}

Trả về DUY NHẤT một JSON, không lời dẫn:
{{"m_en": "nghĩa tiếng Anh, một câu, tự diễn đạt", "near": true nếu chỉ có câu tiếng Anh gần nghĩa chứ không phải tương đương chính thức, ngược lại false,
"register": "loại · sắc thái, ví dụ «tục ngữ · lời khuyên, giọng ấm» hoặc «thành ngữ · giọng chê nhẹ»",
"e": [["câu ví dụ 1 có thành ngữ NGUYÊN DẠNG", "bản dịch tiếng Anh"], ["câu ví dụ 2 có thành ngữ NGUYÊN DẠNG, khác bối cảnh câu 1", "bản dịch tiếng Anh"]],
"tip": "mẹo nhớ hoặc lưu ý khi dùng, 1–2 câu. Bắt đầu bằng «! » nếu là cảnh báo, «~ » nếu là ghi chú về dùng, còn lại là cách nhớ",
"c": "tình huống 2–3 câu, kết bằng «Thành ngữ nào hợp nhất?». TUYỆT ĐỐI không chứa hai chữ liền nhau nào của thành ngữ",
"k": ["một câu có chứa thành ngữ NGUYÊN DẠNG, {'dùng ĐÚNG nghĩa' if want_true else 'dùng SAI nghĩa (nghĩa thật mâu thuẫn với phần còn lại của câu)'}", {'true' if want_true else 'false'}, "giải thích một câu vì sao {'đúng' if want_true else 'sai'}"],
"g": ["thành ngữ viết lại, thay đúng MỘT từ bằng ____", ["từ bị thay (có dấu)", "cùng từ không dấu nếu khác"]]}}"""


def extract(out, where):
    if not isinstance(out, dict):
        raise ValueError(f"{where}: không phải JSON đối tượng")
    return out


def fix_prompt(base, prev, errs):
    return (base + "\n\nBản trước của bạn bị loại vì các lỗi sau, hãy viết lại cả JSON và sửa đúng các lỗi này:\n- " + "\n- ".join(errs)
            + "\n\nBản trước:\n" + json.dumps(prev, ensure_ascii=False))


def gen_lesson(n):
    book, _ = build.load_all()
    facts = [i for i in book["idioms"] if i["lesson"] == n]
    head = Q.ask_json(lesson_prompt(n, facts), temperature=0.7, max_tokens=5000)
    items = []
    for j, it in enumerate(facts):
        want_true = j % 2 == 0
        p = idiom_prompt(n, it, want_true)
        out = Q.ask_json(p, temperature=0.6, max_tokens=2500)
        items.append((p, out))
    les = {"n": n, "topic": facts[0]["lesson_name"].split(":")[0].strip(), "vi": facts[0]["lesson_name"].split(":", 1)[1].strip(),
           **head, "idioms": [{"n": f["n"], **o} for f, (_, o) in zip(facts, items)]}
    for attempt in range(3):
        merged = {**les, "idioms": [{**f, **i} for f, i in zip(facts, les["idioms"])]}
        errs, _ = build.check(book, {n: merged})
        if not errs:
            return les, []
        print(f"bài {n} lần {attempt + 1}: {len(errs)} lỗi", file=sys.stderr)
        # sửa riêng từng thành ngữ có lỗi; lỗi cấp bài (truyện) thì sinh lại phần đầu
        for j, f in enumerate(facts):
            mine = [e for e in errs if f["idiom"] in e]
            if mine:
                p = idiom_prompt(n, f, j % 2 == 0)
                les["idioms"][j] = {"n": f["n"], **Q.ask_json(fix_prompt(p, les["idioms"][j], mine), temperature=0.5, max_tokens=2500)}
        rest = [e for e in errs if not any(f["idiom"] in e for f in facts)]
        if rest:
            les.update(Q.ask_json(fix_prompt(lesson_prompt(n, facts), {k: les[k] for k in ("hook", "story", "discuss", "speak", "summary")}, rest), temperature=0.5, max_tokens=5000))
    merged = {**les, "idioms": [{**f, **i} for f, i in zip(facts, les["idioms"])]}
    return les, build.check(book, {n: merged})[0]


if __name__ == "__main__":
    out_dir = os.path.join(HERE, "lessons-qwen")
    os.makedirs(out_dir, exist_ok=True)
    for n in [int(x) for x in sys.argv[1:]] or [2, 3, 4, 5]:
        if not toi_luot("vietnamese-idioms", "web"):
            sys.exit("Chưa được làm: ở trang quản trị «Học liệu», chọn Vietnamese Idioms và tích «Bài học trên web» rồi chạy lại.")
        les, errs = gen_lesson(n)
        les["_ghi_chu"] = "Bản nháp do Qwen soạn (06/12/2026); CHƯA được Claude hay người bản ngữ soát." + (f" Còn {len(errs)} lỗi tự động: {errs}" if errs else "")
        with open(os.path.join(out_dir, f"bai-{n:02d}.json"), "w", encoding="utf-8") as f:
            json.dump(les, f, ensure_ascii=False, indent=2)
        print(f"bài {n}: xong, {len(errs)} lỗi còn lại")
