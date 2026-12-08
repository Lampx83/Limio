"""Tranh mực màu nước vẽ riêng cho cuốn sách (qua hàng đợi Vidgen, chạy trên server).

  HOME=<home có ~/.config/vidgen/limio-hsk-api.env> python3 art.py <thư mục ra> [mã ...]

Gửi mỗi tranh một lần, chờ xong thì tải PNG. Tranh đã có tệp thì bỏ qua; muốn vẽ lại phải sửa câu tả
(cùng một đề cho cùng một ảnh). Đề không được nhắc tới chữ viết: Vidgen từ chối.
"""
import json, os, sys, time, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "media")]
from vidgen import call

STYLE = ("fine brown ink linework with delicate hatching and warm translucent watercolor on cream paper, "
         "vintage storybook plate, rich lovingly drawn detail, edges of the painting fading softly into plain cream paper, "
         "a few ink splatters, sharp focus, natural paper texture")
NEG = ("bokeh, depth of field, photographic blur, 3d render, smooth gradient, glow, photo, anime, chibi, "
       "black page border, book spine, frame, text, letters, words, caption, logo, signboard, sign, label, watermark, signature")
ROSIE = "a little girl with curly auburn hair, a green headband, a red striped shirt and brown dungarees"
ARTHUR = "her grandfather with a white beard, a flat tweed cap and a green knitted sweater"
DOG = "a small scruffy sandy-brown dog"

# mã: (tỉ lệ, câu tả)
ART = {
    "ensemble": ("4:3", "a joyful still life gathered on a wooden table: a smiling chocolate chip cookie with round spectacles, a glossy red apple with a leaf, a tall wedge of holey cheese wearing a small golden crown, and a plump relaxed potato resting on a tiny cushion, surrounded by curling vines and blossoms"),
    "frontis": ("3:4", f"under a broad old apple tree heavy with red fruit, {ARTHUR} sits on a bench reading from a large open book to {ROSIE}, while {DOG} sleeps at their feet, a cottage garden with foxgloves around them"),
    "openbook": ("16:9", "a large old open book lying flat, with blank pages from which leaves, butterflies, a red apple, a cookie and a little wedge of cheese float gently upward in a swirl"),
    "watch": ("16:9", "an antique brass pocket watch on a chain beside a steaming porcelain teacup, a sharpened pencil and a sprig of lavender on a desk"),
    "road": ("16:9", "a winding country road climbing through patchwork hills toward a bright horizon, small round milestones along the way, a tiny girl with a satchel and a small dog setting out"),
    "inkwell": ("16:9", "a glass inkwell with a long goose feather quill, a stack of blank cream paper tied with ribbon and a few fallen autumn leaves"),
    "basket": ("16:9", "a woven picnic basket holding red apples, a wedge of holey cheese, round cookies and a few potatoes, a checked cloth spilling over the side"),
    "magnifier": ("16:9", "a brass magnifying glass lying across a pile of old folded parchment sheets sealed with red wax, an unlit candle stub and dried flowers beside them"),
    "lantern": ("16:9", "a curious little girl with curly auburn hair and a green headband holding up a lantern and peering into a tall dim library of old shelves"),
    "newsboy": ("3:4", "a lively nineteen twenties American city corner, a cheerful newsboy in a flat cap offering a bundle of folded papers to a smartly dressed man and woman, vintage motor cars and tall brick buildings behind"),
    "scribe": ("3:4", "an early medieval monk scribe in a stone monastery cell writing with a quill on parchment by candlelight, an arched window showing an apple orchard, pigments in little shells on the desk"),
    "harbour": ("3:4", "a busy nineteenth century harbour with tall sailing ships newly arrived from India, merchants in top hats inspecting open crates and sacks of spices on the quay, gulls overhead"),
    "parade": ("3:4", "a merry nineteen seventies Californian street parade, a float carrying an old sofa where relaxed people in bathrobes wave beside a vintage television set, a giant friendly potato mascot, palm trees and a laughing crowd with balloons"),
    "tailcookie": ("16:9", "a china plate of chocolate chip cookies beside a steaming cup of coffee on a folded blank paper, a pair of round spectacles"),
    "tailapple": ("16:9", "a red apple with two leaves resting on an open old parchment manuscript with blank pages, a burnt candle and a sprig of apple blossom"),
    "tailcheese": ("16:9", "a wooden tea chest and a coil of ship rope, small sacks of spices, a brass compass and a wedge of holey cheese"),
    "tailpotato": ("16:9", "a rounded nineteen seventies television set on thin wooden legs, a potato wearing tiny slippers lounging beside a remote control and a bowl of popcorn"),
    "taildog": ("16:9", f"{DOG} sitting proudly with a yellow pencil in its mouth beside a neat stack of blank paper and an apple"),
    "slumber": ("16:9", f"{DOG} curled up fast asleep on a small tower of old closed books, a half-eaten cookie beside its nose"),
}

