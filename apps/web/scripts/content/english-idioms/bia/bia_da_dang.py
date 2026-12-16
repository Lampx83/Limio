"""Bìa Book 2–36 đa dạng (thầy 16/12/2026: «Sinh lại bìa… book nào cũng giống nhau, 2 ông cháu ngồi cùng 1 tư thế… có ảnh Rosie một mình,
có ảnh với nhân vật khác, có ảnh với pet»). Chạy trên 232:

    python3 bia_da_dang.py mau            # bốn bìa mẫu từ bìa Book 1 (thư mục ra ~/idiom-film/bia-v5)
    python3 bia_da_dang.py phim <Book>... # mỗi Book ba bìa ứng viên vẽ lại từ khung phim của Book đó theo nét bìa Book 1: bia-<n>-<khung>.png
    python3 bia_da_dang.py <số Book>...   # vẽ các bìa đó; tệp đã có thì bỏ qua

Giữ nét bìa Book 1 (mực nâu đậm, gạch bóng dày, màu nước đậm, giọt mực quanh mép giấy kem), vẫn là Rosie của bìa Book 1, nhưng bố cục mỗi Book một khác:
Rosie một mình, với ông, với pet, với người nhà và bạn. Qua Vidgen /images kèm bìa Book 1 làm ảnh mẫu.
"""
import json, os, sys, time, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
from vidgen import call

OUT = os.path.expanduser(os.environ.get("BIA_OUT", "~/idiom-film/bia-v5"))
CANDS = int(os.environ.get("CANDS", "3"))      # số bìa ứng viên mỗi Book (3 = cả ba khung)
COVER = os.environ.get("BIA1", os.path.expanduser("~/limio-test/b-auto-86/assets/art-frontis.webp"))
LIB = os.path.join(OUT, "thu-vien.json")

LOOK = ("Painted exactly in the style of the reference picture: a vintage storybook illustration with strong dark brown ink outlines and dense fine cross hatching, "
        "deep saturated watercolor colours, small dark ink splatters around a ragged painted edge, warm cream paper. "
        "A hand-drawn ink and watercolour illustration, not a photograph: no camera effects, no depth of field, no lens blur, no bokeh, no soft focus. "
        "The background is drawn with the same dark ink outlines, cross hatching and flat watercolour washes as the characters, and every part of the picture is equally crisp and detailed. "
        "Portrait cover composition, the painting fills the page with a ragged painted edge, no frame, no border. No text, no letters, no words anywhere.")
ROSIE = "the same little girl as in the reference picture (curly auburn hair, a green hair band, a red and white striped top and brown corduroy dungarees)"
WHO = {
    "arthur": "the same old grandfather as in the reference picture (white beard, flat tweed cap, green knitted sweater)",
    "biscuit": "the same scruffy brown and grey terrier dog as in the reference picture",
    "marmalade": "a plump ginger cat with white paws",
    "june": "a grandmother with a grey bun, round glasses and a floral apron",
    "oscar": "a nine-year-old boy with short sandy hair, round glasses and a blue jumper",
    "claire": "a woman in her late thirties with a brown bob and a mustard yellow cardigan",
    "ben": "a bearded man in his forties with rolled sleeves and a flour-dusted apron",
    "leo": "a young man in his twenties with a satchel and a long striped scarf",
    "joe": "a ruddy old farmer with a battered straw hat, a checked shirt and wellington boots",
    "pike": "a portly neighbour with a waxed moustache, a bow tie and a tweed waistcoat",
    "alfie": "a four-year-old boy in a yellow raincoat and red wellington boots",
}
SAMPLES = {
    3: "Rosie ALONE, laughing, at a village fair: she stands on tiptoe tossing a wooden ring at a row of bottles on a striped-cloth stall, bunting and a carousel behind her. Only the girl, no one else.",
    6: f"{ROSIE} kneels on a living-room rug with {WHO['marmalade']} batting at a huge tangled ball of red wool that wraps around the legs of an armchair; she is half laughing, half cross. No other people.",
    9: f"{ROSIE} stands on a stool at a kitchen table helping {WHO['june']} decorate a big round celebration cake with strawberries, paper streamers hanging from the ceiling; warm window light.",
    14: f"{ROSIE} in a sunny meadow holding a large magnifying glass up to her eye, peering at a daisy, while {WHO['biscuit']} sits beside her sniffing the grass; far hills and a hedge behind.",
}


