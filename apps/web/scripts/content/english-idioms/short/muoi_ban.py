"""Mười kiểu video dọc 1080×1920 cho một thành ngữ, để chọn kiểu (10/12/2026). Mẫu: thẻ 601e «a piece of cake».

    python3 muoi_ban.py <thư mục làm việc>

Chạy ở máy có Pillow và phông Georgia: vẽ các lớp chữ vào <thư mục>/lop/ và viết <thư mục>/chay.sh.
Chép cả thư mục (kèm 4 clip gốc, phim.mp4, tranh.webp, the-truoc.png, the-sau.png, doc.mp3) sang máy chủ rồi chạy `sh chay.sh`
trong ảnh có ffmpeg; chỉ dùng CPU. Kết quả ở <thư mục>/ra/.

Clip gốc được cắt ngay sau chữ cuối của câu thoại: máy sinh hay đọc luôn câu dặn «After that nobody speaks…»,
tắt tiếng đoạn đó thì miệng vẫn mấp máy.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = "/System/Library/Fonts/Supplemental"
W, H, FPS = 1080, 1920, 24
GREEN, CREAM, GOLD, DEEP_GOLD, PAPER, INK = "#14332F", "#EDE6D3", "#F2C75C", "#B08A3E", "#FFF9EC", "#14332F"
IDIOM, IPA = "a piece of cake", "/ə ˌpiːs əv ˈkeɪk/"
MEANING = "something very easy to do"
EXAMPLES = ["The exam was a piece of cake.", "Don't worry; fixing it is a piece of cake.", "Cooking this simple soup is a piece of cake."]

# a, b: đoạn lấy trong clip gốc (b ngay sau chữ cuối câu). left, right: tâm ngang của hai nhân vật (px, clip rộng 1920).
# words: mốc từng chữ do Whisper nghe được trên clip gốc.
SHOTS = {
    1: dict(a=1.35, b=4.62, who="right", left=660, right=1370, text="Look, this puzzle really is a piece of cake!",
            words=[1.60, 2.34, 2.52, 2.88, 3.18, 3.60, 3.78, 4.00, 4.22]),
    2: dict(a=1.30, b=4.46, who="left", left=540, right=1340, text="So easy! I finished it in one minute.",
            words=[1.56, 2.14, 2.84, 3.16, 3.48, 3.70, 3.80, 4.02]),
    3: dict(a=1.50, b=5.15, who="right", left=560, right=1400, text="Oscar, that puzzle was a piece of cake!",
            words=[1.78, 2.56, 2.96, 3.42, 3.72, 3.88, 4.14, 4.42]),
    4: dict(a=1.60, b=4.52, who="right", left=640, right=1090, right_end=970, text="Climbing this tree is a piece of cake.",
            words=[1.92, 2.56, 2.74, 3.10, 3.42, 3.54, 3.86, 4.08]),
}
END_SECONDS = 3.0


def length(i):
    return round((SHOTS[i]["b"] - SHOTS[i]["a"]) * FPS) / FPS


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


BOLD = lambda size: font("Georgia Bold.ttf", size)
PLAIN = lambda size: font("Georgia.ttf", size)
ITALIC = lambda size: font("Georgia Italic.ttf", size)


def layer(colour=None):
    return Image.new("RGBA", (W, H), colour or (0, 0, 0, 0))


def wrap(d, text, f, width):
    lines, line = [], ""
    for word in text.split():
        longer = (line + " " + word).strip()
        if d.textlength(longer, font=f) <= width or not line:
            line = longer
        else:
            lines.append(line)
            line = word
    return lines + [line]


def centred(d, y, text, f, fill, width=W - 140, gap=1.25):
    for line in wrap(d, text, f, width):
        d.text((W / 2, y), line, font=f, fill=fill, anchor="mm")
        y += f.size * gap
    return y


def subtitle(text, y, size=62, width=900):
    """Phụ đề trên nền tối bo góc; chữ thuộc thành ngữ tô vàng. y là tâm khối chữ."""
    img = layer()
    d = ImageDraw.Draw(img)
    f = BOLD(size)
    lines = wrap(d, text, f, width)
    step = int(size * 1.32)
    top = y - step * len(lines) // 2
    widest = max(d.textlength(line, font=f) for line in lines)
    d.rounded_rectangle((W / 2 - widest / 2 - 30, top - 18, W / 2 + widest / 2 + 30, top + step * len(lines) + 10), 28, fill=(10, 20, 18, 190))
    words = text.split()
    clean = [w.strip(",.!?").lower() for w in words]
    key = IDIOM.split()
    gold = set()
    for i in range(len(clean) - len(key) + 1):
        if clean[i:i + len(key)] == key:
            gold.update(range(i, i + len(key)))
    n = 0
    for row, line in enumerate(lines):
        x = W / 2 - d.textlength(line, font=f) / 2
        for word in line.split():
            d.text((x, top + row * step + step / 2), word, font=f, fill=GOLD if n in gold else "white", anchor="lm")
            x += d.textlength(word + " ", font=f)
            n += 1
    return img


def badge(y=170):
    img = layer()
    d = ImageDraw.Draw(img)
    f = BOLD(70)
    half = d.textlength(IDIOM, font=f) / 2 + 40
    d.rounded_rectangle((W / 2 - half, y - 62, W / 2 + half, y + 62), 62, fill=(20, 51, 47, 225))
    d.text((W / 2, y), IDIOM, font=f, fill=GOLD, anchor="mm")
    d.text((W / 2, 1835), "limio.vn", font=BOLD(36), fill=(255, 255, 255, 215), anchor="mm", stroke_width=3, stroke_fill=(0, 0, 0, 130))
    return img


def rounded_picture(page, path, y, width):
    art = Image.open(path).convert("RGB")
    art = art.resize((width, round(width * art.height / art.width)), Image.LANCZOS)
    mask = Image.new("L", art.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, art.width - 1, art.height - 1), 32, fill=255)
    page.paste(art, ((W - width) // 2, y), mask)
    return art.height


def draw_layers(work):
    out = os.path.join(work, "lop")
    os.makedirs(out, exist_ok=True)
    save = lambda img, name: img.save(os.path.join(out, name + ".png"))
    picture = os.path.join(work, "tranh.webp")

    save(badge(), "ten")
    for i, s in SHOTS.items():
        save(subtitle(s["text"], 1430), f"phude{i}")                       # phủ kín
        save(subtitle(s["text"], 1262, 46, 960), f"phude-giua{i}")         # đè đáy phim ở kiểu khung giữa
        save(subtitle(s["text"], 960, 52, 940), f"phude-doi{i}")           # giữa hai nửa
        save(subtitle(s["text"], 1760, 50, 940), f"phude-day{i}")          # đáy màn hình

    # 01: khung giữa
    bg = layer(GREEN)
    d = ImageDraw.Draw(bg)
    d.text((W / 2, 235), "Can you guess what it means?", font=ITALIC(52), fill=CREAM, anchor="mm")
    d.text((W / 2, 360), IDIOM, font=BOLD(104), fill=GOLD, anchor="mm")
    d.line((W / 2 - 90, 455, W / 2 + 90, 455), fill=DEEP_GOLD, width=6)
    rounded_picture(bg, picture, 1385, 560)
    d.text((W / 2, 1790), "limio.vn", font=BOLD(40), fill=CREAM, anchor="mm")
    save(bg, "nen-giua")

    # 04: hai nửa — viền vàng quanh người đang nói, nửa kia tối đi
    for side, top in (("tren", 0), ("duoi", 960)):
        img = layer()
        d = ImageDraw.Draw(img)
        other = 960 - top
        d.rectangle((0, other, W, other + 959), fill=(0, 0, 0, 105))
        d.rectangle((5, top + 5, W - 6, top + 954), outline=GOLD, width=10)
        save(img, "noi-" + side)

    # 05: ba khung truyện
    bg = layer(GREEN)
    d = ImageDraw.Draw(bg)
    d.text((W / 2, 78), IDIOM, font=BOLD(78), fill=GOLD, anchor="mm")
    for n, y in enumerate((150, 738, 1326), 1):
        d.rounded_rectangle((0, y, W - 1, y + 575), 0, fill="#1F453F")
        d.text((W / 2, y + 288), str(n), font=BOLD(150), fill="#3C6A61", anchor="mm")
    save(bg, "nen-truyen")
    for row, y in enumerate((150, 738, 1326)):
        i = (1, 2, 4)[row]
        save(subtitle(SHOTS[i]["text"], y + 505, 44, 940), f"phude-truyen{i}")

    # 06: toàn cảnh trên, cận cảnh dưới
    bg = layer(GREEN)
    d = ImageDraw.Draw(bg)
    d.text((W / 2, 105), IDIOM, font=BOLD(84), fill=GOLD, anchor="mm")
    d.text((W / 2, 1884), "limio.vn", font=BOLD(30), fill=CREAM, anchor="mm")
    save(bg, "nen-can")
    for i, s in SHOTS.items():
        save(subtitle(s["text"], 818, 44, 960), f"phude-can{i}")

    # 07: đố ba đáp án
    choices = ["something very sweet to eat", "something very easy to do", "a small present for a friend"]

    def quiz(count=None, answer=False):
        img = layer((8, 18, 16, 205))
        d = ImageDraw.Draw(img)
        d.text((W / 2, 330), "What does", font=ITALIC(60), fill=CREAM, anchor="mm")
        d.text((W / 2, 445), IDIOM, font=BOLD(96), fill=GOLD, anchor="mm")
        d.text((W / 2, 560), "mean?", font=ITALIC(60), fill=CREAM, anchor="mm")
        for k, (letter, text) in enumerate(zip("ABC", choices)):
            y = 720 + k * 200
            right = answer and k == 1
            d.rounded_rectangle((80, y, W - 80, y + 160), 36, fill="#2E7D4F" if right else PAPER, outline=GOLD, width=6)
            d.ellipse((115, y + 38, 199, y + 122), fill=GOLD if right else GREEN)
            d.text((157, y + 80), letter, font=BOLD(46), fill=GREEN if right else CREAM, anchor="mm")
            d.text((235, y + 80), text, font=BOLD(42) if right else PLAIN(42), fill="white" if right else INK, anchor="lm")
        if count:
            d.ellipse((W / 2 - 110, 1385, W / 2 + 110, 1605), outline=GOLD, width=12)
            d.text((W / 2, 1495), str(count), font=BOLD(120), fill="white", anchor="mm")
        if answer:
            d.text((W / 2, 1480), "B it is!", font=BOLD(80), fill=GOLD, anchor="mm")
        return img

    for n in (3, 2, 1):
        save(quiz(count=n), f"do{n}")
    save(quiz(answer=True), "do-dap")

    # 08: chữ to chạy từng từ — mỗi cụm tối đa 3 chữ, chữ đang nói tô vàng
    measure = ImageDraw.Draw(layer())
    for i, s in SHOTS.items():
        words = s["text"].split()
        groups, g = [], []
        for k, word in enumerate(words):
            g.append(k)
            if len(g) == 3 or word[-1] in ",!?." or k == len(words) - 1:
                groups.append(g)
                g = []
        for g in groups:
            for current in g:
                img = layer()
                d = ImageDraw.Draw(img)
                size = 130
                shown = [words[k].upper() for k in g]
                while max(measure.textlength(w, font=BOLD(size)) for w in shown) > W - 160:
                    size -= 6
                y = 1270
                for k, word in zip(g, shown):
                    d.text((W / 2, y), word, font=BOLD(size), fill=GOLD if k == current else "white", anchor="mm", stroke_width=10, stroke_fill="#0A1412")
                    y += int(size * 1.18)
                save(img, f"chu{i}-{current}")

    # 09: tranh mực và ba ví dụ
    bg = layer(PAPER)
    d = ImageDraw.Draw(bg)
    d.text((W / 2, 160), IDIOM, font=BOLD(100), fill=INK, anchor="mm")
    d.text((W / 2, 262), IPA, font=font("Arial Unicode.ttf", 46), fill="#7A746A", anchor="mm")
    d.line((W / 2 - 90, 940, W / 2 + 90, 940), fill=DEEP_GOLD, width=6)
    centred(d, 1015, MEANING, BOLD(56), INK)
    d.text((W / 2, 1835), "limio.vn", font=BOLD(40), fill=DEEP_GOLD, anchor="mm")
    save(bg, "nen-tranh")
    for k, text in enumerate(EXAMPLES):
        img = layer()
        d = ImageDraw.Draw(img)
        y = 1150 + k * 200
        d.rounded_rectangle((70, y, W - 70, y + 170), 34, fill="white", outline="#E3D3AE", width=4)
        d.ellipse((105, y + 55, 165, y + 115), fill=GREEN)
        d.text((135, y + 85), str(k + 1), font=BOLD(34), fill=CREAM, anchor="mm")
        lines = wrap(d, text, ITALIC(42), 760)
        for n, line in enumerate(lines):
            d.text((200, y + 85 + (n - (len(lines) - 1) / 2) * 54), line, font=ITALIC(42), fill="#3B362F", anchor="lm")
        save(img, f"vidu{k + 1}")

    # 10: lật thẻ
    bg = layer(GREEN)
    d = ImageDraw.Draw(bg)
    d.text((W / 2, 1830), "limio.vn", font=BOLD(40), fill=CREAM, anchor="mm")
    save(bg, "nen-the")

    def words_over(top, bottom, count=None):
        img = layer()
        d = ImageDraw.Draw(img)
        centred(d, 380, top, BOLD(76), GOLD)
        centred(d, 1420, bottom, ITALIC(52), CREAM)
        if count:
            d.text((W / 2, 1590), str(count), font=BOLD(150), fill="white", anchor="mm")
        return img

    for n in (3, 2, 1):
        save(words_over("Guess the idiom!", "What does it mean?", n), f"the-dem{n}")
    save(words_over("Guess the idiom!", "What does it mean?"), "the-hoi")
    save(words_over("Very easy!", "30 idioms in one box of cards."), "the-dap")

    # màn kết chung
    bg = layer(GREEN)
    d = ImageDraw.Draw(bg)
    d.text((W / 2, 500), IDIOM, font=BOLD(104), fill=GOLD, anchor="mm")
    centred(d, 650, "= " + MEANING, PLAIN(58), CREAM)
    h = rounded_picture(bg, picture, 790, 860)
    d.text((W / 2, 790 + h + 150), "Watch the whole story", font=ITALIC(50), fill=CREAM, anchor="mm")
    d.text((W / 2, 790 + h + 245), "limio.vn", font=BOLD(66), fill=GOLD, anchor="mm")
    save(bg, "ket")


ENCODE = f"-c:v libx264 -preset veryfast -crf 22 -pix_fmt yuv420p -r {FPS} -c:a aac -b:a 128k -ar 48000 -ac 2 -movflags +faststart"
VOICE = "loudnorm=I=-16:TP=-1.5,aresample=48000"


def clip(i):
    return f"-ss {SHOTS[i]['a']} -t {length(i):.4f} -i bai601e-c{i}.mp4"


def still(name, seconds):
    return f"-loop 1 -framerate {FPS} -t {seconds:.3f} -i lop/{name}.png"


def run(inputs, graph, seconds, out):
    return f"ffmpeg -v error -y {' '.join(inputs)} -filter_complex \"{graph}\" -map '[v]' -map '[a]' -t {seconds:.4f} {ENCODE} seg/{out}.mp4"


def voice(i, source=0):
    d = length(i)
    return f"[{source}:a]{VOICE},afade=t=in:d=0.04,afade=t=out:st={d - 0.09:.3f}:d=0.09[a]"


def at(centre):
    return max(0, min(1920 - 576, centre - 288))


def full_x(i, smooth):
    """Khung dọc 576×1024: mở đầu ở người nghe, tới lúc nói thì sang người nói (cắt thẳng, hoặc lia 0,5 giây)."""
    s = SHOTS[i]
    other = "left" if s["who"] == "right" else "right"
    listener, speaker = at(s[other]), at(s[s["who"]])
    turn = max(0.45, s["words"][0] - s["a"] + 0.1)
    drift = f"+({at(s['right_end'])}-{speaker})*t/{length(i):.3f}" if "right_end" in s else ""
    if not smooth:
        return f"if(lt(t,{turn:.2f}),{listener},{speaker}{drift})"
    p = f"clip((t-{turn - 0.25:.2f})/0.55,0,1)"
    return f"{listener}+({speaker}{drift}-{listener})*{p}*{p}*(3-2*{p})"


def full(i, kind, subtitles=True):
    """Một cảnh phủ kín màn hình: 'cat' (cắt qua người nói), 'lia' (lia máy), 'chu' (chữ to từng từ)."""
    s, d = SHOTS[i], length(i)
    inputs = [clip(i), still("ten", d)]
    graph = f"[0:v]fps={FPS},crop=576:1024:x='{full_x(i, kind == 'lia')}':y=0,scale={W}:{H}:flags=lanczos,unsharp=5:5:0.6,setsar=1[f];[f][1:v]overlay=0:0[b0]"
    last = "b0"
    if kind == "chu":
        times = [max(0.0, t - s["a"] - 0.05) for t in s["words"]] + [d]
        for k in range(len(s["words"])):
            inputs.append(still(f"chu{i}-{k}", d))
            graph += f";[{last}][{len(inputs) - 1}:v]overlay=0:0:enable='gte(t,{times[k]:.2f})*lt(t,{times[k + 1]:.2f})'[w{k}]"
            last = f"w{k}"
    else:
        inputs.append(still(f"phude{i}", d))
        graph += f";[{last}][2:v]overlay=0:0:enable='gte(t,{max(0, s['words'][0] - s['a'] - 0.15):.2f})'[b1]"
        last = "b1"
    graph += f";[{last}]format=yuv420p[v];" + voice(i)
    return run(inputs, graph, d, f"{kind}{i}")


def middle(i):
    d = length(i)
    inputs = [still("nen-giua", d), clip(i), still(f"phude-giua{i}", d)]
    graph = f"[1:v]fps={FPS},crop=1366:1024:277:0,scale={W}:810:flags=lanczos,setsar=1[f];[0:v][f]overlay=0:510[b];[b][2:v]overlay=0:0,format=yuv420p[v];" + voice(i, 1)
    return run(inputs, graph, d, f"giua{i}")


def split(i):
    """Hai nửa: nhân vật bên trái của phim lên trên, bên phải xuống dưới; người đang nói có viền vàng."""
    s, d = SHOTS[i], length(i)
    cx = lambda c: max(0, min(1920 - 760, c - 380))
    if i == 4:
        top = f"crop=760:676:{cx(s['left'])}:y='clip(220+130*t/{d:.2f},0,348)'"
        bottom = f"crop=760:676:x='{cx(1090)}-100*t/{d:.2f}':y='clip(20+150*t/{d:.2f},0,348)'"
    else:
        top = f"crop=760:676:{cx(s['left'])}:140"
        bottom = f"crop=760:676:{cx(s['right'])}:170"
    inputs = [clip(i), still("noi-tren" if s["who"] == "left" else "noi-duoi", d), still(f"phude-doi{i}", d)]
    graph = (f"[0:v]fps={FPS},split[p][q];[p]{top},scale={W}:960:flags=lanczos,setsar=1[t];[q]{bottom},scale={W}:960:flags=lanczos,setsar=1[u];"
             f"[t][u]vstack[s];[s][1:v]overlay=0:0[b];[b][2:v]overlay=0:0,format=yuv420p[v];") + voice(i)
    return run(inputs, graph, d, f"doi{i}")


def comic():
    """Ba khung xếp dọc, mỗi khung giữ nguyên 16:9, lần lượt chạy rồi đứng yên."""
    order = (1, 2, 4)
    total = sum(length(i) for i in order) + 0.6
    inputs = [still("nen-truyen", total)] + [clip(i) for i in order] + [still(f"phude-truyen{i}", total) for i in order]
    graph, last, start = "", "0:v", 0.0
    for row, i in enumerate(order):
        d, y = length(i), (150, 738, 1326)[row]
        graph += f"[{row + 1}:v]fps={FPS},scale={W}:576,setsar=1,tpad=stop_mode=clone:stop_duration={total:.2f},setpts=PTS+{start:.4f}/TB[p{row}];"
        graph += f"[{last}][p{row}]overlay=0:{y}:eof_action=repeat:enable='gte(t,{start:.4f})'[o{row}];"
        graph += f"[o{row}][{len(order) + 1 + row}:v]overlay=0:0:enable='gte(t,{start:.4f})*lt(t,{start + d:.4f})'[s{row}];"
        last, start = f"s{row}", start + d
    for row, i in enumerate(order):
        graph += f"[{row + 1}:a]{VOICE},afade=t=out:st={length(i) - 0.09:.3f}:d=0.09[a{row}];"
    graph += f"[{last}]format=yuv420p[v];[a0][a1][a2]concat=n=3:v=0:a=1,apad[a]"
    return run(inputs, graph, total, "truyen")


def close_up(i):
    s, d = SHOTS[i], length(i)
    centre = s[s["who"]]
    if i == 4:
        crop = f"crop=600:600:x='{centre - 300}-110*t/{d:.2f}':y='clip(20+240*t/{d:.2f},0,424)'"
    else:
        crop = f"crop=600:600:{max(0, min(1320, centre - 300))}:{150 if s['who'] == 'left' else 200}"
    inputs = [still("nen-can", d), clip(i), still(f"phude-can{i}", d)]
    graph = (f"[1:v]fps={FPS},split[p][q];[p]scale={W}:576,setsar=1[wide];[q]{crop},scale={W}:{W}:flags=lanczos,setsar=1[near];"
             f"[0:v][wide]overlay=0:200[b];[b][near]overlay=0:776[c];[c][2:v]overlay=0:0,format=yuv420p[v];") + voice(i, 1)
    return run(inputs, graph, d, f"can{i}")


def quiz():
    """Dừng giữa chừng, đưa ba đáp án, đếm 3-2-1 rồi mở đáp án. Nền là khung cuối của cảnh 2."""
    total = 5.6
    inputs = [f"-ss {SHOTS[2]['b'] - 0.1:.2f} -t 0.1 -i bai601e-c2.mp4"] + [still(n, total) for n in ("do3", "do2", "do1", "do-dap")]
    # lấy khung từ clip gốc (không lấy từ cảnh đã dựng) để phụ đề không lộ sau bảng đố
    graph = f"[0:v]fps={FPS},crop=576:1024:{at(SHOTS[2]['left'])}:0,scale={W}:{H}:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration={total}[f];"
    last = "f"
    for k, (a, b) in enumerate(((0, 1.3), (1.3, 2.5), (2.5, 3.7), (3.7, total))):
        graph += f"[{last}][{k + 1}:v]overlay=0:0:enable='gte(t,{a})*lt(t,{b})'[q{k}];"
        last = f"q{k}"
    beeps = "0.22*sin(2*PI*880*t)*(between(t,0.25,0.37)+between(t,1.45,1.57)+between(t,2.65,2.77))+0.28*sin(2*PI*1320*t)*between(t,3.75,4.15)"
    graph += f"[{last}]format=yuv420p[v];aevalsrc='{beeps}':s=48000:d={total}[a]"
    return run(inputs, graph.replace('"', ""), total, "do")


def picture_story():
    total = 15.0
    inputs = [still("nen-tranh", total), f"-i tranh.webp", still("vidu1", total), still("vidu2", total), still("vidu3", total), "-i doc.mp3", "-i doc.mp3"]
    graph = (f"[1:v]scale=2400:-2,zoompan=z='1+0.00035*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={int(total * FPS)}:s=980x546:fps={FPS},setsar=1[art];"
             "[0:v][art]overlay=50:345[b0];")
    last = "b0"
    for k, start in enumerate((3.2, 6.4, 9.6)):
        graph += f"[{k + 2}:v]format=rgba,fade=t=in:st={start}:d=0.45:alpha=1[e{k}];[{last}][e{k}]overlay=0:'max(0,40*({start + 0.45}-t)/0.45)':enable='gte(t,{start})'[b{k + 1}];"
        last = f"b{k + 1}"
    graph += f"[{last}]format=yuv420p[v];[5:a]aresample=48000,adelay=600:all=1[x];[6:a]aresample=48000,adelay=12600:all=1[y];[x][y]amix=inputs=2:duration=longest:normalize=0,apad[a]"
    return run(inputs, graph, total, "tranh")


def flip_card():
    total, turn, half = 11.0, 4.6, 0.3
    inputs = [still("nen-the", total), f"-loop 1 -framerate {FPS} -t {total} -i the-truoc.png", f"-loop 1 -framerate {FPS} -t {total} -i the-sau.png"]
    inputs += [still(n, total) for n in ("the-hoi", "the-dem3", "the-dem2", "the-dem1", "the-dap")] + ["-i doc.mp3", "-i doc.mp3"]
    front = f"max(2,2*trunc(500*clip(({turn}-t)/{half},0,1)))"
    behind = f"max(2,2*trunc(500*clip((t-{turn})/{half},0,1)))"
    graph = (f"[1:v]scale=w='{front}':h=600:eval=frame,setsar=1[f];[2:v]scale=w='{behind}':h=600:eval=frame,setsar=1[g];"
             f"[0:v][f]overlay=x='(W-w)/2':y=610:eval=frame:enable='lt(t,{turn})'[b0];[b0][g]overlay=x='(W-w)/2':y=610:eval=frame:enable='gte(t,{turn})'[b1];")
    last = "b1"
    for k, (a, b) in enumerate(((0, 1.6), (1.6, 2.6), (2.6, 3.6), (3.6, turn), (turn + half, total))):
        graph += f"[{last}][{k + 3}:v]overlay=0:0:enable='gte(t,{a})*lt(t,{b})'[c{k}];"
        last = f"c{k}"
    graph += f"[{last}]format=yuv420p[v];[8:a]aresample=48000,adelay=300:all=1[x];[9:a]aresample=48000,adelay={int((turn + 0.7) * 1000)}:all=1[y];[x][y]amix=inputs=2:duration=longest:normalize=0,apad[a]"
    return run(inputs, graph, total, "the")


def ending():
    return run([still("ket", END_SECONDS), f"-ss 30.2 -t {END_SECONDS} -i phim.mp4"],
               f"[0:v]format=yuv420p[v];[1:a]aresample=48000,apad[a]", END_SECONDS, "ket")


def script():
    lines = ["#!/bin/sh", "set -eu", "mkdir -p seg ra"]
    lines.append(ending())
    for i in SHOTS:
        lines += [middle(i), full(i, "cat"), full(i, "lia"), split(i), close_up(i), full(i, "chu")]
    lines += [comic(), quiz(), picture_story(), flip_card()]

    def join(name, parts):
        listing = "".join(f"file '../seg/{p}.mp4'\\n" for p in parts)
        lines.append(f"printf \"{listing}\" > seg/{name}.txt")
        lines.append(f"ffmpeg -v error -y -f concat -safe 0 -i seg/{name}.txt -c copy -movflags +faststart ra/{name}.mp4")
        lines.append(f"echo xong {name}")

    shots = lambda kind: [f"{kind}{i}" for i in SHOTS] + ["ket"]
    join("v01-khung-giua", shots("giua"))
    join("v02-cat-theo-nguoi-noi", shots("cat"))
    join("v03-lia-may", shots("lia"))
    join("v04-hai-nua", shots("doi"))
    join("v05-ba-khung-truyen", ["truyen", "ket"])
    join("v06-toan-canh-va-can-canh", shots("can"))
    join("v07-do-ba-dap-an", ["cat1", "cat2", "do", "cat3", "cat4", "ket"])
    join("v08-chu-chay-tung-tu", shots("chu"))
    join("v09-tranh-muc-ba-vi-du", ["tranh"])
    join("v10-lat-the", ["the"])
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    work = sys.argv[1]
    draw_layers(work)
    with open(os.path.join(work, "chay.sh"), "w") as f:
        f.write(script())
    print("đã vẽ lớp chữ và viết", os.path.join(work, "chay.sh"))
