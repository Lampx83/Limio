"""Video nhà Rosie theo bài: mỗi thành ngữ 4 cảnh (1 nghĩa đen · 2 nói nghĩa bằng lời thường · 3, 4 dùng thành ngữ).
Lời cảnh 1 cũng phải là một câu trọn vẹn có dùng thành ngữ (theo nghĩa đen của hình).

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
JUNE = "a sweet elderly British grandmother, soft warm voice"
IVY = "a confident British girl of eleven, crisp clear voice"
DALTON = "a gentle British man in his forties, soft deep voice"
GRACE = "a firm friendly British policewoman, steady voice"
FRAMES = ("den", "F", "T", "P")


def S(who, ref, img, before, voice, en, vi, after):
    return dict(who=who, ref=ref, img=img, before=before, voice=voice, en=en, vi=vi, after=after, sec=8)


# sense_en, ask_en: chữ trên hình của bản tiếng Anh 100% (nghĩa gọn; câu hỏi nghĩa đen, khuôn tự thêm dấu «?»).
LESSON_FILMS = {
    "bai001a": dict(idiom="smart cookie", literal="Một chiếc bánh quy thông minh", vi="Người lanh lợi", en="a clever, quick-witted person", hl="smart cookie",
        sense_en="A clever person", ask_en="A cookie that can think",
        shots=[
        S(["rosie", "arthur"], None, "at the wooden table of a cosy sunny English cottage kitchen, one single giant living cookie stands upright in the middle of the table, as tall as the little girl's head and shoulders: the chocolate chip cookie itself is the character, with two big eyes behind round glasses and a clever smile on its front and two little dough arms, and it presses a piece into a flat wooden jigsaw puzzle in front of it; the little girl on the left and the grandfather on the right lean in, astonished; there is only this one cookie character and no other small creatures",
          "the cookie in glasses studies a puzzle piece and slots it into place while the little girl and the grandfather stare", ROSIE, "Grandpa, look! A smart cookie is doing my puzzle!", "Ông ơi, nhìn kìa! Một chiếc bánh quy thông minh đang xếp hình của cháu!",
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
        sense_en="Someone you adore", ask_en="An apple in someone's eye",
        shots=[
        S(["arthur", "rosie"], None, "in a sunny English apple orchard, the grandfather holds one big shiny red apple right in front of one eye like a magnifying glass, the little girl looks up at him, puzzled",
          "the grandfather slowly lifts the shiny red apple up to his eye and peers around it while the girl tilts her head", GRANDPA, "Look, Rosie! This is the apple of my eye!", "Nhìn này, Rosie! Đây là quả táo trong mắt ông!",
          "the grandfather peeks out from behind the apple and chuckles"),
        S([], "den", "the same sunny orchard: the grandfather kneels and hugs the little girl warmly, she holds the red apple in both hands",
          "the grandfather kneels down, gives the girl the apple and opens his arms", GRANDPA, "I love you more than anything in the world.", "Ông yêu cháu hơn mọi thứ trên đời.",
          "the girl throws her arms around his neck and they hug quietly"),
        S(["pike"], "F", "the same sunny orchard by a wooden gate: the grandfather stands with a proud hand on the little girl's shoulder, talking to the thin neighbour in the checked waistcoat and bow tie who leans on the gate",
          "the neighbour leans on the gate and looks at the little girl with a raised eyebrow", GRANDPA, "This little one is the apple of my eye.", "Con bé này là cục cưng của tôi đấy.",
          "the neighbour smiles despite himself and the girl beams"),
        S(["biscuit"], "F", "the same sunny orchard, on the grass: exactly one little girl, one dog and one grandfather: the little girl hugs the small scruffy dog tightly with both arms, and beside them the same single grandfather, who has let go of the girl, sits back pretending to be hurt with one hand on his heart; no other man anywhere",
          "the dog jumps into the little girl's arms and licks her cheek while the grandfather watches", ROSIE, "And Biscuit is the apple of my eye!", "Còn Biscuit là cục cưng của cháu!",
          "the grandfather clutches his heart, then bursts out laughing"),
    ]),
    "bai001c": dict(idiom="big cheese", literal="Một miếng phô mai to", vi="Sếp lớn", en="an important or powerful person", hl="big cheese",
        sense_en="An important person", ask_en="A really big piece of cheese",
        shots=[
        S(["leo"], None, "in a bright elegant office, one huge wedge of yellow cheese with holes, as large as a person, wearing a small gold crown, sits in the big leather chair behind the director's desk; the tall lanky young man stands before the desk holding papers, utterly confused",
          "the young man walks up to the desk with his papers and stops short when he sees the crowned cheese in the chair", LEO, "Um, why is there a big cheese in the boss's chair?", "Ơ, sao lại có miếng phô mai to ngồi trên ghế sếp thế này?",
          "he leans closer, blinks and looks around the empty office"),
        S(["harper", "claire", "leo"], None, "in a bright elegant office, the tall older woman with a silver bun and burgundy suit walks in confidently carrying a folder, the young man and the woman with a chestnut ponytail and mustard blazer stand up straight beside their desk",
          "the older woman walks in and the two others quickly stand up straight", CLAIRE, "She makes all the big decisions in this company.", "Cô ấy quyết định mọi việc lớn của công ty.",
          "the older woman nods to them and walks to the big desk"),
        S([], "F", "the same office with the same three people and nobody else: the older woman with the silver bun and burgundy suit now sits in the big leather chair behind the desk, signing a paper; at the right side the woman in the mustard blazer leans towards the young man and whispers to him behind her hand; there are exactly three people in the picture",
          "the older woman signs a paper with a firm stroke while the woman in the blazer leans towards the young man", CLAIRE, "Ms. Harper is the big cheese around here.", "Cô Harper là sếp lớn ở đây đấy.",
          "the young man nods slowly, impressed"),
        S(["leo", "harper"], None, "in a bright elegant office with a city view, exactly two people: the tall lanky young man leans back in the big brown leather chair behind the director's desk with a folded white paper crown on his head and a wide grin; behind him in the open doorway stands the tall older woman with a silver bun and burgundy suit, one eyebrow raised; nobody else is in the room",
          "the young man spins slowly in the big chair and puts on the paper crown", LEO, "Look at me, I'm the big cheese now!", "Nhìn này, giờ tôi là sếp lớn!",
          "he notices the older woman in the doorway, freezes and slowly takes the paper crown off"),
    ]),
    "bai001d": dict(idiom="couch potato", literal="Củ khoai tây trên ghế sofa", vi="Người suốt ngày nằm ườn", en="someone who sits or lies around watching TV", hl="couch potato",
        sense_en="A lazy TV watcher", ask_en="A potato on the sofa",
        shots=[
        S(["claire"], None, "in a cosy living room in the evening, one giant potato as large as a man, with a sleepy smiling face and tiny arms, lies stretched on the sofa holding a television remote beside a bowl of crisps; the woman with a chestnut ponytail stands looking at it with her hands on her hips",
          "the sleepy giant potato presses the remote and munches a crisp while the woman walks in and stops", CLAIRE, "Why is there a couch potato on my sofa?", "Sao trên ghế sofa nhà mình lại có củ khoai tây nằm ườn thế này?",
          "the potato yawns and the woman shakes her head"),
        S(["claire", "ben"], "den", "the same living room, no potato character: the broad ginger-bearded man lies sprawled on the same sofa holding the remote beside the bowl of crisps, television light on his face, the woman with the chestnut ponytail stands next to him",
          "the man lies motionless on the sofa, presses the remote and munches a crisp", CLAIRE, "You've been lying there watching TV all day.", "Anh nằm đó xem tivi cả ngày rồi đấy.",
          "the man shrugs lazily and keeps watching"),
        S([], "F", "the same living room: the woman with the chestnut ponytail pulls the ginger-bearded man up from the sofa by one hand while holding a pair of running shoes in the other",
          "the woman holds up a pair of running shoes and grabs the man's hand", CLAIRE, "Come on, don't be such a couch potato!", "Dậy đi, đừng nằm ườn mãi thế!",
          "the man groans and slowly gets to his feet"),
        S(["ben", "biscuit"], None, "in a cosy living room in the evening with a beige sofa, a fireplace, a floor lamp and a window showing the night sky: exactly one man in the room, the broad ginger-bearded man, standing by the open door in a tracksuit and running shoes and looking back; on the sofa there is no person, only the small scruffy dog lying on its back with the television remote between its paws",
          "the man ties his tracksuit, opens the door and looks back at the sofa", BEN, "Oh no. Now the dog is a couch potato!", "Trời ơi, giờ đến lượt con chó nằm ườn!",
          "the dog rolls over lazily on the sofa and the man laughs"),
    ]),
    # ——— Bài 2 · Numbers
    "bai002a": dict(idiom="fifth wheel", literal="Bánh xe thứ năm", vi="Người thừa", en="an extra person who feels left out", hl="fifth wheel",
        sense_en="The odd one out", ask_en="A fifth wheel on a cart",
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
        sense_en="A bit drunk", ask_en="One more than eight",
        shots=[
        S(["rosie", "pike"], None, "in a village hall decorated for a party, one huge shiny golden foil balloon in the shape of the digit 8, two closed round loops stacked one on top of the other like two rings, stands upright facing the viewer with both loops completely visible; the thin man in the checked waistcoat and bow tie sits wobbling on the very top edge of the upper loop without covering either loop, the little girl stands beside it looking up, puzzled; there are no other numbers anywhere",
          "the man wobbles on top of the golden eight and waves his arms to keep his balance while the girl watches", ROSIE, "Look! Mr. Pike is one over the eight!", "Nhìn kìa! Ông Pike đang ngồi một mình trên đầu số tám!",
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
        sense_en="End-of-day stubble", ask_en="A shadow at five o'clock",
        shots=[
        S(["rosie", "ben"], None, "in a cosy hallway lit by low golden evening sun, the ginger man stands and his huge dark shadow on the wall behind him has the round shape of a big alarm clock with two bells and two hands, the little girl points at the shadow, amazed",
          "the clock-shaped shadow ticks its hands round on the wall while the girl points and the man looks over his shoulder", ROSIE, "Daddy, you have a five o'clock shadow on the wall!", "Bố ơi, trên tường có cái bóng năm giờ của bố kìa!",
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
        sense_en="In a muddle", ask_en="Stuck between sixes and sevens",
        shots=[
        S(["nina"], None, "in a bright office, exactly two big soft toy numbers with little legs run wild across the desks scattering papers: a green one shaped like the digit 6 on the left and a blue one shaped like the digit 7 on the right; the petite woman with glasses and a blonde bun stands in the middle between them holding her calculator, bewildered; there are no other numbers anywhere",
          "the little number shapes scamper over the desks and throw papers in the air while the woman turns round and round", NINA, "Why is my office at sixes and sevens?", "Sao văn phòng tôi toàn số sáu số bảy chạy loạn thế này?",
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
    "bai003a": dict(idiom="copycat", literal="Con mèo sao chép", vi="Người hay bắt chước", en="someone who copies what others do, say, or wear", hl="copycat",
        sense_en="Someone who copies you", ask_en="A cat that makes copies",
        shots=[
        S(["rosie", "june", "marmalade"], None, "in a sunny English cottage garden full of flowers, the small round grandmother tips a green watering can over the roses, and right beside her the plump ginger cat stands upright on its hind legs in exactly the same pose, tipping its own tiny green watering can; the little girl watches, delighted",
          "the grandmother tilts her watering can and the cat tilts its tiny can in exactly the same way", ROSIE, "Grandma, look! Your cat is a copycat!", "Bà ơi, nhìn kìa! Con mèo của bà là mèo bắt chước!",
          "the grandmother puts one hand on her hip and the cat does the same"),
        S(["rosie", "tilly"], None, "at two wooden school desks side by side in a bright classroom, the little girl draws a big red flower, and the girl with the high white-blonde ponytail leans over, peeking, drawing exactly the same red flower on her own paper",
          "the girl with the ponytail peeks sideways and copies each line onto her own paper", ROSIE, "She does exactly the same things that I do.", "Bạn ấy làm y hệt những gì cháu làm.",
          "the girl with the ponytail quickly looks away and hides her paper"),
        S([], "F", "the same classroom: the little girl holds up the two identical flower drawings side by side and gives the girl with the ponytail a teasing look, who grins sheepishly",
          "the little girl lifts both drawings and compares them", ROSIE, "Tilly, you are such a copycat!", "Tilly, cậu đúng là đồ bắt chước!",
          "both girls burst out giggling"),
        S(["ben", "alfie"], None, "in a cosy living room, the ginger-bearded man sits in an armchair with his legs crossed reading a newspaper, and on a tiny stool beside him the tiny boy in the green dinosaur onesie sits with his little legs crossed in the same way, holding a picture book upside down",
          "the man turns a page and crosses his legs the other way, and the tiny boy does the same", BEN, "Oh look, I have got a little copycat!", "Ồ nhìn này, bố có một anh bạn bắt chước tí hon!",
          "the tiny boy copies the man's smile and they both nod"),
    ]),
    "bai003b": dict(idiom="eager beaver", literal="Con hải ly hăng hái", vi="Người siêng năng, hăng hái quá mức", en="a person who works with great enthusiasm, sometimes more than necessary", hl="eager beaver",
        sense_en="A very keen worker", ask_en="A beaver that can't wait",
        shots=[
        S(["leo"], None, "in a bright office, a cheerful brown beaver wearing a small tie sits at the desk, stamping papers at great speed and building a tall neat tower out of finished folders; the tall lanky young man stands beside the desk with his bag still on his shoulder, amazed",
          "the beaver stamps paper after paper and slaps another folder on top of the tall tower", LEO, "Why is there an eager beaver doing all my work?", "Sao lại có con hải ly hăm hở làm hết việc của tôi thế này?",
          "the beaver salutes him with its flat tail and grabs another pile"),
        S(["harper", "leo"], None, "in the same kind of bright office very early in the morning with a pink sunrise in the window, the tall older woman with a silver bun walks in holding a coffee cup, and the tall lanky young man is already at his desk surrounded by neat finished piles, smiling brightly",
          "the older woman stops in surprise while the young man happily finishes one more page", HARPER, "He starts early and works harder than anyone.", "Cậu ấy đến sớm và làm chăm hơn bất cứ ai.",
          "the young man proudly holds up the finished stack"),
        S([], "F", "the same early morning office: the tall older woman stands beside the desk and smiles at the tall lanky young man, who looks up eagerly with a pencil already in his hand",
          "the older woman sets down her cup and looks at the finished piles", HARPER, "You are a real eager beaver, Leo.", "Cậu đúng là người hăng hái đấy, Leo.",
          "the young man beams and immediately asks for more folders with an open hand"),
        S(["dalton", "tilly", "rosie"], None, "in a bright classroom, the girl with the high white-blonde ponytail has jumped half out of her seat with her hand stretched as high as she can, the little girl sits calmly beside her, and the tall teacher with the greying beard stands at the front with his mouth just opening",
          "the girl with the ponytail shoots her hand up and bounces on her toes before the teacher can finish", DALTON, "I have not asked yet, you eager beaver!", "Thầy đã hỏi đâu, cô bé hăng hái!",
          "the girl slowly lowers her hand and the class smiles"),
    ]),
    "bai003c": dict(idiom="a wolf in sheep's clothing", literal="Sói đội lốt cừu", vi="Kẻ giả hiền", en="someone who seems friendly or harmless but is actually dangerous", hl="wolf in sheep's clothing",
        sense_en="A danger that looks harmless", ask_en="A wolf wearing a sheep's coat",
        shots=[
        S(["rosie", "joe"], None, "in a green sunny meadow with a few woolly sheep, one comical grey wolf stands among them wearing a fluffy white sheep costume with a hood and a zip, its grey snout and bushy grey tail clearly sticking out; the little girl and the big farmer in the straw hat peer at it over a wooden fence",
          "the wolf in the fluffy costume tries to chew grass like the sheep and its grey tail swishes out", ROSIE, "Farmer Joe, is that a wolf in sheep's clothing?", "Bác Joe ơi, có phải con sói đội lốt cừu không?",
          "the wolf gives an innocent smile and pulls its hood straight"),
        S(["june", "grace"], None, "at the open front door of a cottage, a smiling travelling salesman with slick hair, a thin moustache and a pale yellow suit offers the small round grandmother a shiny bottle with one hand while hiding a big empty money sack behind his back; the policewoman watches from the garden gate",
          "the salesman bows and smiles sweetly while the sack behind his back sways", GRACE, "He seems very kind, but he wants to cheat her.", "Ông ta có vẻ tử tế, nhưng đang định lừa bà ấy.",
          "the policewoman narrows her eyes and opens the garden gate"),
        S([], "F", "the same cottage doorway: the policewoman now stands between the grandmother and the salesman in the pale yellow suit, pointing at the empty sack, and the salesman looks caught and nervous",
          "the policewoman steps in and points at the sack behind the salesman", GRACE, "Careful! He is a wolf in sheep's clothing.", "Cẩn thận! Hắn là sói đội lốt cừu đấy.",
          "the salesman drops the sack and gives a weak smile"),
        S(["claire", "marmalade"], None, "in a cosy living room, the plump ginger cat sits looking very sweet and innocent beside a round glass fish bowl with one orange fish, one paw creeping towards the water, and the woman with the chestnut ponytail stands behind with folded arms",
          "the cat purrs with closed eyes while its paw slowly creeps towards the fish bowl", CLAIRE, "That sweet cat is a wolf in sheep's clothing.", "Cô mèo ngoan hiền kia là sói đội lốt cừu đấy.",
          "the cat quickly pulls back its paw and looks innocent"),
    ]),
    "bai003d": dict(idiom="the bee's knees", literal="Đầu gối của con ong", vi="Đỉnh nhất, tuyệt vời nhất", en="an outstanding person or thing; the very best", hl="the bee's knees",
        sense_en="The very best", ask_en="The knees of a bee",
        shots=[
        S(["rosie", "june"], None, "in a sunny flower garden, one big friendly cartoon bumblebee as large as a puppy stands on a garden table and proudly shows off its two round knees, which wear sparkling golden knee pads; the little girl and the small round grandmother lean close to look",
          "the bee strikes a proud pose and bends one sparkling knee, then the other", ROSIE, "Grandma, look at the bee's knees!", "Bà ơi, nhìn đầu gối của con ong kìa!",
          "the bee takes a little bow and the grandmother claps"),
        S(["rosie", "june"], None, "at a wooden table in a warm cottage kitchen, the little girl takes a big bite of a tall strawberry cream cake, her eyes wide with joy, and the small round grandmother in her apron watches hopefully",
          "the little girl lifts a forkful of the strawberry cake and tastes it", ROSIE, "This is the best cake I have ever eaten!", "Đây là chiếc bánh ngon nhất cháu từng ăn!",
          "the grandmother blushes with pride"),
        S([], "F", "the same warm kitchen: the little girl, with a dab of cream on her nose, hugs the small round grandmother beside the strawberry cake",
          "the little girl jumps down from her chair and hugs her grandmother", ROSIE, "Grandma, your cake is the bee's knees!", "Bà ơi, bánh của bà là số một!",
          "the grandmother laughs and wipes the cream off the girl's nose"),
        S(["jasper", "ivy"], None, "in a hallway, the lanky teenage boy with the long dark fringe admires himself in a tall mirror, wearing sunglasses and holding a tiny plastic trophy high, while the girl with two auburn braids watches from the doorway, unimpressed",
          "the teenage boy poses with the tiny trophy and winks at himself in the mirror", IVY, "Jasper thinks he is the bee's knees today.", "Hôm nay anh Jasper tưởng mình là số một đấy.",
          "the boy nearly drops the trophy and the girl rolls her eyes"),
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
