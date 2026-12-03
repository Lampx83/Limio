"""Video nhà Rosie theo bài: mỗi thành ngữ 4 cảnh (1 nghĩa đen · 2 nói nghĩa bằng lời thường · 3, 4 dùng thành ngữ).

Khoá việc của worker.py: "bai001a-den" | "-F" | "-T" | "-P" (khung đầu cảnh 1–4), "bai001a-c1" … "-c4" (clip LTX).
Khung đầu dựng theo chân dung dàn nhân vật (`who`, tối đa 3 ảnh tham chiếu) và khung trước (`ref`).
"""

GRANDPA = "a warm elderly British man, gentle gravelly voice"
ROSIE = "a cheerful little British girl, bright clear voice"
CLAIRE = "a brisk friendly British woman in her thirties"
BEN = "a hearty good-natured British man around forty"
LEO = "an eager young British man, quick slightly nervous voice"
NINA = "a careful slightly anxious British woman"
HARPER = "a calm authoritative older British woman"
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
    # ——— Bài 2 · Numbers
    "bai002a": dict(idiom="fifth wheel", literal="Bánh xe thứ năm", vi="Người thừa", en="an extra person who feels left out", hl="fifth wheel",
        shots=[
        S(["rosie", "joe", "clover"], None, "in a sunny muddy farmyard, the small stocky chestnut pony is harnessed to a little wooden cart that rolls on four wheels, and one extra spare wooden wheel with a sad little face sits all alone inside the back of the cart; the little girl and the big farmer in the straw hat stand beside it, puzzled",
          "the sad spare wheel sighs and rolls a little from side to side while the girl and the farmer stare", ROSIE, "Farmer Joe, why does your cart have a fifth wheel?", "Bác Joe ơi, sao xe của bác có tới cái bánh thứ năm?",
          "the farmer lifts his straw hat and scratches his bald head"),
        S(["claire", "ben", "leo"], None, "at a small round table in a cosy cafe, the woman with the chestnut ponytail and the ginger-bearded man chat and laugh closely together, while the tall lanky young man sits at the edge of the table, ignored, stirring his drink",
          "the couple laugh together and turn towards each other while the young man tries to join in and gives up", LEO, "They don't really need me here. I'm just extra.", "Họ đâu cần tôi ở đây. Tôi thừa ra mà.",
          "the young man slumps a little and sips his drink"),
        S([], "F", "the same cosy cafe: the tall lanky young man leans towards the viewer with a sheepish half smile and a shrug, the couple behind him still deep in their own conversation",
          "the young man looks back at the couple, then turns and shrugs", LEO, "I feel like a fifth wheel tonight.", "Tối nay tôi thấy mình như người thừa.",
          "he sighs and checks his watch"),
        S(["leo", "ben", "biscuit"], None, "in a cosy living room in the evening, the ginger-bearded man and the small scruffy dog are cuddled up happily on the sofa, the tall lanky young man stands beside the sofa holding a bowl of popcorn with nowhere left to sit",
          "the dog stretches out and takes the last free place on the sofa as the young man comes in with popcorn", LEO, "Great. Even the dog fits in. I'm the fifth wheel!", "Tuyệt. Đến con chó còn có chỗ. Tôi mới là người thừa!",
          "the young man sits down on the floor with his popcorn and the dog wags its tail"),
    ]),
    "bai002b": dict(idiom="one over the eight", literal="Một người ở trên số tám", vi="Quá chén", en="slightly drunk", hl="one over the eight",
        shots=[
        S(["rosie", "pike"], None, "in a village hall decorated for a party, the thin man in the checked waistcoat and bow tie sits wobbling on top of a huge shiny golden sculpture shaped like the number eight, the little girl stands below looking up, puzzled",
          "the man wobbles on top of the golden eight and waves his arms to keep his balance while the girl watches", ROSIE, "Why is Mr. Pike sitting on top of an eight?", "Sao ông Pike lại ngồi trên đầu số tám?",
          "the man slides a little and grabs on tightly"),
        S(["claire", "pike"], None, "at an adults' wedding party in the evening, fairy lights, the thin man in the checked waistcoat stands with rosy cheeks, bow tie crooked, singing loudly and swaying with a glass of punch, the woman with the chestnut ponytail watches with raised eyebrows",
          "the man sways and sings with his eyes closed while the woman steadies a chair beside him", CLAIRE, "I think he's had a little too much to drink.", "Chắc ông ấy uống hơi nhiều rồi.",
          "the man hiccups politely and keeps humming"),
        S(["claire", "ben"], "F", "the same wedding party: the woman with the chestnut ponytail whispers to the ginger-bearded man beside her, behind them the man in the checked waistcoat dances alone with a chair",
          "the woman leans to the ginger-bearded man and nods towards the dancing neighbour", CLAIRE, "Mr. Pike is definitely one over the eight.", "Ông Pike rõ là quá chén rồi.",
          "the ginger-bearded man tries not to laugh"),
        S(["ben", "pike"], "F", "outside the village hall at night: the ginger-bearded man kindly helps the rosy-cheeked man in the checked waistcoat into the back of a black London-style taxi",
          "the ginger-bearded man opens the taxi door and guides the wobbly neighbour towards it", BEN, "He's one over the eight. Let's send him home safely.", "Ông ấy quá chén rồi. Đưa ông ấy về cho an toàn.",
          "the neighbour waves cheerfully from the taxi window as it starts to move"),
    ]),
    "bai002c": dict(idiom="5 o'clock shadow", literal="Cái bóng lúc năm giờ", vi="Râu lún phún cuối ngày", en="stubble that shows on a man's face late in the day", hl="five o'clock shadow",
        shots=[
        S(["rosie", "ben"], None, "in a cosy hallway lit by low golden evening sun, the ginger man stands and his huge dark shadow on the wall behind him has the round shape of a big alarm clock with two bells and two hands, the little girl points at the shadow, amazed",
          "the clock-shaped shadow ticks its hands round on the wall while the girl points and the man looks over his shoulder", ROSIE, "Daddy, why is your shadow shaped like a clock?", "Bố ơi, sao bóng của bố lại hình cái đồng hồ?",
          "the man turns and jumps a little at his own shadow"),
        S(["ben", "claire"], None, "in a small bright bathroom in the early evening, the man leans to the mirror stroking a chin covered in short dark ginger stubble, the woman with the chestnut ponytail looks in from the doorway",
          "the man rubs his rough chin in front of the mirror and frowns", CLAIRE, "You shaved this morning and the hair is back already.", "Sáng anh cạo rồi mà râu đã mọc lại.",
          "he pulls a surprised face at the mirror"),
        S([], "F", "the same bathroom: the woman with the chestnut ponytail playfully taps the man's rough stubbly chin with one finger, both smiling",
          "the woman steps closer and looks at his chin", CLAIRE, "That's quite a five o'clock shadow, Ben.", "Râu cuối ngày của anh ghê thật đấy.",
          "he laughs and rubs his chin"),
        S(["alfie", "rosie"], None, "in the family kitchen, the tiny boy in the green dinosaur onesie grins proudly with a smudge of chocolate all over his chin like a little beard, the little girl laughs beside him",
          "the tiny boy dabs more chocolate on his chin and lifts it proudly", ROSIE, "Look, Alfie has a five o'clock shadow too!", "Nhìn kìa, Alfie cũng có râu cuối ngày!",
          "the tiny boy giggles and licks his fingers"),
    ]),
    "bai002d": dict(idiom="at sixes and sevens", literal="Giữa những số sáu và số bảy", vi="Rối tung", en="in a state of confusion or disorder", hl="at sixes and sevens",
        shots=[
        S(["nina"], None, "in a bright office, several big soft toy-like shapes of the numbers six and seven with little legs run wild across the desks scattering papers, the petite woman with glasses and a blonde bun stands in the middle holding her calculator, bewildered",
          "the little number shapes scamper over the desks and throw papers in the air while the woman turns round and round", NINA, "Why are sixes and sevens running around my office?", "Sao số sáu số bảy chạy khắp phòng tôi thế này?",
          "a number seven hops onto her desk and she steps back"),
        S(["nina", "marcus", "leo"], None, "in the same bright office with no number shapes, papers all over the floor, ringing telephones, the relaxed bearded man and the tall lanky young man bump into each other with armfuls of files, the petite woman with glasses holds her head",
          "the two men bump into each other and files fly everywhere as phones ring", NINA, "Everything is a mess and nobody knows what to do.", "Mọi thứ rối tung, chẳng ai biết phải làm gì.",
          "she sinks into her chair among the papers"),
        S(["harper"], "F", "the same messy office: the tall older woman with a silver bun and burgundy suit stands at the doorway surveying the chaos with one raised eyebrow",
          "the older woman walks in and stops as a sheet of paper floats past her", HARPER, "Why is this office at sixes and sevens?", "Sao cái văn phòng này rối tung lên thế?",
          "everyone freezes and looks at her"),
        S(["ben", "alfie", "biscuit"], None, "in the family kitchen covered in white flour, pots on the floor, the tiny boy in the dinosaur onesie sits happily with a pot on his head, the dog has floury paws, the ginger-bearded man stands in the doorway with his mouth open",
          "the tiny boy bangs a pot with a spoon and flour puffs into the air as the man comes in", BEN, "Ten minutes alone, and the kitchen is at sixes and sevens!", "Mới mười phút mà bếp đã rối tung!",
          "the dog sneezes out a cloud of flour"),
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
