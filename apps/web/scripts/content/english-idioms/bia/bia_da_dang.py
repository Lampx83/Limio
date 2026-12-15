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

OUT = os.path.expanduser("~/idiom-film/bia-v5")
COVER = os.environ.get("BIA1", os.path.expanduser("~/limio-test/b-auto-86/assets/art-frontis.webp"))
LIB = os.path.join(OUT, "thu-vien.json")

LOOK = ("Painted exactly in the style of the reference picture: a vintage storybook illustration with strong dark brown ink outlines and dense fine cross hatching, "
        "deep saturated watercolor colours, small dark ink splatters around a ragged painted edge, warm cream paper, everything sharp and detailed. "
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
REDRAW = ("Redraw the FIRST reference picture (a film still) as a vintage storybook cover illustration, painted exactly in the style of the SECOND reference picture: "
          "strong dark brown ink outlines with dense fine cross hatching, deep saturated watercolour, small dark ink splatters around a ragged painted edge, warm cream paper, sharp and detailed. "
          "Keep everything that is in the first picture: the same characters with their faces, hair and clothes, the same animals, the same place and the same action, "
          "but recompose it as a tall portrait page with the characters large. Do NOT copy the grandfather, the girl, the bench or the tree of the second picture; take only its painting style. "
          "No text, no letters, no words anywhere, no frame, no border.")


def candidates(book):
    """Ba khung phim của Book: lấy ở ba bài khác nhau cho khác cảnh (chữ a–f là thành ngữ trong bài, F/den là khung chính)."""
    first = 5 * (book - 1) + 1
    picks = [(first + 0, "b", "F"), (first + 2, "d", "F"), (first + 4, "a", "den")]
    return [f"bai{600 + n}{x}-{k}" for n, x, k in picks]


def redraw(book, key):
    dest = os.path.join(OUT, f"bia-{book}-{key}.png")
    src = os.path.join(FRAMES, key + ".png")
    if os.path.exists(dest) or not os.path.exists(src):
        return
    r = call("POST", "/images", {"prompt": REDRAW, "ratio": "3:4", "count": 1, "quality": "medium", "reference": [lib_id(src), lib_id(COVER)]})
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
