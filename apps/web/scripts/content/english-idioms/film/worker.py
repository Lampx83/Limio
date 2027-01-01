"""Chân dung, khung hình đầu và clip LTX có thoại, xếp qua hàng đợi chung của Vidgen (/jobs) rồi mới chạy trên 232.

  python3 worker.py cast                    # chân dung dàn nhân vật
  python3 worker.py frames [mã thành ngữ …]  # khung đầu mỗi cảnh (giữ mặt theo chân dung)
  python3 worker.py clips  [mã thành ngữ …]  # clip từ khung đầu
Mỗi mục là một việc `idiom-film` (thấy và kéo thả được ở trang Hàng đợi). Tiến trình này vừa tạo việc vừa làm thợ: xin việc theo thứ tự
Vidgen giao, đưa vào dịch vụ vidgen-genai trên 232 (nó giữ GPU.lock và chờ đúng chế độ ComfyUI), báo nhịp tim, tải kết quả về.
Làm lại một mục: RETAKE="A1:12,f-C2:13" (hạt giống mới).
Chế độ `keys` (dịch vụ trên 232) tự soát khung và clip bằng soat.py: không đạt thì cất bản cũ sang tên *.bo<hạt giống> rồi sinh lại,
clip chỉ được sinh khi khung đầu cảnh đã đạt, và tiến trình không tự thoát khi hết việc.
Chạy ngay trên 232 (không phụ thuộc máy phát triển): GENAI_LOCAL=1 FILM_OUT=~/idiom-film/out, chép film/ và media/vidgen.py sang.
"""
import base64, hashlib, json, os, re, signal, subprocess, sys, time, urllib.error, urllib.parse