# Tranh bìa Book 2–35 (thầy 09/12/2026: «design bìa cho tất cả các cuốn»), cùng khổ và phong cách tranh bìa Book 1 (frontis).
# Mỗi bìa một cảnh nhà Rosie gợi tên Book. Mẫu Book 2–5 gửi thầy duyệt trước; Book 6–35 chỉ vẽ sau khi thầy duyệt.
CLAIRE = "her mother with a chestnut ponytail and a mustard-yellow blazer"
BEN = "her father, a round-faced man with a short ginger beard, a teal checked shirt and a cream apron"
ALFIE = "her tiny brother with ginger curls in a green dinosaur onesie"
LEO = "her lanky young uncle with messy dark-blond hair, a pale blue shirt and a loosened coral tie"
OSCAR = "a nine-year-old boy with warm brown skin, short black curls, round glasses and a sky-blue hooded sweatshirt"
CAT = "a plump fluffy ginger cat with white paws"
COVERS = {
    2: f"a sunny little American main street in autumn, {ROSIE} skips along the pavement holding the hand of {ARTHUR}, {DOG} trotting ahead on a lead, a bakery with a striped awning, bicycles, a red mailbox and maple trees with falling leaves",
    3: f"a lively county fair at dusk, {ROSIE} on tiptoe about to toss a wooden ring at a game stall of bottles, {OSCAR} watching wide-eyed beside her, a Ferris wheel and strings of lanterns behind",
    4: f"a warm cosy farmhouse kitchen at suppertime, {BEN} sets a steaming pie on the table while {CLAIRE} pours lemonade, {ROSIE} and {ALFIE} lean in eagerly, {CAT} curled on the windowsill, potted herbs and a lamp glowing",
    5: f"a bustling small office with tall windows, {LEO} hurries between desks carrying a wobbling tower of paper folders and a mug, {ROSIE} visiting with a lunch box, telephones, filing cabinets and a potted plant",
}
ART.update({f"cover{n}": ("3:4", scene) for n, scene in COVERS.items()})


def main(out, want):
    os.makedirs(out, exist_ok=True)
    state_f = os.path.join(out, "state.json")
    state = json.load(open(state_f)) if os.path.exists(state_f) else {}
    keep = lambda: json.dump(state, open(state_f, "w"), indent=1)
    todo = [k for k in (want or ART) if not os.path.exists(os.path.join(out, k + ".png"))]
    for k in todo:
        ratio, scene = ART[k]
        if state.get(k, {}).get("scene") == scene and state[k].get("id"):
            continue
        try:
            r = call("POST", "/images", {"prompt": f"{scene}, {STYLE}", "ratio": ratio, "count": 1, "quality": "medium", "negative_prompt": NEG})
            state[k] = {"id": r["ids"][0], "scene": scene}
        except urllib.error.HTTPError as e:
            state[k] = {"error": f"{e.code} {e.read().decode()[:200]}", "scene": scene}
        keep()
        print(k, state[k].get("id") or state[k]["error"], flush=True)
    while True:
        pend = {state[k]["id"]: k for k in todo if state[k].get("id") and not os.path.exists(os.path.join(out, k + ".png"))}
        if not pend:
            break
        try:
            by = {i["id"]: i for i in call("GET", "/images").get("items", [])}
            for iid, k in pend.items():
                it = by.get(iid)
                if not it or it["state"] in ("queued", "running", "processing", "pending"):
                    continue
                if it["state"] not in ("done", "ready", "succeeded", "completed"):
                    state[k] = {"error": it.get("error", it["state"]), "scene": state[k]["scene"]}; keep()
                    print(k, "lỗi", state[k]["error"], flush=True)
                    continue
                data = call("GET", f"/images/{iid}/file", raw=True)
                open(os.path.join(out, k + ".png"), "wb").write(data)
                print(k, "xong", len(data), flush=True)
        except Exception as e:  # mạng chập chờn: thử lại vòng sau
            print("thử lại:", e, flush=True)
        time.sleep(20)
    print("HẾT", flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
