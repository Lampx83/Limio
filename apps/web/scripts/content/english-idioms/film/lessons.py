"""Video nhà Rosie theo bài: mỗi thành ngữ 4 cảnh (1 nghĩa đen · 2 nói nghĩa bằng lời thường · 3, 4 dùng thành ngữ).

Khoá việc của worker.py: "bai001a-den" | "-F" | "-T" | "-P" (khung đầu cảnh 1–4), "bai001a-c1" … "-c4" (clip LTX).
Khung đầu dựng theo chân dung dàn nhân vật (`who`, tối đa 3 ảnh tham chiếu) và khung trước (`ref`).
"""

GRANDPA = "a warm elderly British man, gentle gravelly voice"
ROSIE = "a cheerful little British girl, bright clear voice"
CLAIRE = "a brisk friendly British woman in her thirties"
BEN = "a hearty good-natured British man around forty"
LEO = "an eager young British man, quick slightly nervous voice"
FRAMES = ("den", "F", "T", "P")


def S(who, ref, img, before, voice, en, vi, after):
    return dict(who=who, ref=ref, img=img, before=before, voice=voice, en=en, vi=vi, after=after, sec=8)


LESSON_FILMS = {
    "bai001a": dict(idiom="smart cookie", literal="Một chiếc bánh quy thông minh", vi="Người lanh lợi", en="a clever, quick-witted person", hl="smart cookie",
        shots=[
        S(["rosie", "arthur"], None, "at the wooden table of a cosy sunny English cottage kitchen, one single giant living cookie stands upright in the middle of the table, as tall as the little girl's head and shoulders: the chocolate chip cookie itself is the character, with two big eyes behind round glasses and a clever smile on its front and two little dough arms, and it presses a piece into a flat wooden jigsaw puzzle in front of it; the little girl on the left and the grandfather on the right lean in, astonished; there is only this one cookie character and no other small creatures",
          "the cookie in glasses studies a puzzle piece and slots it into place while the little girl and the grandfather stare", ROSIE, "Grandpa, is that cookie doing my puzzle?", "Ông ơi, cái bánh quy đang xếp hình của cháu kìa?",
          "the cookie nods proudly and the grandfather scratches his head"),
        S(["rosie", "arthur"], None, "at the wooden table of a cosy sunny English cottage kitchen, two people only and no cookie character: the little girl on the left proudly holds up in one hand a small ordinary old brass alarm clock, no bigger than her fist, which she has just repaired, a tiny screwdriver in her other hand; the grandfather sits beside her at the table looking impressed",
          "the little girl tightens the last screw and the old brass clock suddenly starts ticking and ringing", GRANDPA, "You fixed it so fast, Rosie. You are really clever.", "Cháu sửa nhanh thật, Rosie. Cháu lanh lợi lắm.",
          "the girl grins widely and the grandfather laughs warmly"),
        S([], "F", "the same cottage kitchen, close and warm: the grandfather rests his open hand on top of the little girl's head and pats it with pride, she smiles up at him; the small fist-sized brass alarm clock stands on the table in front of them",
          "the clock ticks on the table and the grandfather admires it, then turns to the girl", GRANDPA, "What a smart cookie you are!", "Cháu đúng là đứa lanh lợi!",
          "the little girl giggles and hugs the clock"),
        S(["biscuit"], "T", "the same cottage kitchen: the small scruffy dog sits proudly beside a pulled-open wooden drawer with a dog treat in its mouth, the little girl pointing at the dog and the grandfather laughing",
          "the little dog tugs the drawer open with its paw and takes out a treat while the girl and the grandfather watch", ROSIE, "Look! Biscuit is a smart cookie too!", "Nhìn kìa! Biscuit cũng lanh lợi ghê!",
          "the dog wags its tail and both of them laugh"),
    ]),
    "bai001b": dict(idiom="the apple of one's eye", literal="Quả táo trong con mắt", vi="Người được yêu quý nhất", en="someone you love above all others", hl="the apple of my eye",
        shots=[
        S(["arthur", "rosie"], None, "in a sunny English apple orchard, the grandfather holds one big shiny red apple right in front of one eye like a magnifying glass, the little girl looks up at him, puzzled",
          "the grandfather slowly lifts the shiny red apple up to his eye and peers around it while the girl tilts her head", ROSIE, "Grandpa, why is there an apple on your eye?", "Ông ơi, sao ông lại để quả táo trước mắt?",
          "the grandfather peeks out from behind the apple and chuckles"),
        S([], "den", "the same sunny orchard: the grandfather kneels and hugs the little girl warmly, she holds the red apple in both hands",
          "the grandfather kneels down, gives the girl the apple and opens his arms", GRANDPA, "I love you more than anything in the world.", "Ông yêu cháu hơn mọi thứ trên đời.",
          "the girl throws her arms around his neck and they hug quietly"),
        S(["pike"], "F", "the same sunny orchard by a wooden gate: the grandfather stands with a proud hand on the little girl's shoulder, talking to the thin neighbour in the checked waistcoat and bow tie who leans on the gate",
          "the neighbour leans on the gate and looks at the little girl with a raised eyebrow", GRANDPA, "This little one is the apple of my eye.", "Con bé này là cục cưng của tôi đấy.",
          "the neighbour smiles despite himself and the girl beams"),
        S(["biscuit"], "F", "the same sunny orchard: the little girl hugs the small scruffy dog tightly on the grass, the grandfather beside them pretending to be hurt with one hand on his heart",
          "the dog jumps into the little girl's arms and licks her cheek while the grandfather watches", ROSIE, "And Biscuit is the apple of my eye!", "Còn Biscuit là cục cưng của cháu!",
          "the grandfather clutches his heart, then bursts out laughing"),
    ]),
    "bai001c": dict(idiom="big cheese", literal="Một miếng phô mai to", vi="Sếp lớn", en="an important or powerful person", hl="big cheese",
        shots=[
        S(["leo"], None, "in a bright elegant office, one huge wedge of yellow cheese with holes, as large as a person, wearing a small gold crown, sits in the big leather chair behind the director's desk; the tall lanky young man stands before the desk holding papers, utterly confused",
          "the young man walks up to the desk with his papers and stops short when he sees the crowned cheese in the chair", LEO, "Um, who put a cheese in the boss's chair?", "Ơ, ai đặt miếng phô mai lên ghế sếp thế này?",
          "he leans closer, blinks and looks around the empty office"),
        S(["harper", "claire", "leo"], None, "in a bright elegant office, the tall older woman with a silver bun and burgundy suit walks in confidently carrying a folder, the young man and the woman with a chestnut ponytail and mustard blazer stand up straight beside their desk",
          "the older woman walks in and the two others quickly stand up straight", CLAIRE, "She makes all the big decisions in this company.", "Cô ấy quyết định mọi việc lớn của công ty.",
          "the older woman nods to them and walks to the big desk"),
        S([], "F", "the same office: the tall older woman signs a paper at the big desk in the background, while in the foreground the woman with the chestnut ponytail whispers behind her hand to the tall young man",
          "the older woman signs a paper with a firm stroke while the woman in the blazer leans towards the young man", CLAIRE, "Ms. Harper is the big cheese around here.", "Cô Harper là sếp lớn ở đây đấy.",
          "the young man nods slowly, impressed"),
        S(["leo", "harper"], "T", "the same office: the tall young man leans back in the big leather chair with a folded paper crown on his head and a wide grin, the tall older woman stands in the doorway behind him with one raised eyebrow",
          "the young man spins slowly in the big chair and puts on the paper crown", LEO, "Look at me, I'm the big cheese now!", "Nhìn này, giờ tôi là sếp lớn!",
          "he notices the older woman in the doorway, freezes and slowly takes the paper crown off"),
    ]),
    "bai001d": dict(idiom="couch potato", literal="Củ khoai tây trên ghế sofa", vi="Người suốt ngày nằm ườn", en="someone who sits or lies around watching TV", hl="couch potato",
        shots=[
        S(["claire"], None, "in a cosy living room in the evening, one giant potato as large as a man, with a sleepy smiling face and tiny arms, lies stretched on the sofa holding a television remote beside a bowl of crisps; the woman with a chestnut ponytail stands looking at it with her hands on her hips",
          "the sleepy giant potato presses the remote and munches a crisp while the woman walks in and stops", CLAIRE, "Why is there a giant potato on my sofa?", "Sao lại có củ khoai tây khổng lồ trên ghế sofa nhà mình?",
          "the potato yawns and the woman shakes her head"),
        S(["claire", "ben"], "den", "the same living room, no potato character: the broad ginger-bearded man lies sprawled on the same sofa holding the remote beside the bowl of crisps, television light on his face, the woman with the chestnut ponytail stands next to him",
          "the man lies motionless on the sofa, presses the remote and munches a crisp", CLAIRE, "You've been lying there watching TV all day.", "Anh nằm đó xem tivi cả ngày rồi đấy.",
          "the man shrugs lazily and keeps watching"),
        S([], "F", "the same living room: the woman with the chestnut ponytail pulls the ginger-bearded man up from the sofa by one hand while holding a pair of running shoes in the other",
          "the woman holds up a pair of running shoes and grabs the man's hand", CLAIRE, "Come on, don't be such a couch potato!", "Dậy đi, đừng nằm ườn mãi thế!",
          "the man groans and slowly gets to his feet"),
        S(["ben", "biscuit"], "T", "the same living room: the ginger-bearded man stands by the door in a tracksuit and running shoes, looking back at the sofa where the small scruffy dog lies on its back with the remote between its paws",
          "the man ties his tracksuit, opens the door and looks back at the sofa", BEN, "Oh no. Now the dog is a couch potato!", "Trời ơi, giờ đến lượt con chó nằm ườn!",
          "the dog rolls over lazily on the sofa and the man laughs"),
    ]),
}


def split(key):
    """"bai001a-c2" → ("bai001a", "c2")."""
    film, part = key.rsplit("-", 1)
    return film, part


def keys(prefix="bai001", clips=False):
    films = [f for f in LESSON_FILMS if f.startswith(prefix)]
    if clips: return [f"{f}-c{i}" for f in films for i in (1, 2, 3, 4)]
    return [f"{f}-{FRAMES[i]}" for i in range(4) for f in films]      # theo lớp: mọi khung gốc có trước khung dựng tiếp