sys.path += [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from toi_luot import mon_duoc_lam   # admin chọn giáo trình và món cho máy làm ở trang Học liệu

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media")); sys.path.insert(0, HERE)
from vidgen import call
import book_plan
import books
import faces
import gop_y
import kiem_de
import live_books
import soat
import ship
from samples import CAST, STYLE, IDIOMS
from options import OPTIONS, REAL, NEG, NEG_TOON
from films import FILMS
from series_cast import BY_KEY, KEEP_ONLY
from lessons import LESSON_FILMS, FRAMES, split
from sets import SETS, LOOK as SET_LOOK, NEG as SET_NEG

# Clip phim bài học sinh ở Full HD (thầy chọn 07/12/2026; khổ "hd" của vidgen-genai: 1920×1080, ~320 s một clip 8 s). Đặt CLIP_SIZE=16:9 để quay lại 720p.
CLIP_SIZE = os.environ.get("CLIP_SIZE", "hd")
# Ảnh (khung phim, chân dung) cũng Full HD (thầy 07/12/2026: «tranh bạn cũng cần để ở FullHD», tranh mẫu ≥1024 ngang, chân dung cao hơn): khổ "hd" của vidgen-genai = 1920×1080.
# Trước đó khung sửa ra ~1 MP (1392×752). Đặt IMAGE_SIZE=16:9 để quay lại 1664×928.
IMAGE_SIZE = os.environ.get("IMAGE_SIZE", "hd")
# Clip LTX không bao giờ có phụ đề hay chữ trong hình (thầy 07/12/2026: «khi sinh video bằng LTX thì đừng cho phụ đề vào nhé, phụ đề nếu cần
# thì đưa vào sau»): câu thoại chỉ là tiếng nói, không đặt trong ngoặc kép (có ngoặc kép LTX vẽ luôn câu đó, sai chính tả, vào hình).
# Đề âm của clip (NEG_CLIP trong vidgen-genai) có ghi subtitles, text… nhưng LTX distilled chạy CFG 1.0 nên đề âm KHÔNG có tác dụng:
# chặn thật là lời nhắc sạch + soát phụ đề (soat.text_in_clip) rồi sinh lại. Phụ đề chỉ thêm ở bước ráp.
# Cũng vì vậy mà đòi đúng hai tay ngay trong lời nhắc (thầy 07/12: bai601a-c3 ông bố «bị 4 tay»), nói theo hướng khẳng định,
# không nhắc chữ «extra limbs» (CFG 1.0 có thể còn kéo hình về phía chữ đó); soát tay là soat.extra_hands.
CLEAN = ("Everyone in the picture keeps a normal body with two arms and two hands. "
         "The picture stays pure clean film footage from the first frame to the last, with no writing of any kind anywhere on screen.")
KEEP_CAP = "The old grandfather keeps his flat cap on his own head for the whole shot."
KEEP_STILL = ("Each movement is small and stays in place, and every object keeps the same shape from the first frame to the last. "
              "The camera stays fixed and never zooms, and the framing stays the same.")
QUIET_PET = "Only the person speaks; the animal stays quiet with its mouth closed."
OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
ST = os.path.join(OUT, "film.json")
SEEDS, SOAT = os.path.join(OUT, "seeds.json"), os.path.join(OUT, "soat.json")      # hạt giống phải dùng; kết quả soát từng mục
load = lambda path: json.load(open(path)) if os.path.exists(path) else {}
st, seeds, verdicts = load(ST), load(SEEDS), load(SOAT)
RETAKE = dict((a, int(b)) for a, b in (x.split(":") for x in os.environ.get("RETAKE", "").split(",") if x))
KIND, WORKER = os.environ.get("FILM_KIND", "idiom-film"), os.environ.get("FILM_WORKER", "limio-idiom-film")   # luồng Book 2–35 dùng tên riêng, khỏi nhận việc của luồng Book 1
SAME = {
    "11": ("stylised caricature 3d animation with exaggerated tall thin proportions, long expressive noses, painterly warm light",
           "a very tall thin old grandfather with a huge curly grey moustache, a flat brown tweed cap and a forest green jumper", "his tiny granddaughter with a curly dark blonde bob, a green headband, a red and white striped top and brown corduroy dungarees"),
    "13": ("very simple rounded preschool 2d animation, flat pastel colours, thick soft outlines, everything round",
           "a very round plump old grandfather fox with cream cheeks, round spectacles, a flat brown tweed cap and a forest green jumper, with tiny short legs", "his tiny round granddaughter fox with a green headband, a red and white striped top and brown dungarees"),
    "17": ("hand knitted wool puppet theatre, visible stitches, flat wooden button eyes, stitched yarn mouths, real miniature set with soft felt grass",
           "a hand knitted grandfather puppet with a grey yarn beard, a flat patchwork tweed cap and a forest green knitted jumper", "a small knitted granddaughter puppet with curly caramel yarn hair, a green headband, a red and white striped top and brown felt dungarees"),
}
# Chân dung động ở trang giới thiệu (thầy 09/12/2026: «các nhân vật ở đây sống động hơn, cử động nhẹ nhàng, không phát ra âm thanh,
# lặp đi lặp lại, quay ngang quay ngửa khi di chuột vào»): clip fam-<id>-c1 từ chân dung bo-nhan-vat/<id>.png; trang web phát không tiếng.
FAMILY = {"rosie": "the little girl", "arthur": "the old grandfather", "claire": "the woman", "ben": "the man", "oscar": "the boy",
          "alfie": "the little boy in the green dinosaur costume", "june": "the old grandmother", "marmalade": "the ginger cat",
          "leo": "the young man", "pike": "the man", "joe": "the old farmer in the straw hat", "biscuit": "the small scruffy dog"}
PETS = ("marmalade", "biscuit")
# Bản c2 (thầy 08/12: «ai cũng giống nhau, quay sang 2 bên… mỗi người nên có một biểu cảm riêng»): mỗi người một nét diễn hợp tính cách
# ở mục «Meet Rosie's family». Không tả cử chỉ tay (tay sinh hay hỏng), không nói, chỉ mặt, đầu, vai, thân.
FAMILY_MOVE = {
    "rosie": "tilts the head to one side with a puzzled look, eyes wide and curious, then suddenly understands and breaks into a big bright grin, "
             "bouncing up and down once on her toes so the curls bounce",
    "arthur": "raises his bushy eyebrows and narrows the eyes with a twinkle as if remembering a funny old story, gives a slow knowing nod, "
              "then chuckles warmly so the shoulders shake gently and the eyes crinkle",
    "claire": "listens with a warm patient smile, gives a small encouraging nod, then raises one eyebrow playfully as if to say 'really?', "
              "and softens into a kind laugh",
    "ben": "beams a big cheerful grin, gives a cheeky wink, puffs out the chest proudly like a happy baker, then laughs heartily with the head tipping back a little",
    "oscar": "leans forward with curiosity, eyes growing wide behind the glasses, looks up thinking hard for a moment, "
             "then lights up with an excited 'aha' smile",
    "alfie": "wiggles from side to side playfully, scrunches up the nose and giggles, the dinosaur hood spikes wobbling, "
             "holding the wooden spoon still against the chest",
    "june": "peers over the top of her glasses with a gentle knowing smile, tilts the head kindly, then gives a soft delighted laugh with rosy cheeks",
    "marmalade": "lifts the chin proudly and looks down the nose like a little king, gives one slow cat blink, the ears twitch, "
                 "the tail swishes once and curls back around the paws",
    # thầy 08/12 «di chuột vào mặt nhân vật thì cho nó chuyển động»: bốn người còn lại ở trang «Meet Rosie's family»
    "leo": "looks a little nervous and takes a deep breath, glances down for a moment, then looks up with a hopeful, determined smile and a small confident nod",
    "pike": "lifts the chin with a smug, self-satisfied smile, slides the eyes sideways slyly, raises one eyebrow, then gives a sly little smirk",
    "joe": "squints up at the sky as if checking the weather, then looks back with a calm, kind smile and nods slowly, the hat brim dipping",
    "biscuit": "perks up the ears and tilts the head eagerly as if hearing the word 'treat', the tongue out, the tail wagging happily, then pants with a big doggy smile",
}
# Bản c3: clip c2 của Rosie bị máy quay lùi từ cận mặt ra toàn thân (nhún chân làm máy «đi theo»): giữ nét diễn, bỏ nhún, khoá khung hình.
FAMILY_MOVE_C3 = {
    "rosie": "tilts the head to one side with a puzzled look, eyes wide and curious, then suddenly understands and breaks into a big bright grin, "
             "the curls bouncing as she nods happily; she stays in exactly the same place and the same size in the frame, the camera does not zoom or move",
}
# Bản c4, c5 (thầy 08/12: «bổ sung thêm mỗi người 2-3 chuyển động cho nó phong phú», trang tự phát xen kẽ kể cả khi không rê chuột).
# Vẫn luật c2: không tả cử chỉ tay, không nói; thêm câu khoá khung (bài học từ c2 của Rosie).
LOCKED = "the character stays in exactly the same place and the same size in the frame, the camera does not zoom or move"
FAMILY_MOVE_C4 = {
    "rosie": "looks up and to one side dreamily as if imagining something wonderful, then giggles with the eyes squeezed shut, the curls bouncing",
    "arthur": "stifles a big sleepy yawn, blinks slowly a few times, then looks back at the camera with a fond, gentle smile",
    "claire": "turns the head to one side as if someone just called her name, smiles and nods, then turns back to the camera brightly",
    "ben": "closes the eyes and sniffs the air as if smelling fresh bread from the oven, then sighs happily with a big contented smile",
    "oscar": "narrows the eyes behind the glasses with a suspicious, detective look, then breaks into a wide toothy grin",
    "alfie": "yawns a huge sleepy yawn with the eyes drooping, then suddenly perks up wide awake with a cheeky grin",
    "june": "closes the eyes with a contented smile as if enjoying the warm sun on her face, tips the head gently from side to side, "
            "then opens the eyes with a warm twinkle, both gloved hands resting still and low by her hips the whole time",
    "marmalade": "opens the mouth in a huge lazy cat yawn showing tiny teeth, licks the lips, then settles back looking pleased with itself",
}
FAMILY_MOVE_C5 = {
    "rosie": "gasps in surprise with the eyebrows high and the mouth in a round O, then bursts into happy laughter",
    "arthur": "leans in a little and raises one bushy eyebrow mysteriously as if about to share a secret, then gives a slow wink and a warm grin",
    "claire": "laughs warmly with the eyes closing, the ponytail swinging gently, then shakes the head fondly with a smile",
    "ben": "looks surprised with raised eyebrows and a round mouth, then bursts into a jolly laugh with the shoulders shaking",
    "oscar": "nods quickly and eagerly several times with a big excited smile, the glasses bobbing on the nose",
    "alfie": "keeps both small hands on the wooden spoon against the tummy from the first moment to the last, opens the eyes wide and gives "
             "a tiny playful dinosaur roar, then giggles, one continuous sharp shot with the same pose and the whole face clearly visible",
    "june": "nods slowly and wisely with pursed lips as if agreeing with an old saying, then gives a playful little wink",
    "marmalade": "the ears flick toward a sound, the eyes glance to one side and back, the tip of the tail flicks once, then it slowly blinks, "
                 "the head staying upright and facing the camera the whole time",
}
FAMILY_MOVE_MORE = {"c3": FAMILY_MOVE_C3, "c4": FAMILY_MOVE_C4, "c5": FAMILY_MOVE_C5}
HOLD_MAX = 900                    # giây một việc được đứng chờ máy sinh đổi chế độ khi đang giữ lượt GPU; quá thì trả lượt cho người khác
# Thầy 07/12/2026: «Chuyển hết sang FIT1»: IMAGES_VIA=vidgen thì khung phim bài (bai…-den/F/T/P) không chạy trên 232 nữa mà gửi
# POST /images khổ "hd" kèm ảnh mẫu, vào hàng ảnh của Vidgen (máy FIT1, Vidgen tự gom theo mô hình); 232 chỉ chạy clip LTX và soát.
# Ảnh về là JPEG trong thư viện Vidgen (≤1920 px), đổi sang PNG 1920×1080; sai khổ thì coi là lỗi, không nhận ảnh nhỏ hơn.
IMAGES_VIA = os.environ.get("IMAGES_VIA", "")
API_INFLIGHT = int(os.environ.get("API_INFLIGHT", "4"))          # số khung cùng chờ trong hàng Vidgen: đủ để FIT1 không rảnh, không chiếm cả hàng
LIB = os.path.join(OUT, "thu-vien.json")                          # md5 tệp ảnh mẫu → mã ảnh trong thư viện Vidgen (đã tải lên, khỏi tải lại)
lib = load(LIB)
REVIEW = os.path.join(OUT, "gop-y.json")                          # góp ý của người duyệt (gop_y.py)
review = load(REVIEW)


def rotate(on):
    """Vào hoặc rời vòng xoay GPU của Vidgen (gputurn.py). Trong lượt của mình, Vidgen ngừng cấp ảnh mới nên máy sinh rảnh và tự đổi
    sang chế độ video; không đăng ký thì clip đứng chờ mãi khi hàng ảnh không lúc nào cạn."""
    try: call("POST", "/jobs/ping", {"worker": WORKER, "rotate": on, "ready": True})
    except Exception as e: print("không đổi được vòng xoay:", e, flush=True)


def save(path=ST, data=None):
    with open(path + ".tmp", "w") as f: json.dump(st if data is None else data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def seed_of(key):
    return RETAKE.get(key, seeds.get(key, soat.SEED))


MD5_CACHE = {}                                                      # đường dẫn → ((mtime_ns, kích thước), md5): serve_keys hỏi md5 hơn 3.000 ảnh mỗi vòng


def md5(key):
    path = path_of(key)
    try: info = os.stat(path)
    except OSError: return None
    stamp = (info.st_mtime_ns, info.st_size)
    cached = MD5_CACHE.get(path)
    if cached and cached[0] == stamp: return cached[1]
    with open(path, "rb") as f: digest = hashlib.md5(f.read()).hexdigest()
    MD5_CACHE[path] = (stamp, digest)
    return digest


def prompt_for(s):
    who = s["who"][0]
    look, voice = CAST[who]
    subject = "the cat" if who == "mochi" else ("the man" if who in ("tom", "minh") else "the woman")
    p = f"Live-action comedy sitcom shot, static camera, sharp focus, bright daylight. {look}. {s['action']}"
    if s["en"]:
        p += f'. Expressive comic acting, lips in sync. Voice of {voice}, saying aloud in English, just once and exactly, the words: {s["en"]}'
    else:
        p += ". Lively natural sound, comic timing."
    return p + f" {subject.capitalize()} stays fully inside the frame. {CLEAN}"


def genai(req):
    cmd = "docker exec -i vidgen-genai python3 -m vidgen.genai.stdio"
    via = cmd.split() if os.environ.get("GENAI_LOCAL") else ["ssh", "-o", "ConnectTimeout=20", "232", cmd]
    r = subprocess.run(via, input=json.dumps(req) + "\n", capture_output=True, text=True, timeout=600)
    lines = r.stdout.strip().splitlines()
    if not lines: raise RuntimeError("ssh 232: " + r.stderr.strip()[-200:])
    res = json.loads(lines[-1])
    if not res.get("ok"): raise RuntimeError(f"genai {res.get('code')}: {res.get('error')}")
    return res


def beat(job, progress, note):
    try: call("POST", f"/jobs/{job}/heartbeat", {"worker": WORKER, "progress": progress, "note": note[:120]})
    except urllib.error.HTTPError as e:
        if e.code == 409: raise RuntimeError("việc bị huỷ trên trang Hàng đợi")
        print("nhịp tim lỗi", e.code, flush=True)
    except OSError as e: print("nhịp tim lỗi mạng", e, flush=True)


def b64(path):
    return base64.b64encode(open(path, "rb").read()).decode()


def path_of(key):
    if key.startswith("bai"):                                      # Video nhà Rosie theo bài (lessons.py)
        return os.path.join(OUT, "clips", key + ".mp4") if split(key)[1][0] == "c" else os.path.join(OUT, "khung-bai", key + ".png")
    if key.startswith("nv_"): return os.path.join(OUT, "bo-nhan-vat", key[3:] + ".png")
    if key.startswith("set_"): return os.path.join(OUT, "tranh-nen", key[4:] + ".png")
    if key.startswith("ss_"): return os.path.join(OUT, "so-phong-cach", key[3:] + ".png")
    if key.startswith("opt"):
        if key[6] == "c": return os.path.join(OUT, "clips", key + ".mp4")   # opt01-c1
        return os.path.join(OUT, "phuong-an", key + ".png")                 # opt01-den | -F | -T | -P
    if key.startswith("cast-"): return os.path.join(OUT, "frames", key + ".png")
    if key.startswith("f-"): return os.path.join(OUT, "frames", key[2:] + ".png")
    return os.path.join(OUT, "clips", key + ".mp4")


def media_of(key):
    """Loại tệp việc này sẽ sinh ra; khai cho Vidgen (trường `media` của /jobs) để trang Hàng đợi xếp đúng tab Ảnh hay Video."""
    return "video" if path_of(key).endswith(".mp4") else "image"


def needs(key):
    """Khung phải có trước thì mới sinh được mục này (khung sửa dựa trên khung trước, clip dựa trên khung đầu cảnh)."""
    if key.startswith("bai"):
        film, part = split(key)
        if part[0] == "c": return f"{film}-{FRAMES[int(part[1:]) - 1]}"
        shot = LESSON_FILMS[film]["shots"][FRAMES.index(part)]
        deps = ([f"{film}-{shot['ref']}"] if shot["ref"] else []) + ["nv_" + w for w in shot["who"]]    # cả chân dung nhân vật phải có
        return next((d for d in deps if not os.path.exists(path_of(d))), None)
    if key.startswith("fam-"): return "nv_" + key[4:].rsplit("-", 1)[0]
    if is_outfit(key): return "nv_" + books.base(key[3:])         # chân dung theo trang phục Book: sửa từ chân dung gốc
    if not key.startswith("opt") or key[6:] == "den": return None
    n, part = int(key[3:5]), key[6:]
    if part[0] == "c" and part[1:].isdigit(): return f"opt{n:02d}-{FILMS[n][int(part[1:]) - 1]['frame']}"
    return f"opt{n:02d}-{next(c for c in FILMS[n] if c['frame'] == part)['ref']}"


# Thử 24/12/2026: lời nhắc speech_prompt tả hết bối cảnh rồi mới tới câu thoại, LTX diễn theo thứ tự chữ nên nói ở giây 6–9 và clip bị
# loại vì im lặng đầu clip (đạt 4/10). speech_prompt_som đặt câu thoại ngay sau bối cảnh: đạt 43/47, nên phim bài học luôn dùng bản này.
def speech_prompt_som(before, voice, line, after):
    # bản đầu (24/12 sáng) để câu dặn sau câu thoại: LTX đọc to «The rest of the shot is wordless acting». Câu thoại luôn đứng cuối.
    scene = f", while {before}" if before else ""
    return (f"The speaker starts talking immediately, in the very first second of the shot{scene}. "
            f"The line is finished by the fifth second. The last four seconds are wordless, with only the sounds of the scene: {after}. "
            f"Natural acting, lips in sync. The one line, said right at the start, is in the voice of {voice}, "
            f"saying aloud in English, just once and exactly, the words: {line}")


def speech_prompt(before, voice, line, after):
    """Nhịp một cảnh có lời: im lặng dựng bối cảnh → một câu thoại → khoảng phản ứng không lời (thầy, 03/12/2026)."""
    # câu thoại PHẢI đứng cuối lời nhắc: câu nào đứng sau nó, LTX dễ cho nhân vật đọc luôn («After that nobody speaks again», 10/12/2026;
    # chữ «Clear» của «Clear dialogue», 04/12). Lời thoại không để trong ngoặc kép: có ngoặc kép thì LTX vẽ luôn câu đó vào hình
    # phải nói rõ mốc giây: chỉ tả «ở giữa» thì clip 10 giây nói tận giây 6–10, hết khoảng phản ứng (thử 10/12)
    return (f"The shot opens with the characters already acting for about two seconds, nobody standing frozen: {before}. "
            f"The one spoken line comes early, starting around the second second and finished by the sixth second. "
            f"The last four seconds are wordless, with only the sounds of the scene: {after}. "
            f"Natural acting, lips in sync. That one line is in the voice of {voice}, "
            f"saying aloud in English, just once and exactly, the words: {line}")


PROMPT_MAX = 1500                                                    # Vidgen genai trả 400 với mô tả dài hơn (16/12: 15/4300 cảnh)


def fit_prompt(build, before, after):
    """Cảnh dài quá thì cắt bớt lời tả ở ranh giới từ: phản ứng cuối cảnh trước, bối cảnh sau. Lời dặn và câu thoại giữ nguyên."""
    texts = [before, after]
    for i in (1, 0):
        over = len(build(*texts)) - PROMPT_MAX
        if over <= 0: break
        keep = max(60, len(texts[i]) - over)
        texts[i] = texts[i][:keep + 1].rsplit(" ", 1)[0].rstrip(" ,;:.")
    return build(*texts)


SHORT_STYLE = "Animated 3d family feature film shot, smooth expressive animation."
COUNT = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six"}


def same_people(key):
    """Câu nói rõ trong cảnh có đúng mấy người, mấy con vật (27/12/2026: LTX tự cho thêm người đi vào). Chỉ khẳng định, không «no one else»."""
    if soat.source_of(key) not in soat.EXPECT: return ""
    limit = soat.expected(soat.source_of(key)); people, animals = limit["people"][1], limit["animals"][1]
    film, part = split(key); shot = LESSON_FILMS[film]["shots"][int(part[1:]) - 1]
    cast = [w for w in shot.get("who") or [] if not soat.ANIMALS.search((BY_KEY.get("nv_" + w) or {}).get("look", ""))]
    unsure = False
    if people in COUNT and len(cast) > people:
        # Lời tả ghi thiếu người so với danh sách (45 cảnh Book 2–36): đếm trên khung đã duyệt. Bỏ hẳn con số thì clip vẫn thừa người (bai608d-c4, 27/12/2026);
        # máy đếm ra số khác cả danh sách lẫn lời tả thì không tin, đành nói «the same people».
        frame = path_of(soat.source_of(key)); seen = soat.look_counts(soat._jpeg(frame)).get("people") if os.path.exists(frame) else None
        if seen in (people, len(cast)): people = seen
        else: unsure = True
    parts = [f"the same {COUNT[n]} {one if n == 1 else many}" for n, one, many in ((people, "person", "people"), (animals, "animal", "animals")) if n in COUNT]
    if unsure: parts[0] = "the same people"
    if not parts: return ""
    return (f" A single unbroken shot of {' and '.join(parts)} already in the opening picture, from the first frame to the last; "
            "the place on both sides of them stays open and fully visible.")


speaker_of = soat.speaker_of


def lesson_body(key, seed):
    film, part = split(key); o = OPTIONS[20]
    shots = LESSON_FILMS[film]["shots"]
    if part[0] == "c":
        i = int(part[1:]) - 1; c = shots[i]
        cap = f" {KEEP_CAP}" if books.has(c["who"] or shots[0]["who"], "arthur") else ""
        speaker = speaker_of(film, i)                               # đã gọi tên người nói («only that mouth moves») thì khỏi dặn con vật im
        quiet = f" {QUIET_PET}" if not speaker and any(books.base(w) in books.PETS for w in (c["who"] or shots[0]["who"])) else ""
        head = f"Animated feature film shot, {o['style_en']}, smooth expressive animation.{same_people(key)} {CLEAN} {KEEP_STILL}{quiet}{cap}{reviewer_hint(key)} "
        # Lời tả đầu cảnh tả lại nhân vật đang làm gì, LTX hiểu là một người mới và cho đi vào hình: đã biết ai nói thì gọi đúng người đó
        # rồi bỏ lời tả. Bỏ mà không gọi người nói thì người khác mấp máy câu thoại (thử 27/12/2026 trên bai606e, 614f, 620e).
        # Chỉ tả áo quần thì người đứng gần hay quay mặt ra trước vẫn nói thay (28/12/2026: bai625b-c4, 634a-c4, 640e-c4): nói rõ bên nào, người kia ngậm miệng.
        if speaker:
            side = soat.side_of(path_of(f"{film}-{FRAMES[i]}"), speaker); others = len(soat.people_in(film, i)) - 1
            where = "on the right side of" if side == "right" else "on the left side of" if side == "left" else "in the middle of" if side == "middle" else "from"
            head += f"The speaker is {speaker} {where} the opening picture, and only that mouth moves. "
            if others > 0: head += ("The other person listens" if others == 1 else "The other people listen") + " with closed lips for the whole shot. "
        # Nói muộn hai lần rồi thì đổi hạt không giúp nữa (26/12/2026: 4 clip trượt 3–4 lần liền, lời tả bối cảnh đều trên 24 từ):
        # bỏ hẳn lời tả bối cảnh, khung đầu clip đã cho thấy cảnh đó.
        late = (verdicts.get(key) or {}).get("muon", 0) >= 2
        style = f"Animated feature film shot, {o['style_en']}, smooth expressive animation."
        if len(fit_prompt(lambda before, after: head + speech_prompt_som(before, c["voice"], c["en"], after), "", c["after"])) > PROMPT_MAX:
            head = head.replace(style, SHORT_STYLE)                 # lời góp ý dài: khung nguồn đã mang phong cách, bớt lời tả phong cách trước
        p = fit_prompt(lambda before, after: head + speech_prompt_som(before, c["voice"], c["en"], after), "" if late or speaker else c["before"], c["after"])
        print("lời nhắc", key, "hạt", seed, "nói sớm" + (" (bỏ bối cảnh)" if late or speaker else ""), flush=True)
        return {"kind": "clip", "size": CLIP_SIZE, "seconds": soat.clip_seconds(c["sec"], verdicts.get(key)), "seed": seed, "image": b64(path_of(f"{film}-{FRAMES[i]}")), "prompt": p}
    prompt, refs = frame_parts(key)
    body = {"kind": "ref", "size": IMAGE_SIZE, "seed": seed, "image": b64(refs[0]), "prompt": prompt}
    if refs[1:]: body["images"] = [b64(r) for r in refs[1:]]
    if os.environ.get("LESSON_QUALITY") == "high": body.update(quality="high", negative_prompt=NEG_TOON)   # "high" mất ~11 phút một khung
    return body


def is_outfit(key):
    """`nv_arthur_b3`: chân dung của một nhân vật trong trang phục riêng của Book 3 (books.py)."""
    return key.startswith("nv_") and bool(books.VARIANT.match(key[3:]))


BLANK_PAPER = "All papers, cards, books and signs are blank, showing only plain coloured shapes."
PLAIN_SIGNS = "Any signs, banners and kerbs are plain, with only coloured shapes."


def reviewer_hint(key):
    """Lời người duyệt chê, đã đổi thành điều phải thấy (gop_y.py); trống nếu chưa ai chê."""
    hint = review.get("hints", {}).get(key, {}).get("hint")
    return f" {hint}" if hint else ""


def adults_first(who):
    """Người lớn lên trước, trẻ em và con vật giữ nguyên thứ tự phía sau."""
    return sorted(who, key=lambda w: (book_plan.AGE.get(books.base(w)) or 0) < 13)


CAP_SHORT = ", and the old grandfather wears his flat cap over short neat grey hair"
LEAD_SHORT = "High-end 3d animated family feature film frame, widescreen, crisp sharp detail, warm cinematic lighting"
KEEP_SHORT = "Keep the same faces, hair, fur, clothes and art style as in the reference pictures"


def frame_parts(key):
    """Lời tả và ảnh mẫu (tối đa 3, ảnh đầu quyết định khổ) của một khung phim bài: dùng chung cho 232 và hàng Vidgen."""
    if is_outfit(key):                                              # chân dung đổi trang phục: một ảnh mẫu là chân dung gốc
        c = BY_KEY[key]
        return KEEP_ONLY[c["id"]], [path_of(c["ref"])]
    film, part = split(key); o = OPTIONS[20]
    shots = LESSON_FILMS[film]["shots"]
    c = shots[FRAMES.index(part)]
    img, ref = c["img"], c["ref"]
    # Sửa từ ảnh khung trước, máy hay giữ nguyên người cũ rồi vẽ thêm một người làm hành động mới (cậu bé áo lavender ở cảnh ba:
    # 29/48 lượt, cảnh khác 27%). Đổi lời đề đã thử, không giảm: bị loại hai lần thì thôi gửi ảnh đó, vẽ từ chân dung (14/12/2026).
    # Bị bắt sai hành động cũng vậy: sửa từ khung F thì lần vẽ lại duy nhất chép y hành động cũ (bai646c-T).
    entry = verdicts.get(key) or {}
    if part == "T" and ref and (entry.get("thua", 0) >= 2 or entry.get("hanh_dong")):
        img, ref = re.sub(r"the same scene as the reference picture with the same .*? and nobody else: ", "", img), None
    # Cảnh thứ ba lấy người từ khung F nên không ghi `who`: không còn ảnh mẫu thì gửi chân dung của cặp ở cảnh hai,
    # không thì máy vẽ ra người lạ mà máy soát (chỉ đếm đầu) vẫn cho đạt (14/12/2026).
    img = books.once(img, c["who"] or (shots[1]["who"] if len(shots) > 1 else []))
    who = c["who"] or ([] if ref or len(shots) < 2 else shots[1]["who"])
    # Chân dung trẻ đứng đầu, máy hay giữ đứa trẻ đó rồi vẽ thêm đứa nữa (thử 15/12, 40 cặp: đạt 29 → 34). Người lớn đứng đầu lại có lúc
    # bị nhân đôi, nên chỉ xen kẽ hai thứ tự sau khi khung đã trượt vì thừa người; khung sửa từ ảnh trước thì chưa thử, giữ nguyên.
    if not ref and entry.get("thua", 0) % 2:
        who = adults_first(who)
    refs = ([path_of(f"{film}-{ref}")] if ref else []) + [path_of("nv_" + w) for w in who]
    present = who or (shots[1]["who"] if len(shots) > 1 else [])
    img = faces.tie(img, present, not ref)
    # thầy 09/12/2026: không được vừa tóc xù vừa đội mũ; tóc ông luôn ngắn gọn, chỉ lộ chút tóc bạc ngắn ở hai bên dưới mũ
    # Chỉ tả điều muốn thấy: câu phủ định («never bushy, curly or frizzy») làm mô hình vẽ ngược (râu xoăn dài, tóc bung, 08/12)
    cap = (", and the old grandfather looks exactly like his character sheet: his flat cap sits snugly on his head, "
           "a little short neat grey hair shows just above his ears, and his white beard is short and neatly trimmed") if books.has(c["who"], "arthur") or books.has(shots[0]["who"], "arthur") else ""
    # Có ông khác cũng tóc bạc thì máy đem mũ, râu trong câu dặn gán cho ông ấy (bai646c-den): để chân dung tự mang, máy soát vẫn kiểm mũ.
    if any(books.has(who, man) or books.has(shots[0]["who"], man) for man in ("pike", "dalton")): cap = ""
    keep = ("Keep the same characters, faces, hair, fur, clothes and art style as in the reference pictures" + cap +
            (", keep the same place as in the first reference picture" if ref else ", and replace the plain studio backdrop with the new place"))
    blank = f" {BLANK_PAPER}" if kiem_de.has_paper(img) else ""
    if kiem_de.public_place(img): blank += f" {PLAIN_SIGNS}"
    blank += reviewer_hint(key)
    tall = " " + faces.heights(present) if faces.heights(present) else ""
    lead = f"Animated feature film frame, widescreen cinematic composition, crisp sharp detail, strong readable character silhouettes, {o['style_en']}"
    rest = f"New scene: {img}.{tall}{blank}"
    # Hàng Vidgen từ chối lời tả quá PROMPT_MAX (28/12: 22/4108 khung quá dài sau khi thêm câu chiều cao): bỏ dần lời dặn chung, giữ cảnh và chiều cao.
    tries = [(lead, keep), (lead, keep.replace(cap, CAP_SHORT) if cap else keep), (LEAD_SHORT, keep.replace(cap, CAP_SHORT) if cap else keep), (LEAD_SHORT, KEEP_SHORT)]
    prompts = [f"{l}. {k}. {rest}" for l, k in tries]
    return next((p for p in prompts if len(p) <= PROMPT_MAX), prompts[-1]), refs[:3]


def via_api(key):
    return IMAGES_VIA == "vidgen" and (is_outfit(key) or (key.startswith("bai") and split(key)[1][0] != "c"))


def to_png(data, path):
    """JPEG từ thư viện Vidgen → PNG đúng 1920×1080 (khổ khung phim). Khổ khác thì báo lỗi, không lặng lẽ nhận ảnh nhỏ."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-i", "-", "-frames:v", "1", path + ".part.png"], input=data, capture_output=True, timeout=120)
    if r.returncode: raise RuntimeError("đổi sang PNG lỗi: " + r.stderr.decode(errors="ignore")[-200:])
    size = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", path + ".part.png"], capture_output=True, text=True).stdout.strip()
    if size != "1920,1080": raise RuntimeError(f"ảnh Vidgen khổ {size.replace(',', '×')}, cần 1920×1080")
    os.replace(path + ".part.png", path)


def lib_id(path):
    """Mã ảnh mẫu trong thư viện Vidgen; chưa có thì tải lên (PUT /images, thân là nguyên tệp)."""
    with open(path, "rb") as f: data = f.read()
    h = hashlib.md5(data).hexdigest()
    if h not in lib:
        lib[h] = call("PUT", "/images?title=" + urllib.parse.quote(os.path.basename(path)[:60]) + "&role=free", data)["id"]
        save(LIB, lib)
    return lib[h]


def urgent():
    """Mục người duyệt đã chê (gop_y.py): làm trước mọi mục khác."""
    return set(review.get("hints", {}))


def submit_image(key):
    prompt, refs = frame_parts(key)
    req = {"prompt": prompt, "ratio": "hd", "count": 1, "reference": [lib_id(r) for r in refs]}
    if key in urgent(): req["course"] = "english-idioms"            # Vidgen xếp theo thứ tự khoá thầy bấm ở trang quản trị; không khoá thì đứng sau các khoá
    if os.environ.get("LESSON_QUALITY") == "high": req.update(quality="high", negative_prompt=NEG_TOON[:500].rsplit(",", 1)[0])
    iid = call("POST", "/images", req)["ids"][0]
    st[key] = {**{k: v for k, v in st.get(key, {}).items() if k in ("tries", "rounds")}, "img": iid, "sent_at": time.time()}; save()
    print("gửi hàng Vidgen (FIT1)", key, iid, flush=True)


def image_failed(key, msg):
    old = st.get(key, {}); n = old.get("tries", 0) + 1
    rounds = old.get("rounds", 0) + (1 if n >= 3 else 0)             # như take(): hết 3 lượt thì nghỉ, soat.retry_errors cho thử lại sau
    st[key] = {"tries": n, **({"err": msg, "err_at": time.time()} if n >= 3 else {}), **({"rounds": rounds} if rounds else {})}; save()
    print("lỗi", key, msg[:300], flush=True)


QUEUE_WIDE = ("Thư viện tối đa", "hạn mức", "chưa được bật", "còn ")      # Vidgen từ chối vì cả hàng, không phải vì khung này


def send_frames(keys, room):
    """Gửi đến khi đủ `room` khung. Một khung bị từ chối (400) không chặn các khung sau; lỗi của cả hàng thì dừng vòng này, không đổ cho khung nào."""
    sent = refused = 0
    for k in keys:
        if sent >= room or refused >= 5: return
        try: submit_image(k); sent += 1
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "replace")[:300]
            if e.code != 400 or any(w in text for w in QUEUE_WIDE):
                print("hàng ảnh Vidgen lỗi, thử lại sau:", e, text, flush=True); return
            image_failed(k, "Vidgen từ chối: " + text); refused += 1


def pump_images(keys):
    """Khung phim bài qua hàng Vidgen: nhận ảnh đã xong, rồi gửi thêm khung làm được cho đủ API_INFLIGHT việc đang chờ.
    Gọi mỗi vòng của serve_keys và trong lúc chờ clip trên 232 (run), nên ảnh về không phải đợi clip xong."""
    if IMAGES_VIA != "vidgen": return
    try:
        flying = [k for k in keys if st.get(k, {}).get("img") and not st[k].get("file")]
        for k in [k for k in flying if held(k)]:                        # cảnh vừa bị giữ: ảnh đang vẽ dở không nhận
            st.pop(k); flying.remove(k); save()
            print("bỏ ảnh đang vẽ, cảnh chưa an toàn cho trẻ:", k, flush=True)
        if flying:
            ids, rows = [st[k]["img"] for k in flying], {}
            for n in range(0, len(ids), 200):                           # Vidgen 0.207: hỏi đúng các ảnh đang chờ, tối đa 200 mã một lần
                rows.update({r["id"]: r for r in (call("GET", "/images?ids=" + ",".join(ids[n:n + 200])) or {}).get("items") or []})
            for k in flying:
                r = rows.get(st[k]["img"])
                if r is None or r.get("state") == "failed":
                    image_failed(k, "Vidgen: " + ((r or {}).get("error") or "ảnh không còn trong thư viện")); continue
                if r.get("state") != "done": continue
                p = path_of(k); os.makedirs(os.path.dirname(p), exist_ok=True)
                try: to_png(call("GET", f"/images/{st[k]['img']}/file", raw=True), p)
                except RuntimeError as e: image_failed(k, str(e)); continue
                except OSError as e: print("chưa tải được", k, e, flush=True); continue      # thử lại vòng sau, không chặn khung khác
                dt = time.time() - st[k].get("sent_at", time.time())
                st[k] = {"file": p, "seed": seed_of(k), "img": st[k]["img"]}; save()
                print("xong", k, f"{dt:.0f}s (hàng Vidgen, FIT1)", flush=True)
        room = API_INFLIGHT - sum(1 for k in keys if st.get(k, {}).get("img") and not st[k].get("file"))
        ready = [k for k in keys if via_api(k) and not any(st.get(k, {}).get(x) for x in ("file", "img", "err")) and not blocked(k)]
        first = urgent()
        lane = API_INFLIGHT - sum(1 for k in keys if k in first and st.get(k, {}).get("img") and not st[k].get("file"))
        room = max(room, min(sum(1 for k in ready if k in first), lane))   # ảnh bị chê không chờ chỗ trống: thêm tối đa một đợt nữa
        send_frames(soat.order(ready, verdicts, md5, first), room)
    except OSError as e: print("hàng ảnh Vidgen lỗi, thử lại sau:", e, flush=True)


def body_for(key, shots):
    seed = seed_of(key)
    if key.startswith("bai"): return lesson_body(key, seed)
    if key.startswith("song-"):                                   # clip cho video bài hát «Leo's First Week» (song_clips.json): clip từ khung phim đã có
        c = json.load(open(os.path.join(HERE, "song_clips.json")))[key]
        prompt = c["prompt"].replace("The picture stays pure clean film footage from the first frame to the last.", "").strip()
        return {"kind": "clip", "size": "16:9", "seconds": c["sec"], "seed": seed, "image": b64(path_of(c["frame"])), "prompt": f"{prompt} {CLEAN}"}
    if key.startswith("fam-"):                                    # chân dung động trang giới thiệu (FAMILY)
        who = key[4:].rsplit("-", 1)[0]; base = live_books.base_of(who)
        version = key.rsplit("-", 1)[1]
        book = who != base                                        # nhân vật Book 2–35 (chân dung nv_<id>_b<N>)
        subject = live_books.subject_of(base) if book else FAMILY[who]
        if book:
            act = f"{live_books.act_of(who)}; {LOCKED}"
        elif version == "c1":                                       # bản đầu: ai cũng quay hai bên (thầy chê giống nhau)
            act = ("slowly turns its head to look to one side, then to the other side, then back to the camera, blinks slowly, the ears twitch and the tail curls softly"
                   if who == "marmalade" else
                   "slowly turns the head to look to one side, then to the other side, then back to the camera with a warm smile, blinks naturally and breathes softly")
        else:
            act = FAMILY_MOVE_MORE.get(version, {}).get(who, FAMILY_MOVE[who])
            if version in ("c4", "c5"): act += f"; {LOCKED}"
        pet = live_books.is_pet(base)
        pose = "sits in the same spot facing the camera" if pet else "stays standing in the same spot facing the camera"
        still = "" if pet or base == "alfie" else ", the arms stay relaxed at the sides"
        move = f"{subject.capitalize()} {pose} and gently comes alive: {act}{still}"
        p = (f"Animated feature film shot, smooth gentle animation, same character and art style as the picture. {move}. "
             f"Static camera, the plain warm studio backdrop stays the same, the whole character stays inside the frame. Nobody speaks, only quiet room tone. {CLEAN}")
        return {"kind": "clip", "size": "16:9", "seconds": 5, "seed": seed, "image": b64(path_of("nv_" + who)), "prompt": p}
    if key.startswith("set_"):                                    # tranh nền khuôn video (sets.py); hạt giống nằm trong khoá
        name, n = key[4:].rsplit("-", 1)
        return {"kind": "image", "size": "16:9", "seed": int(n), "quality": "high", "negative_prompt": SET_NEG, "prompt": f"{SET_LOOK}. {SETS[name]}"}
    if key.startswith("ss_"):                                     # cùng một cảnh ông và Rosie vẽ theo từng phong cách thầy rút gọn (11, 13, 17)
        look, gpa, kid = SAME[key[3:]]
        return {"kind": "image", "size": "16:9", "seed": seed, "quality": "high", "negative_prompt": NEG_TOON,
                "prompt": f"Animation still, widescreen, {look}. In a sunny English cottage garden {gpa} stands soaking wet while one small grey rain cloud pours only on him; {kid} stands completely dry beside him and looks up in surprise."}
    if key.startswith("nv_"):                                     # chân dung dàn nhân vật của cả bộ phim, phong cách phương án 21
        c = BY_KEY[key]; o = OPTIONS[20]
        style = f"Animated feature film frame, widescreen cinematic composition, crisp sharp detail, strong readable character silhouettes, {o['style_en']}."
        shot = "Character portrait, one character alone, centred, shown from head to knees, friendly characteristic pose, facing the camera, plain soft warm studio backdrop, clear sky indoors, no cloud, no rain"
        if c["ref"]:
            return {"kind": "edit", "size": IMAGE_SIZE, "seed": seed, "quality": "high", "negative_prompt": NEG_TOON, "image": b64(path_of(c["ref"])), "prompt": KEEP_ONLY[c["id"]]}
        body = {"kind": "image", "size": IMAGE_SIZE, "seed": seed, "prompt": f"{style} {shot}: {c['look']}."}
        if o.get("quality"): body.update(quality=o["quality"], negative_prompt=NEG_TOON)
        return body
    if key.startswith("opt"):
        n, part = int(key[3:5]), key[6:]; o = OPTIONS[n - 1]; real = o["kind"] == "real"
        if part[0] == "c" and part[1:].isdigit():
            c = FILMS[n][int(part[1:]) - 1]
            p = (f"Cinematic live-action film shot, real people with real skin texture. {o.get('look', '')} " if real
                 else f"Animated feature film shot, {o['style_en']}, smooth expressive animation. ")
            if c["en"]:
                p += f"{CLEAN} " + speech_prompt(c.get("before") or c["action"], c["voice"], c["en"],
                                                c.get("after") or "the characters react silently as the scene keeps moving")
            else:
                p += c["action"] + f". Rich natural sound. {CLEAN}"
            sec = max(c["sec"], soat.MAX_SECONDS) if c["en"] else c["sec"]
            return {"kind": "clip", "size": "16:9", "seconds": sec, "seed": seed, "image": b64(path_of(f"opt{n:02d}-{c['frame']}")), "prompt": p}
        if part == "den":
            text, ref = o["img_den"], None
        else:
            c = next(c for c in FILMS[n] if c["frame"] == part); text, ref = c["img"], c["ref"]
        style = f"{REAL} {o.get('look', '')}" if real else f"Animated feature film frame, widescreen cinematic composition, crisp sharp detail, strong readable character silhouettes, {o['style_en']}."
        if ref:
            body = {"kind": "ref" if part in ("T", "P") else "edit", "size": "16:9", "seed": seed, "image": b64(path_of(f"opt{n:02d}-{ref}")),   # T, P đổi cảnh nhiều: "edit" bắt giữ nguyên nên ra lại khung cũ
                    "prompt": f"{style} Keep the same characters, faces, hair, fur and art style as in the reference picture, and show a new scene: {text}."}
        else:
            body = {"kind": "image", "size": "16:9", "seed": seed, "prompt": f"{style} Scene: {text}."}
        if real: body.update(quality="high", negative_prompt=NEG)
        elif o.get("quality"): body.update(quality=o["quality"], negative_prompt=NEG_TOON)
        return body
    if key.startswith("cast-"):
        look = CAST[key[5:]][0]
        return {"kind": "image", "size": "9:16", "seed": seed, "prompt": f"{STYLE} Character portrait of {look}, friendly expression, facing the camera, plain bright pastel wall behind."}
    if key.startswith("f-"):
        s = shots[key[2:]]; who = s["who"][0]
        scene = s["frame"].format(**{k: v[0] for k, v in CAST.items()})
        keep = "the same cat" if who == "mochi" else "the same person with the same face, hair and clothes"
        return {"kind": "edit", "size": "9:16", "seed": seed, "image": b64(path_of("cast-" + who)),
                "prompt": f"{STYLE} Show {keep} as in the reference picture in a new scene: {scene}."}
    s = shots[key]
    return {"kind": "clip", "size": "9:16", "seconds": s["sec"], "seed": seed, "image": b64(path_of("f-" + key)), "prompt": prompt_for(s)}


PUMP = lambda key: None                                               # serve_keys đặt: việc làm được trong lúc chờ clip (while_waiting)


MODELS = {"clip": "LTX-2.5 22B distilled", "ref": "Qwen-Image-Edit-2511", "edit": "Qwen-Image-Edit-2511", "image": "Qwen-Image-2512"}


def made_by(path, kind):
    """Khổ thật của tệp, máy và mô hình đã sinh: kèm khi báo xong để trang Hàng đợi Vidgen hiện đúng (Vidgen 0.173)."""
    out = {"machine": "232", "model": MODELS.get(kind, kind)}
    size = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
                          capture_output=True, text=True).stdout.strip().split(",")
    if len(size) == 2 and all(x.isdigit() for x in size): out.update(width=int(size[0]), height=int(size[1]))
    return out


def run(job, key, shots):
    t0 = time.time()
    body = body_for(key, shots)
    g = genai({"op": "submit", "body": body})["view"]
    waited, held = None, True
    while g["state"] not in ("xong", "loi"):
        if g["state"] == "chay": waited = None
        elif waited is None: waited = time.time()
        elif held and time.time() - waited > HOLD_MAX:
            rotate(False); held = False; print("chờ quá lâu, trả lượt GPU:", key, g.get("note"), flush=True)
        time.sleep(25 if (key[:1].isupper() or "-c" in key) else 12)
        PUMP(key)
        beat(job, 0.5 if g["state"] == "chay" else 0.1, g.get("note") or g["state"])
        g = genai({"op": "status", "id": g["id"]})["view"]
    if g["state"] == "loi": raise RuntimeError(g.get("error") or "lỗi sinh")
    data = base64.b64decode(genai({"op": "file", "id": g["id"]})["b64"])
    p = path_of(key)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p + ".part", "wb").write(data); os.replace(p + ".part", p)
    return p, time.time() - t0, made_by(p, body["kind"])


def enqueue(keys):
    """Xếp một việc cho mỗi mục chưa có tệp và chưa có việc."""
    new = [k for k in keys if not st.get(k, {}).get("job") and not st.get(k, {}).get("file") and not via_api(k) and not awaiting_review(k)]
    if not new: return
    r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms phim mẫu · {k}", "group": "idiom-film-mau", "group_label": "English Idioms: phim mẫu",
                                          "media": media_of(k), "params": {"key": k}, "est_seconds": 200 if (k[:1].isupper() or "-c" in k) else 80, "gpu_plan": "share",
                                          "dedupe_key": dedupe(k)} for k in new]})
    got = r.get("jobs") or [r.get("job") or r]
    for k, j in zip(new, got):
        j = j.get("job") or j
        # trùng dedupe_key với việc đã huỷ (drop_unreviewed huỷ, nay cảnh qua kiểm) thì Vidgen trả lại việc đã huỷ: xếp lại, kẻo đứng mãi
        if j.get("state") == "cancelled": call("POST", f"/jobs/{j['id']}/retry", {})
        st[k] = {**st.get(k, {}), "job": j["id"]}
    save(); print("đã xếp", len(new), "việc", flush=True)


REVIVE_EVERY = 300                                               # hỏi danh sách việc hỏng nhiều nhất 5 phút một lần
REVIVE_AFTER = 1800                                              # cùng một mục thì cách nhau nửa giờ, kẻo việc hỏng thật quay liên tục trên GPU
revived = {"asked": 0.0}


def revive(keys, now=None):
    """Việc Vidgen đánh «failed» không bao giờ được giao lại, còn enqueue thấy mục đã có mã việc nên không xếp mới: mục đứng mãi
    (13/12/2026: 29 clip Book 2–35 «Worker mất tín hiệu» nằm hơn hai ngày). Xếp lại đúng việc đó. Mục đang nghỉ sau ba lượt lỗi (`err`)
    chờ soat.retry_errors; việc bị huỷ là quyết định của admin, không đụng. Trả số việc đã xếp lại."""
    now = time.time() if now is None else now
    if now - revived["asked"] < REVIVE_EVERY: return 0
    mine = {st[k]["job"]: k for k in keys if st.get(k, {}).get("job") and not st[k].get("file") and not st[k].get("err") and not via_api(k)}
    if not mine: return 0
    revived["asked"] = now
    try: jobs = (call("GET", "/jobs?state=failed&group=idiom-film-mau&limit=500") or {}).get("jobs") or []
    except OSError as e: print("không hỏi được việc hỏng:", e, flush=True); return 0
    n = 0
    for j in jobs:
        k = mine.get(j.get("id"))
        if not k or now - st[k].get("revived_at", 0) < REVIVE_AFTER: continue
        try: call("POST", f"/jobs/{j['id']}/retry", {})
        except OSError as e: print("không xếp lại được", k, e, flush=True); continue
        st[k]["revived_at"] = now; n += 1
        print("xếp lại việc hỏng", k, str(j.get("error") or "")[:120], flush=True)
    if mark_cancelled(mine) or n: save()
    return n


def mark_cancelled(mine):
    """Clip phim sách có việc bị huỷ trên Vidgen thì đánh dấu `huy` để admit không tính chỗ; không xếp lại. Admin xếp lại việc thì gỡ dấu.
    Hỏi theo mã từng việc: danh sách việc đã huỷ của nhóm đã quá 500 dòng. Trả True nếu có dấu đổi."""
    changed = False
    for job_id, k in mine.items():
        if not book_clip(k): continue
        try: job = call("GET", f"/jobs/{job_id}") or {}
        except OSError as e: print("không hỏi được việc", k, e, flush=True); continue
        cancelled = (job.get("job") or job).get("state") == "cancelled"
        if cancelled == bool(st[k].get("huy")): continue
        if cancelled: st[k]["huy"] = True; print("việc quay bị huỷ trên Vidgen, nhường chỗ cho cảnh kế:", k, flush=True)
        else: st[k].pop("huy")
        changed = True
    return changed


def dedupe(key):
    return f"idiom-film:v5:{key}:{seed_of(key)}"


def sweep(keys):
    """Mục đã có tệp nhưng nay phải dùng hạt giống khác: cất bản cũ sang tên khác (không xoá) để xếp việc lại."""
    for k in keys:
        if not st.get(k, {}).get("file") or not soat.stale(k, st, seeds): continue
        path = path_of(k)
        if os.path.exists(path):
            stem, ext = os.path.splitext(path)
            os.replace(path, f"{stem}.bo{st[k].get('seed', soat.SEED)}{ext}")
        st.pop(k); save()
        if awaiting_review(k): print("cất clip cũ", k, "— chờ người duyệt ảnh cảnh mới quay", flush=True)
        else: print("sinh lại", k, "hạt giống", seed_of(k), flush=True)


def unchecked(keys):
    """Mục đã sinh mà chưa soát bản hiện tại: khung trước (theo thứ tự dựng), clip sau."""
    def rank(k):
        part = k.rsplit("-", 1)[1]
        return len(FRAMES) if part[0] == "c" else FRAMES.index(part)
    todo = [k for k in keys if soat.checkable(k) and st.get(k, {}).get("file") and not soat.stale(k, st, seeds)
            and verdicts.get(k, {}).get("md5") != md5(k) and soat.gate(k, verdicts, md5) is None]
    return sorted(todo, key=rank)


def note(key, problems):
    """Hỏng hết một đợt: ghi một việc `idiom-note` trên trang Hàng đợi (không thợ nào nhận) để biết; máy tự làm lại sau, trừ clip đã thôi quay."""
    entry = verdicts.get(key)
    label = f"CẦN NGƯỜI XEM, đã quay hỏng {entry['fails']} lần" if soat.given_up(key, entry) else "SẼ TỰ LÀM LẠI"
    try:
        call("POST", "/jobs", {"jobs": [{"kind": "idiom-note", "label": f"{label} · {key}: {'; '.join(problems)}"[:120], "group": "idiom-film-mau",
                                          "group_label": "English Idioms: phim mẫu", "media": media_of(key), "params": {"key": key, "problems": problems},
                                          "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"idiom-note:{key}:{seed_of(key)}"}]})
    except OSError as e: print("không ghi được lời nhắc", key, e, flush=True)


noted = {"asked": 0.0}
NOTES_A_ROUND = 40                  # huỷ cả trăm việc một lượt thì chạm trần gọi mỗi phút, vòng gửi ảnh đứng theo


def close_notes(now=None):
    """Huỷ (không xoá) ghi chú «SẼ TỰ LÀM LẠI» của khung đã soát đạt và ghi chú cũ hơn của cùng một khung. Trả số ghi chú đã huỷ."""
    now = time.time() if now is None else now
    if now - noted["asked"] < REVIVE_AFTER: return 0
    noted["asked"] = now
    try: jobs = (call("GET", "/jobs?state=queued&group=idiom-film-mau&limit=500") or {}).get("jobs") or []
    except OSError as e: print("không hỏi được ghi chú:", e, flush=True); return 0
    mine = {}
    for j in jobs:
        key = (j.get("params") or {}).get("key")
        if j.get("kind") == "idiom-note" and key: mine.setdefault(key, []).append(j["id"])
    done = []
    for key, ids in mine.items():
        done += ids if soat.passed(key, verdicts, md5) else ids[:-1]
    n = 0
    for jid in done[:NOTES_A_ROUND]:
        try: call("DELETE", f"/jobs/{jid}"); n += 1
        except OSError as e:
            if getattr(e, "code", 0) != 409: print("không huỷ được ghi chú", jid, e, flush=True)      # 409: máy kia vừa đóng rồi
    if n: print("đã đóng", n, "ghi chú cũ", flush=True)
    return n


def adopt_scene(key, film):
    """Dùng ngay đề mới doi_canh vừa ghi: lời tả, số đầu phải thấy, và bỏ lệnh giữ vì nguy hiểm."""
    import doi_canh
    code, i = doi_canh.split(key)
    LESSON_FILMS[code]["shots"][i] = books.shots_of(film)[i]
    soat.EXPECT[key] = soat._e(*books.head(film, i))
    if HELD is not None: HELD.discard(key)                          # đề mới đã qua kiểm, không còn nguy hiểm cho trẻ


def rewrite_for_reviewer(key, reason, unsafe):
    """Người duyệt chê đến mức phải đổi đề. Viết không đạt thì giữ đề cũ, vẫn vẽ lại kèm lời chê."""
    try:
        import doi_canh
        film = doi_canh.rewrite(key, [reason], anew=unsafe)
        if film: adopt_scene(key, film); print("đổi đề theo người duyệt", key, flush=True)
    except Exception as e:
        print("chưa đổi được đề", key, type(e).__name__, str(e)[:200], flush=True)


def take_reviews():
    import book_gen
    def persist():
        save(); save(SEEDS, seeds); save(SOAT, verdicts); save(REVIEW, review)
    gop_y.take(sys.modules[__name__], call, lambda p: book_gen.chat(p, temperature=0.2, max_tokens=120), review, persist)


def redo_scene(key, problems):
    """Khung trượt hai lần cùng lý do hoặc từ 3 lần: đổi đề (doi_canh, chỉ phim Book 2–35), không chỉ đổi hạt giống (13–14/12/2026)."""
    try:
        import doi_canh                                             # bản chạy Book 1 không có: phim Book 1 viết tay
        entry = verdicts.get(key) or {}
        if not doi_canh.due(key, entry): return
        if problems == [soat.SCRIBBLE] and not soat.paper_scene(key):   # biển nền: viết lại cảnh hay đổi hạt giống không xoá được
            film, changed = doi_canh.plain_place(key, lambda k: soat.passed(k, verdicts, md5))
            keys = [f"{doi_canh.split(key)[0]}-{FRAMES[j]}" for j in changed]
            if not keys: return
        else:
            film, keys = doi_canh.rewrite(key, problems), [key]
    except Exception as e:                                          # Qwen bận hay viết không đạt: lần trượt sau thử lại
        print("chưa đổi được đề", key, type(e).__name__, str(e)[:200], flush=True); return
    if not film:
        print("chưa đổi được đề", key, "(Qwen không viết được cảnh đạt luật, hoặc không phải phim Book 2–35)", flush=True); return
    for k in keys: adopt_scene(k, film)
    entry["tries"] = 0
    entry.pop("lap", None); entry["problems"] = []                  # lý do cũ thuộc đề cũ
    if entry.get("review") and entry.get("woke", 0) < 3:           # cảnh mới chưa vẽ lần nào: vẽ luôn, không chờ hết giờ nghỉ (tối đa ba lần mỗi đợt)
        del entry["review"]; entry["woke"] = entry.get("woke", 0) + 1
        soat._redraw(verdicts, seeds, key, {k for k in st if st[k].get("file")}, include_self=True); save(SEEDS, seeds)
    save(SOAT, verdicts)
    print("đổi đề", key, flush=True)


def portraits(key):
    """[(tên, tệp chân dung)] các nhân vật người của khung phim Book 2–35; None: không phải khung như thế thì không so người."""
    try: import doi_canh
    except ImportError: return None                                 # bản chạy Book 1: phim viết tay, đã duyệt
    code, i = doi_canh.split(key)
    found = doi_canh.find(code) if i is not None else None
    if not found: return None
    shots = found[2]["shots"]
    who = shots[i]["who"] or (shots[1]["who"] if shots[i].get("ref") == "F" else []) or shots[0]["who"]          # cảnh có thể đổi người (bai660c, 01/01/2027); sửa từ khung F thì là người của khung F
    cast = [w for w in who if books.base(w) not in books.PETS]
    return [(BY_KEY["nv_" + books.base(w)]["name"], path_of("nv_" + w)) for w in cast if os.path.exists(path_of("nv_" + w))]


def soat_anh(key):
    """(danh sách lỗi, lỗi hành động nếu đó là lỗi duy nhất) của tệp đang dùng."""
    problems = soat.inspect(key, path_of(key))
    wrong = None
    if not problems and soat.action_due(key, verdicts.get(key)):
        why = soat.wrong_action(key, path_of(key))
        if why is not None: wrong = f"{soat.ACTION}: {why}"; problems = [wrong]
    if not problems and (people := portraits(key)) is not None: problems = soat.wrong_people(path_of(key), people) or soat.swapped_clothes(path_of(key), people)
    return problems, wrong


def dang_quay_phim(kind, hold):
    """Phim Book 2–35 đã hết giữ (không còn tệp chặn): giai đoạn quay, không vẽ lại ảnh."""
    return kind == "idiom-film-b" and not os.path.exists(hold)


SOAT_KY = "soat_ky3"                 # md5 của ảnh đã qua cả câu soát chặt (+ soát kích thước người, 17/12/2026; + đo từng cặp, 28/12/2026); đổi tên khi câu soát chặt hơn để soát lại từ đầu


def kiem_truoc_quay(key):
    """Thầy 16/12/2026: kiểm ảnh ngay trước khi quay; lỗi thì bỏ qua cảnh, không vẽ lại. False là máy soát không chạy được."""
    frame = needs(key)
    entry = verdicts.get(frame) or {}
    if not soat.passed(frame, verdicts, md5) or entry.get("human") or entry.get("md5") in (entry.get(SOAT_KY), entry.get("nghi_md5")): return True
    try:
        problems = soat_anh(frame)[0]
        doubts = [] if problems else soat.strict_faults(path_of(frame)) + soat.scale_faults(frame, path_of(frame)) + soat.size_faults(frame, path_of(frame))
    except Exception as e:
        print("không kiểm được ảnh", frame, f"{type(e).__name__}: {e}"[:300], flush=True); return False
    if problems: entry.update(ok=False, problems=problems, bo_qua=problems)
    elif doubts: entry.update(nghi_md5=entry["md5"], nghi=doubts)          # không quay; vẫn «đạt» để dựng video từ ảnh
    else: entry[SOAT_KY] = entry["md5"]
    save(SOAT, verdicts)
    print("kiểm trước khi quay", frame, "; ".join(problems or doubts) or "đạt", flush=True)
    return True


def verify(key):
    problems, wrong = soat_anh(key)
    soat.record(verdicts, seeds, key, md5(key), problems, {k for k in st if st[k].get("file")})
    save(SEEDS, seeds); save(SOAT, verdicts)
    print("soát", key, "; ".join(problems) or "đạt", flush=True)
    if problems and not wrong and not soat.KEEP_FRAMES: redo_scene(key, problems)   # sai hành động chỉ vẽ lại, không đổi đề
    if verdicts[key].get("review"): note(key, problems)


CLIP_AHEAD = int(os.environ.get("CLIP_AHEAD", "8"))                  # số clip phim sách cùng chờ trong hàng Vidgen
BOOK_FILMS = None


def book_clip(key):
    """Clip cảnh phim Book 2–35 (không tính chân dung cử động, phim Book 1)."""
    global BOOK_FILMS
    film, _, part = key.rpartition("-")
    if part[:1] != "c" or part[1:] not in ("1", "2", "3", "4"): return False
    if BOOK_FILMS is None: BOOK_FILMS = {code for d in books.load().values() for code in d.get("films", {})}
    return film in BOOK_FILMS


def awaiting_review(key):
    """Clip phim sách chỉ quay từ ảnh đang đạt và đã kiểm lại ngay trước khi quay (kiem_truoc_quay), hoặc đã có người bấm [Đạt]
    (thầy 16/12/2026, thay «chỉ quay cảnh người duyệt» ngày 13/12)."""
    if not book_clip(key): return False
    frame = needs(key)
    entry = verdicts.get(frame) or {}
    return not (soat.passed(frame, verdicts, md5) and (entry.get("human") or entry.get(SOAT_KY) == entry.get("md5")))


def drop_unreviewed(keys):
    """Huỷ (không xoá) việc đang chờ của clip mà cảnh chưa được duyệt, kể cả việc làm lại do góp ý. Clip đã quay thì giữ."""
    for k in [k for k in keys if st.get(k, {}).get("job") and not st[k].get("file") and awaiting_review(k)]:
        try: call("DELETE", f"/jobs/{st[k]['job']}")
        except OSError as e:
            if getattr(e, "code", 0) not in (404, 409): print("không huỷ được việc clip", k, e, flush=True); continue
        st.pop(k); save()
        print("ảnh cảnh chưa qua kiểm, bỏ việc quay", k, flush=True)


def drop_given_up(keys):
    """Huỷ việc đang chờ của clip đã quay hỏng đủ số lần (soat.given_up) và ghi cần người xem. Clip đang quay dở thì để quay nốt."""
    for k in [k for k in keys if book_clip(k) and st.get(k, {}).get("job") and not st[k].get("file") and soat.given_up(k, verdicts.get(k))]:
        try: call("DELETE", f"/jobs/{st[k]['job']}")
        except OSError as e:
            if getattr(e, "code", 0) != 404: print("không huỷ được việc clip", k, e, flush=True); continue
        st.pop(k); verdicts[k].update(review=True, review_at=time.time()); save(); save(SOAT, verdicts)
        print("thôi quay", k, f"sau {verdicts[k]['fails']} lần hỏng:", "; ".join(verdicts[k].get("problems") or []), flush=True)
        note(k, verdicts[k].get("problems") or [])


def admit(everything):
    """Danh sách việc của vòng này. Clip phim Book 2–35 đứng trước, chỉ vào khi ảnh cảnh đã qua kiểm (awaiting_review), mỗi lúc
    CLIP_AHEAD đoạn, kẻo hàng Vidgen nhận một lượt cả nghìn việc. Ảnh lỗi thì lấy cảnh kế tiếp."""
    clips = [k for k in dict.fromkeys(everything) if book_clip(k)]
    if not clips: return everything
    rest = [k for k in everything if k not in set(clips)]
    started = [k for k in clips if k in st and not st[k].get("huy") and (st[k].get("file") or not awaiting_review(k))]
    room = CLIP_AHEAD - sum(1 for k in started if not st[k].get("file") and not st[k].get("err"))
    new = []
    for k in clips:
        if len(new) >= room: break
        if k in st or held(k) or soat.given_up(k, verdicts.get(k)): continue
        if not kiem_truoc_quay(k): break                              # máy soát tắt: vòng sau thử lại
        if blocked(k): continue
        new.append(k)
    chosen = set(started) | set(new)
    return [k for k in clips if k in chosen] + rest


HELD = None


def held(key):
    """Khung, hoặc clip dựng từ khung, của cảnh phim sách mà trẻ em có thể gặp nguy: không vẽ đến khi viết lại (13/12/2026)."""
    global HELD
    if not key.startswith("bai") or "-" not in key: return False
    if HELD is None:
        try: import doi_canh; HELD = set(doi_canh.held())           # bản chạy Book 1 không có doi_canh: phim Book 1 viết tay
        except ImportError: HELD = set()
    film, part = split(key)
    if part[0] == "c" and part[1:].isdigit(): key = f"{film}-{FRAMES[int(part[1:]) - 1]}"
    return key in HELD


def blocked(key):
    """Mục chưa làm được: thiếu tệp phải có trước, hoặc khung nguồn chưa soát đạt."""
    if held(key): return "viết lại cảnh (trẻ em)"
    if awaiting_review(key): return "chờ kiểm ảnh cảnh"
    dep = needs(key)
    if dep and not os.path.exists(path_of(dep)): return dep
    return soat.gate(key, verdicts, md5)


def main():
    stage, names = sys.argv[1], sys.argv[2:] or list(IDIOMS)
    shots = {s["id"]: s for n in IDIOMS for s in IDIOMS[n]["shots"]}
    ids = [s["id"] for n in names for s in IDIOMS.get(n, {"shots": []})["shots"]]
    casts = ["cast-" + c for c in CAST]
    if stage == "cast": keys = casts
    elif stage == "frames": keys = casts + ["f-" + i for i in ids]  # chân dung còn thiếu đứng trước khung hình
    elif stage == "keys": keys = names                              # đúng danh sách, theo thứ tự (vd. A1 A2 f-D1)
    elif stage == "film-frames":
        full = [n for n in FILMS if len(FILMS[n]) == 4]
        first = [f"opt{n:02d}-den" for n in FILMS] + [f"opt{n:02d}-F" for n in FILMS if n not in full]   # đủ bảng chọn trước
        keys = first + [f"opt{n:02d}-{FILMS[n][i]['frame']}" for i in (1, 2, 3) for n in full]   # theo lớp: mọi khung mẫu có trước khung sửa
    elif stage == "film-clips": keys = [f"opt{n:02d}-c{i + 1}" for n in ([int(x) for x in names] if sys.argv[2:] else [m for m in FILMS if len(FILMS[m]) == 4]) for i in range(4)]
    else: keys = ids
    for k in RETAKE:
        if k in keys: st.pop(k, None)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
    try:
        if stage == "keys": serve_keys(keys, shots)
        else:
            todo = [k for k in keys if not st.get(k, {}).get("file")]
            enqueue(todo)
            while any(not st.get(k, {}).get("file") and not st.get(k, {}).get("err") for k in todo):
                pending = [k for k in todo if not st.get(k, {}).get("file") and not st.get(k, {}).get("err")]
                rotate(path_of(pending[0]).endswith(".mp4"))
                if not take(todo, shots, False): time.sleep(45)
    finally:
        rotate(False)
    print("XONG", stage, sum(1 for k in keys if st.get(k, {}).get("file")), "/", len(keys))


def arrange(pending):
    """Đưa việc của danh sách hiện tại lên đầu hàng, việc đầu tiên làm được đứng trước. Việc còn chờ của danh sách cũ xếp sau:
    nếu đứng trước, Vidgen giao chúng, thợ trả lại, việc giữ nguyên chỗ nên lần sau lại được giao đúng việc đó (05/12: 0 khung mới)."""
    mine = [st[k]["job"] for k in pending if st.get(k, {}).get("job")]   # clip chờ người duyệt không được xếp nên không có việc
    queued = (call("GET", "/jobs?state=queued&limit=500") or {}).get("jobs") or []
    rest = [j["id"] for j in sorted(queued, key=lambda j: j.get("rank") or 0) if j.get("kind") == KIND and j["id"] not in mine]
    if len(mine) + len(rest) > 1: call("POST", "/jobs/reorder", {"order": mine + rest})


def item_of(key):
    """Ô trong bảng «Chọn việc cho máy» mà việc này thuộc về."""
    return "portraits" if key.startswith("nv_") else "live" if key.startswith("fam-") else "film"


CLIP_BACKLOG = 4                                                    # chừng này clip dựng xong chưa soát thì soát trước khi dựng tiếp


def review_now(waiting):
    """Mục soát ngay ở đầu vòng: khung (clip và khung sau đang chờ nó); không có khung thì clip, khi đã dồn đủ CLIP_BACKLOG."""
    pictures = [k for k in waiting if "-c" not in k]
    return pictures or (waiting if len(waiting) >= CLIP_BACKLOG else [])


def while_waiting(busy, keys, check):
    """Một nhịp trong lúc chờ clip `busy` (có khi hơn một tiếng, 27/12/2026): nhận góp ý, bơm hàng ảnh, soát một khung.
    Không cất, không soát khung cùng cảnh với clip đang quay."""
    others = lambda ks: [k for k in ks if k.partition("-")[0] != busy.partition("-")[0]]
    try:
        if KIND == "idiom-film-b": take_reviews(); sweep(others(keys))
        pump_images(keys)
        check([k for k in others(unchecked(keys)) if "-c" not in k])
    except Exception as e: print("việc phụ trong lúc chờ clip lỗi, nhịp sau thử lại:", f"{type(e).__name__}: {e}"[:300], flush=True)     # đừng làm hỏng clip đang quay


def serve_keys(keys, shots):
    """Chạy mãi: soát → cất bản hỏng → xếp việc → làm. Soát clip (Whisper, vài phút) làm lúc không có việc sinh, hoặc khi dồn đủ CLIP_BACKLOG."""
    global PUMP
    if KIND == "idiom-film-b":
        import book_keys
        soat.KEEP_FRAMES = dang_quay_phim(KIND, book_keys.HOLD)
        if soat.KEEP_FRAMES: print("giai đoạn quay phim: không vẽ lại ảnh, ảnh lỗi thì bỏ qua", flush=True)
    failed, sent = {}, None                                         # mục máy soát vừa không chạy được: thử lại sau 10 phút
    def check(candidates):
        key = next((k for k in candidates if time.time() - failed.get(k, 0) > 600), None)
        if not key: return False
        try: verify(key)
        except Exception as e:
            failed[key] = time.time(); print("không soát được", key, f"{type(e).__name__}: {e}"[:300], flush=True)
        return True
    PUMP = lambda key: while_waiting(key, keys, check)
    everything = keys
    while True:
        drop_unreviewed(everything)
        drop_given_up(everything)
        allowed = mon_duoc_lam()
        keys = [k for k in admit(everything) if allowed is None or item_of(k) in allowed]
        if not keys:                                                # giáo trình khác, hoặc chưa tích món nào: trả GPU, đợi
            rotate(False); time.sleep(60); continue
        soat.retry_errors(st, time.time())
        if soat.retry_reviews(verdicts, seeds, {k for k in st if st[k].get("file")}, time.time()): save(SEEDS, seeds); save(SOAT, verdicts)
        sweep(keys)
        revive(keys)
        close_notes()
        if KIND == "idiom-film-b": take_reviews()                   # trang duyệt chỉ dựng từ phim Book 2–35
        sweep(keys)                                                 # khung vừa bị chê: cất và gửi vẽ ngay, đừng để đến sau clip kế tiếp
        pump_images(keys)
        waiting = unchecked(keys)
        if check(review_now(waiting)): continue
        try: enqueue(keys)
        except OSError as e: print("xếp việc lỗi, thử lại:", e, flush=True); time.sleep(60); continue
        pending = soat.order([k for k in keys if not st.get(k, {}).get("file") and not st.get(k, {}).get("err") and not via_api(k)], verdicts, md5)
        runnable = [k for k in pending if not blocked(k)]
        if not runnable:
            rotate(False)
            if not check(waiting): time.sleep(30 if IMAGES_VIA else 120)     # khung đang về từ hàng Vidgen: xem lại sớm
            continue
        want = [dedupe(k) for k in pending]
        if want != sent:                                            # việc làm được lên đầu, kẻo Vidgen cứ giao mãi một việc đang chờ khung
            try: arrange(pending); sent = want
            except OSError as e: print("không xếp lại được hàng:", e, flush=True)
        rotate(path_of(runnable[0]).endswith(".mp4"))
        if not take(keys, shots, True) and not check(waiting): time.sleep(45)


def take(todo, shots, only):
    """Xin một việc rồi làm; False là Vidgen chưa giao việc nào.

    Chỉ vào vòng xoay GPU khi việc kế tiếp là clip. Vòng xoay khiến Vidgen ngừng cấp ảnh và máy sinh ở chế độ video, nên giữ nó
    trong lúc chờ khung hình thì khung đứng mãi (sáng 04/12: 20 phút không vẽ được ảnh nào)."""
    try: c = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]})
    except OSError as e:                                             # mạng chập chờn (gồm HTTPError): đợi rồi xin lại, đừng chết
        print("xin việc lỗi, thử lại:", e, flush=True); time.sleep(15); return False
    j = c.get("job")
    if not j:
        print("chưa có việc:", c.get("reason"), flush=True); return False
    key = (j.get("params") or {}).get("key")
    if not key or " " in key:
        call("POST", f"/jobs/{j['id']}/fail", {"worker": WORKER, "error": "thiếu hoặc sai params.key", "retry": False}); return True
    if via_api(key):                                                 # việc 232 cũ của khung nay đi hàng ảnh Vidgen (FIT1): đóng, không chạy
        call("POST", f"/jobs/{j['id']}/done", {"worker": WORKER, "gpu_seconds": 0, "result": {"key": key, "moved": "hàng ảnh Vidgen (FIT1)"}})
        st.get(key, {}).pop("job", None); return True
    if only and key not in todo:                                     # chỉ làm đúng danh sách: video chờ thầy duyệt khung, khung khác chờ ảnh bài học xong
        call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "đang tạm nhường GPU cho ảnh bài học"}); time.sleep(60); return True
    if only and not soat.stale(key, st, seeds):                      # việc thừa của một mục đã có tệp
        call("POST", f"/jobs/{j['id']}/done", {"worker": WORKER, "gpu_seconds": 0, "result": {"key": key}}); return True
    dep = blocked(key)
    if dep:
        call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": f"chờ khung {dep}"}); print("chờ khung", dep, "cho", key, flush=True); time.sleep(60); return True
    try:
        p, dt, made = run(j["id"], key, shots)
        st[key] = {"job": j["id"], "file": p, "seed": seed_of(key)}; save(); print("xong", key, f"{dt:.0f}s", flush=True)
        if needs(key) in st and soat.stale(needs(key), st, seeds):   # khung nguồn bị chê trong lúc quay (while_waiting): clip này quay từ khung hỏng
            seeds[key] = soat.next_seed(key, seeds); save(SEEDS, seeds); print("quay lại", key, "vì khung nguồn vừa bị chê", flush=True)
        for attempt in range(5):                                     # tệp đã có; báo xong lỗi mạng thì thử lại, không sinh lại
            try: call("POST", f"/jobs/{j['id']}/done", {"worker": WORKER, "gpu_seconds": int(dt), "result": {"key": key, **made}}); break
            except OSError as e: print("báo xong lỗi:", e, flush=True); time.sleep(30)
        ship.upload(call, j["id"], p, WORKER)                         # để trang Hàng đợi của vidgen.vn phát được; lỗi chỉ ghi nhật ký
    except Exception as e:
        msg = f"{type(e).__name__}: {e}"[:300]
        print("lỗi", key, msg, flush=True)
        if "Không gọi được ComfyUI" in msg or "ssh 232" in msg:      # máy sinh đang khởi động lại để đổi chế độ, không phải lỗi của việc
            try: call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "chờ máy sinh sẵn sàng"})
            except Exception as e2: print("trả việc không được", e2, flush=True)
            time.sleep(45); return True
        old = st.get(key, {})
        n = old.get("tries", 0) + 1
        try: call("POST", f"/jobs/{j['id']}/fail", {"worker": WORKER, "error": msg, "retry": n < 3})
        except Exception as e2: print("báo lỗi không được", e2, flush=True)
        rounds = old.get("rounds", 0) + (1 if n >= 3 else 0)        # hết 3 lượt = một vòng; soat.retry_errors cho thử lại sau 30 phút
        st[key] = {"job": j["id"], "tries": n, **({"err": msg, "err_at": time.time()} if n >= 3 else {}), **({"rounds": rounds} if rounds else {})}; save(); time.sleep(30)
    return True


if __name__ == "__main__":
    main()