def lib_id(path):
    lib = json.load(open(LIB)) if os.path.exists(LIB) else {}
    key = os.path.basename(path)
    if key not in lib:
        data = open(path, "rb").read()
        lib[key] = call("PUT", "/images?title=" + key[:50] + "&role=free", data)["id"]
        json.dump(lib, open(LIB, "w"))
    return lib[key]


FRAMES = os.path.expanduser("~/idiom-film/out-b/khung-bai")
BRIEF = ("You are briefing a children's-book illustrator. Describe this picture in 55 words or fewer as one English paragraph: each person (apparent age, hair, clothes, "
         "what they are doing), any animal, the place and the light. Use only what you can see. Do not mention text, signs, logos, pictures, films, cartoons or 3D.")
NEW = ("NEW picture with a completely different composition from the reference, painted in the reference's technique only: {desc} "
       "Paint the people with exactly the hair and clothes described here, not the reference's. Tall portrait cover page, the characters large, a lively moment.")


def candidates(book):
    """Ba khung phim của Book, ở ba bài khác nhau cho khác cảnh (chữ a–f là thành ngữ trong bài; F, T, P, den là các khung của một thành ngữ)."""
    first = 5 * (book - 1) + 1
    picks = [(first + 0, "b", "F"), (first + 2, "d", "F"), (first + 4, "a", "den")]
    return [f"bai{600 + n}{x}-{k}" for n, x, k in picks][:CANDS]


def describe(key):
    """Qwen (có mắt) tả khung phim thành lời dặn cho hoạ sĩ; lưu lại để không hỏi lại."""
    cache = os.path.join(OUT, "tả", key + ".txt")
    if os.path.exists(cache):
        return open(cache, encoding="utf-8").read()
    import base64, subprocess
    sys.path.insert(0, os.path.join(HERE, "..", "media"))
    import soat_tranh as st
    url, qkey = st.qwen()
    jpeg = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(FRAMES, key + ".png"), "-vf", "scale=1024:-2", "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "3", "-"],
                          capture_output=True, check=True, timeout=120).stdout
    body = {"model": "qwen3.5-35b-a3b-int4", "temperature": 0.2, "max_tokens": 300, "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()}}, {"type": "text", "text": BRIEF}]}]}
    import urllib.request
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Authorization": "Bearer " + qkey, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=600) as r:
        text = " ".join(json.loads(r.read())["choices"][0]["message"]["content"].split())
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    open(cache, "w", encoding="utf-8").write(text)
    return text


def redraw(book, key):
    dest = os.path.join(OUT, f"bia-{book}-{key}.png")
    if os.path.exists(dest) or not os.path.exists(os.path.join(FRAMES, key + ".png")):
        return
    desc = describe(key)
    r = call("POST", "/images", {"prompt": f"{LOOK} {NEW.format(desc=desc)}", "ratio": "3:4", "count": 1, "quality": "medium", "course": "english-idioms", "reference": [lib_id(COVER)]})
    wait(r["ids"][0], dest, f"{book}/{key}")


def wait(iid, dest, label):
    for _ in range(300):
        time.sleep(15)
        row = (call("GET", "/images?ids=" + iid).get("items") or [{}])[0]
        if row.get("state") == "done":
            open(dest, "wb").write(call("GET", f"/images/{iid}/file", raw=True)); print("xong", label, flush=True); return
        if row.get("state") == "failed":
            print("lỗi", label, row.get("error"), flush=True); return


def draw(n, scene, ratio="3:4"):
    dest = os.path.join(OUT, f"bia-{n}.png")
    if os.path.exists(dest):
        return
    prompt = f"{LOOK} NEW picture with a completely different composition from the reference: {scene}"
    r = call("POST", "/images", {"prompt": prompt, "ratio": ratio, "count": 1, "quality": "medium", "reference": [lib_id(COVER)]})
    wait(r["ids"][0], dest, str(n))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1:] == ["mau"]:
        for n, scene in SAMPLES.items():
            try: draw(n, scene)
            except urllib.error.HTTPError as e: print("bị từ chối", n, e.read().decode()[:200], flush=True)
    elif sys.argv[1:2] == ["phim"]:
        from concurrent.futures import ThreadPoolExecutor
        jobs = [(int(b), k) for b in sys.argv[2:] for k in candidates(int(b))]
        def one(j):
            try: redraw(*j)
            except urllib.error.HTTPError as e: print("bị từ chối", j, e.read().decode()[:200], flush=True)
        with ThreadPoolExecutor(4) as pool: list(pool.map(one, jobs))
