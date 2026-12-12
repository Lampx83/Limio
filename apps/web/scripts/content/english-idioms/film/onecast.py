"""Một thành ngữ = một cặp nhân vật xuyên suốt bốn cảnh (thầy chốt 07/12/2026).

Trước đó cảnh 2–4 của mỗi phim Book 1 đổi sang nhân vật khác (vd. 602d: ông Arthur và Rosie, rồi Maya và Leo, rồi bà June và Jasper). Giờ:
cảnh 1 giữ nguyên (khung `den` và clip c1 đã duyệt), cảnh 2–4 dùng đúng những nhân vật của cảnh 1 (thêm nhân vật thứ 3 chỉ khi cần).
Cấu trúc lời không đổi: cảnh 2 nói nghĩa bằng lời thường (không có chữ lõi), cảnh 3 và 4 dùng thành ngữ. Mỗi câu tối đa 9 từ vì clip 8 giây
chỉ chứa khoảng 2–3 giây lời (07/12: 601f-c2 câu 9 từ bị bỏ mất nửa câu).
`apply(films)` thay shots[1:] của các phim dưới đây; book1.films gọi nó, `HEADS` cũng lấy từ đây (số người, con vật của khung 2–4).
Phim bai601c (couch potato) dùng lại phim bai001d đã duyệt nên không đổi.
"""
from series_cast import BY_KEY
from voices import BEN, CLAIRE, GRANDPA, JOE, JUNE, LEO, OSCAR, ROSIE, S

LOOK = {
    "arthur": "the tall bearded grandfather in the flat tweed cap", "rosie": "the little curly-haired girl with the green headband",
    "claire": "the woman with the chestnut ponytail", "ben": "the broad ginger-bearded man", "leo": "the tall lanky young man",
    "oscar": "the boy with short black curls and round glasses", "june": "the small round grandmother", "alfie": "the tiny boy in the green dinosaur onesie",
    "joe": "the big farmer in the straw hat", "pike": "the thin neighbor in the checked vest", "biscuit": "the small scruffy dog", "marmalade": "the plump ginger cat",
}


VOICES = {"arthur": GRANDPA, "rosie": ROSIE, "ben": BEN, "claire": CLAIRE, "leo": LEO, "oscar": OSCAR, "june": JUNE, "joe": JOE}   # đúng giọng cảnh 1 (voices.py)


def voice(who): return VOICES.get(who) or BY_KEY["nv_" + who]["voice"]


def sc(who, ref, img, before, speaker, en, after):
    return S(list(who), ref, img, before, voice(speaker), en, "", after)


A, R, B, C, L, O, J, AL, JO, P, BI, M = (LOOK[k] for k in ("arthur", "rosie", "ben", "claire", "leo", "oscar", "june", "alfie", "joe", "pike", "biscuit", "marmalade"))

# thầy 09/12/2026: cảnh đánh đàn bai601a «tay và tay áo ko đúng» — tả rõ tay áo xắn, hai bàn tay đặt trên phím, nhìn ngang.
# phim → (cảnh 2, cảnh 3, cảnh 4, số (người, con vật) của khung 2, 3, 4)
NEW = {
    # ——— Lesson 1
    "bai601a": ([
        sc(("ben", "rosie"), None, f"in the cozy living room, {R} sits at an old upright piano, seen from the side, sleeves pushed up above her elbows and both small hands resting clearly on the white keys, and plays a wobbly tune while {B} stands beside her; exactly two people",
           "the little girl plays one wrong note and winces", "ben", "Play it again and again. You'll get better.", "she nods and starts the tune again"),
        sc((), "F", f"the same living room with the same two people and nobody else: the little girl, sleeves pushed up above her elbows, plays a smooth happy tune with both small hands clearly on the white keys and {B} claps; exactly two people",
           "the little girl plays the tune smoothly and smiles", "ben", "Beautiful, Rosie! Practice makes perfect.", "she plays the last note, rests both hands on the white keys and smiles happily"),
        sc(("ben", "rosie"), None, f"in the sunny garden, {B} juggles four oranges happily, three of them in the air and one in his hand, and none of them is falling, while {R} watches with a grin; exactly two people",
           "the man tosses the oranges and they bounce away", "rosie", "Try again, Daddy. Practice makes perfect!", "the man picks up the oranges and tries once more")],
        [2, 2, 2]),
    "bai601b": ([
        sc(("june", "oscar"), None, f"on a sunny farmhouse porch, {O} struggles to carry a big full watering can while {J} watches; exactly two people",
           "the boy lifts the heavy watering can and staggers", "oscar", "It's too heavy. Please help me carry it.", "the grandmother steps forward and takes one side"),
        sc((), "F", f"the same porch with the same two people and nobody else: both carry the watering can between them and water the flowers; exactly two people",
           "the grandmother and the boy lift the can together", "june", "Of course, dear. Glad to lend a hand.", "the boy waters the flowers and grins"),
        sc(("june", "oscar"), None, f"in the warm farmhouse kitchen, {J} holds a huge bowl of dough while {O} stands on a stool and stirs it with both arms; exactly two people",
           "the boy stirs the dough with both arms", "oscar", "Grandma, I'll lend a hand with the bread!", "dough splashes on his glasses and they both laugh")],
        [2, 2, 2]),
    "bai601d": ([
        sc(("rosie", "biscuit"), None, f"in a sunny farmhouse garden, {R} wipes her forehead beside a wheelbarrow full of weeds while {BI} sits panting; exactly one girl and one dog",
           "the little girl wipes her forehead and sighs", "rosie", "We worked hard today. Let's rest a little.", "the dog flops down and the girl sits beside it"),
        sc((), "F", f"the same garden with the same girl and dog and nobody else: the little girl lies in a striped hammock with a glass of lemonade and the dog curls up on her tummy; exactly one girl and one dog",
           "the hammock swings gently", "rosie", "Now we take it easy, Biscuit.", "the dog closes its eyes and the girl smiles"),
        sc(("rosie", "biscuit"), None, f"on a farmhouse porch, {BI} runs round and round chasing its own tail while {R} sits and watches; exactly one girl and one dog",
           "the dog spins round faster and faster", "rosie", "Take it easy, Biscuit! You'll get dizzy.", "the dog tumbles over and the girl laughs")],
        [(1, 1), (1, 1), (1, 1)]),
    "bai601e": ([
        sc(("oscar", "rosie"), None, f"at the wooden table in the warm farmhouse kitchen, {O} solves a small wooden puzzle while {R} stares at him impressed; exactly two people",
           "the boy presses the last piece into the puzzle", "oscar", "So easy! I finished it in one minute.", "the boy brushes off his hands proudly"),
        sc((), "F", f"the same kitchen table with the same two people and nobody else: the boy holds up the finished puzzle and the little girl hands him a slice of cake; exactly two people",
           "the little girl puts a slice of cake in front of him", "rosie", "Oscar, that puzzle was a piece of cake!", "the boy takes a big bite and grins"),
        sc(("oscar", "rosie"), None, f"in the sunny farmhouse garden, {R} sits at a small wooden table and sets the last wooden block on top of a neat tall tower of colorful blocks while {O} stands beside the table with his mouth open; exactly two people",
           "the little girl sets the last block on top", "rosie", "Building this tower is a piece of cake.", "she claps her hands and he cheers")],
        [2, 2, 2]),
    "bai601f": ([
        sc(("arthur", "rosie"), None, f"on a farmhouse garden path at sunrise, {R} pulls {A} by the hand while he walks slowly with a walking stick; exactly two people",
           "the little girl tugs his hand and looks ahead", "rosie", "Hurry up, Grandpa! The bus leaves soon.", "the grandfather chuckles and walks a little faster"),
        sc((), "F", f"the same garden path with the same two people and nobody else: the little girl runs ahead waving and the grandfather walks briskly after her swinging his arms, his flat tweed cap sitting snugly down on his head; exactly two people",
           "the little girl runs ahead and waves", "rosie", "Get a move on, Grandpa! It's coming!", "the grandfather puffs and walks faster"),
        sc(("arthur", "rosie"), None, f"in the farmhouse kitchen, {A} slowly butters one piece of toast while {R} taps her foot beside a school backpack; exactly two people",
           "the grandfather butters the toast very slowly", "rosie", "Grandpa, get a move on, I'll be late!", "the grandfather quickly hands her the toast")],
        [2, 2, 2]),
    # ——— Lesson 2
    "bai602a": ([
        sc(("joe", "rosie"), None, f"in a sunny farmyard, {R} points at a huge haystack beside a tiny wheelbarrow while {JO} stares at it with his hands on his hips; exactly two people",
           "the big farmer scratches his head under his hat", "joe", "Talking is simple. Doing it is hard.", "the little girl giggles and hands him a pitchfork"),
        sc((), "F", f"the same farmyard with the same two people and nobody else: the farmer pushes the tiny wheelbarrow loaded with a mountain of hay and sweats while the little girl cheers; exactly two people",
           "the farmer pushes the wobbling wheelbarrow", "joe", "Moving this hay is easier said than done!", "a little hay falls off and the girl claps"),
        sc(("joe", "rosie"), None, f"in a warm barn, {JO} sits on a tiny stool trying to milk one huge brown cow while the stool wobbles and {R} laughs; exactly two people and one cow",
           "the farmer sits down on the tiny stool", "rosie", "Milking a cow is easier said than done!", "the cow turns its head and the farmer sighs")],
        [2, 2, (2, 1)]),
    "bai602b": ([
        sc(("ben", "rosie"), None, f"at the kitchen table, {R} points proudly at a big bright painting of a yellow sun on a sheet of paper while {B} grins; exactly two people",
           "the little girl points at the sun painting", "ben", "Yes, that's exactly right, Rosie!", "the man gives her a gold star sticker"),
        sc((), "F", f"the same kitchen table with the same two people and nobody else: the little girl holds up a gold star sticker and the man claps; exactly two people",
           "the little girl holds up the sticker", "ben", "You hit the nail on the head, Rosie!", "she sticks it on his nose and they laugh"),
        sc(("ben", "rosie"), None, f"in the garden shed, {R} bangs a tiny hammer exactly onto a small nail in a wooden plank while {B} holds the plank; exactly two people",
           "the little girl swings the tiny hammer", "ben", "Perfect! You hit the nail on the head.", "the little girl blows on the hammer like a cowboy")],
        [2, 2, 2]),
    "bai602c": ([
        sc(("oscar", "rosie"), None, f"at the farmhouse table, {O} explains a board game with colored cards while {R} frowns, puzzled; exactly two people",
           "the little girl frowns at the cards, then her eyes widen", "rosie", "Oh! Now I understand how the game works.", "the boy nods happily"),
        sc((), "F", f"the same table with the same two people and nobody else: the little girl moves a game piece happily and the boy gives a thumbs up; exactly two people",
           "the little girl moves her piece forward", "oscar", "Great! You get the picture now.", "she cheers and the boy laughs"),
        sc(("oscar", "rosie"), None, f"in the farmhouse hallway, {O} points at muddy footprints leading to an empty cookie jar while {R} nods with folded arms; exactly two people",
           "the boy points at the muddy footprints", "rosie", "Muddy footprints, empty jar. I get the picture!", "the boy hides his muddy shoes behind him")],
        [2, 2, 2]),
    "bai602d": ([
        sc(("arthur", "rosie"), None, f"in the cozy farmhouse library, {A} holds up one plain brown old book while {R} reads the first page; exactly two people",
           "the grandfather holds the old book out to her", "arthur", "It looks old and plain, but it's wonderful.", "the little girl's eyes grow wide"),
        sc((), "F", f"the same library with the same two people and nobody else: the little girl hugs the old book with sparkling eyes while the grandfather smiles; exactly two people",
           "the little girl hugs the book tightly", "rosie", "I won't judge a book by its cover.", "the grandfather chuckles"),
        sc(("arthur", "rosie"), None, f"in the farmhouse kitchen, {A} holds out one lumpy ugly brown pie on a plate while {R} looks at it suspiciously; exactly two people",
           "the little girl sniffs the lumpy pie", "arthur", "Don't judge a book by its cover, Rosie.", "she takes a bite and her face lights up")],
        [2, 2, 2]),
    "bai602e": ([
        sc(("arthur", "biscuit"), None, f"in the farmhouse garden at dusk, {A} throws a stick and {BI} runs back proudly holding one tiny leaf; exactly one man and one dog",
           "the dog trots back with the little leaf", "arthur", "That's not what I wanted, Biscuit. The stick!", "the dog wags its tail anyway"),
        sc((), "F", f"the same garden with the same man and dog and nobody else: the dog sits proudly with a leaf in its mouth while the grandfather shakes his head; exactly one man and one dog",
           "the grandfather shakes his head", "arthur", "Biscuit, you really miss the point!", "the dog drops the leaf and licks his hand"),
        sc(("arthur", "biscuit"), None, f"in the cozy sitting room, {A} points at a chess board while {BI} runs off carrying the little wooden knight; exactly one man and one dog",
           "the dog snatches the wooden knight and runs", "arthur", "No, Biscuit, you miss the point of chess!", "the grandfather sighs and the dog wags its tail")],
        [(1, 1), (1, 1), (1, 1)]),
    "bai602f": ([
        sc(("rosie", "arthur"), None, f"in the cozy sitting room, {R} recites a poem with her eyes closed while {A} holds a closed book in his lap; exactly two people",
           "the little girl speaks with her eyes closed", "rosie", "I can say the whole poem without looking.", "she opens her eyes and grins"),
        sc((), "F", f"the same sitting room with the same two people and nobody else: the grandfather applauds with the book in his lap and the little girl bows; exactly two people",
           "the grandfather claps his hands", "arthur", "Wonderful! You really learned it by heart.", "the little girl takes a deep bow"),
        sc(("rosie", "arthur"), None, f"in the sunny garden, {R} counts on her fingers while {A} pulls weeds beside her; exactly two people",
           "the little girl counts on her fingers", "rosie", "Grandpa, I learned all my numbers by heart!", "the grandfather lets out a proud laugh")],
        [2, 2, 2]),
    # ——— Lesson 3
    "bai603a": ([
        sc(("rosie", "biscuit"), None, f"at the sunny picnic in the park, {R} hugs {BI} tightly while small pink hearts float above them; exactly one girl and one dog",
           "the little girl hugs the dog and closes her eyes", "rosie", "I adored you from the very first look.", "the dog licks her nose"),
        sc((), "F", f"the same picnic with the same girl and dog and nobody else: the little girl kisses the dog's nose while many pink hearts glow around them; exactly one girl and one dog",
           "the little girl kisses the dog's nose", "rosie", "It was love at first sight, Biscuit!", "the dog wags its tail and hearts float up"),
        sc(("rosie", "biscuit"), None, f"in front of a bakery window, {R} stares with shining eyes at one enormous pink strawberry cake while {BI} sits beside her; exactly one girl and one dog",
           "the little girl presses her nose against the window", "rosie", "Biscuit, it's love at first sight!", "the dog sighs and licks its lips")],
        [(1, 1), (1, 1), (1, 1)]),
    "bai603b": ([
        sc(("ben", "rosie"), None, f"in front of a neighbor's front door, {R} stands shyly holding a plate of cookies while {B} gives her an encouraging look; exactly two people",
           "the little girl hides behind the plate", "ben", "Don't be shy. Smile and say hello first.", "the little girl takes a deep breath"),
        sc((), "F", f"the same doorway with the same two people and nobody else: the little girl smiles and holds out the cookies while the man beams; exactly two people",
           "the little girl holds out the plate", "ben", "Well done, Rosie. Cookies really break the ice!", "the door opens and warm light spills out"),
        sc(("ben", "rosie"), None, f"in the busy bakery, {B} wears a ridiculous floppy paper hat and crosses his eyes while {R} giggles; exactly two people",
           "the man puts on the paper hat and crosses his eyes", "rosie", "Daddy's silly hat helps to break the ice!", "the man bows and the hat falls off")],
        [2, 2, 2]),
    "bai603c": ([
        sc(("alfie", "rosie"), None, f"at the kitchen table, {AL} sits sad with big tears rolling down his cheeks while {R} hugs him; exactly two people",
           "the tiny boy sniffs and wipes his nose", "rosie", "Alfie is crying because his toy is broken.", "the little girl pats his back gently"),
        sc((), "F", f"the same kitchen table with the same two people and nobody else, only one little boy: the boy in the green dinosaur onesie, still sitting in the same chair, now sobs with his mouth open; the little girl next to him has let go of him and holds up a small red wooden toy car in one hand; one loose wheel lies on the table; exactly two people",
           "the little girl holds up the broken toy car", "rosie", "It breaks my heart to see him cry.", "the tiny boy hiccups and looks up"),
        sc(("alfie", "rosie"), None, f"at the kitchen table, {AL} reaches for the last heart-shaped cookie on a plate while {R} holds her hands out; exactly two people",
           "the tiny boy reaches for the cookie", "rosie", "Please don't, Alfie. You'll break my heart!", "the tiny boy hands her half and she smiles")],
        [2, 2, 2]),
    "bai603d": ([
        sc(("arthur", "june"), None, f"at the farmhouse garden gate, {J} hugs {A}, who has just arrived with an old brown suitcase; exactly two people",
           "the grandmother opens the gate and hugs him", "june", "It's been months since I last saw you!", "the grandfather chuckles and drops his suitcase"),
        sc((), "F", f"the same garden gate with the same two people and nobody else: the grandmother holds both of his hands and smiles up at him; exactly two people",
           "the grandmother holds both his hands", "june", "Long time no see, Arthur! Come for tea.", "they walk together towards the farmhouse"),
        sc(("arthur", "june"), None, f"in the cozy sitting room, {A} lifts a dusty old teapot out of a cupboard while {J} laughs beside him; exactly two people",
           "the grandfather lifts out the dusty teapot", "arthur", "Long time no see, old teapot!", "the grandmother wipes the dust with her apron")],
        [2, 2, 2]),
    "bai603e": ([
        sc(("leo", "rosie"), None, f"in the cozy sitting room, {L} looks dreamily out of the window with small pink hearts floating above his head while {R} watches him; exactly two people",
           "the young man sighs and leans on the window", "leo", "I met someone wonderful. I adore her.", "the little girl raises her eyebrows"),
        sc((), "F", f"the same sitting room with the same two people and nobody else: the little girl giggles holding a toy heart and the young man blushes; exactly two people",
           "the little girl giggles and points at him", "rosie", "Uncle Leo, you fell in love!", "the young man hides his red face in a cushion"),
        sc(("leo", "rosie"), None, f"in the sunny garden, {L} bites into one huge red strawberry with his eyes closed while small hearts float above him and {R} giggles; exactly two people",
           "the young man bites the huge strawberry", "leo", "I think I'm falling in love with strawberries!", "juice drips from his chin and the girl laughs")],
        [2, 2, 2]),
    "bai603f": ([
        sc(("rosie", "pike"), None, f"beside the wooden lemonade stand in front of the farmhouse, {P} peeks at a little notebook while {R} hugs it to her chest; exactly two people",
           "the neighbor leans in to peek at the notebook", "rosie", "That's private, Mr. Pike. It doesn't concern you.", "the neighbor straightens up and whistles"),
        sc((), "F", f"the same lemonade stand with the same two people and nobody else: the little girl hugs the notebook and shakes her head while the neighbor shrugs; exactly two people",
           "the little girl shakes her head firmly", "rosie", "Sorry, Mr. Pike, it's none of your business.", "the neighbor sniffs and looks away"),
        sc(("rosie", "pike"), None, f"in the farmhouse hallway, {R} hugs one closed envelope to her chest with both hands while {P} bends forward beside her, curious, with his hands resting on his knees; exactly two people",
           "the neighbor stretches his neck to peek at the envelope", "rosie", "My letter is none of your business!", "the neighbor tiptoes away with his nose in the air")],
        [2, 2, 2]),
    # ——— Lesson 4
    "bai604a": ([
        sc(("rosie", "arthur"), None, f"in the sunny meadow, {R} holds a tiny kite on a short string and looks up at a cloudless sky while {A} stands beside her; exactly two people",
           "the little girl lifts the kite and looks up", "arthur", "Don't expect too much. There's almost no wind.", "the little girl pouts and keeps holding the string"),
        sc((), "F", f"the same meadow with the same two people and nobody else: the little girl looks up smiling as the tiny kite lifts slightly in the air; exactly two people",
           "the kite flutters a little", "rosie", "I won't get my hopes up too high.", "the kite drops and she laughs"),
        sc(("rosie", "arthur"), None, f"in the farmhouse kitchen, {R} sits at the wooden table looking at one flat burnt black cake on a plate while {A} stands beside the table; exactly two people",
           "the little girl leans over to look at the cake", "arthur", "Don't get your hopes up, Rosie. It's burnt!", "the little girl giggles and takes a spoon")],
        [2, 2, 2]),
    "bai604b": ([
        sc(("rosie", "joe"), None, f"in a warm barn, {R} and {JO} stare at a closed wooden box with small air holes standing on a hay bale; exactly two people",
           "the box rattles a little", "joe", "I don't know yet. We'll find out later.", "the little girl leans closer to the box"),
        sc((), "F", f"the same barn with the same two people and nobody else: the lid of the wooden box now has a tiny crack and both lean closer; exactly two people",
           "a tiny crack opens in the lid", "joe", "No need to guess. We'll wait and see.", "a little beak pokes out and they gasp"),
        sc(("rosie", "joe"), None, f"in the farm garden, {R} plants a small seed in a flower pot while {JO} watches with his arms crossed; exactly two people",
           "the little girl pats the soil over the seed", "rosie", "Will it grow? We'll wait and see.", "a tiny green sprout pops up and they cheer")],
        [2, 2, 2]),
    "bai604c": ([
        sc(("leo", "rosie"), None, f"in the bright apartment, {L} holds up two shirts, one red and one blue, looking undecided while {R} waits on the sofa; exactly two people",
           "the young man holds up first one shirt and then the other", "rosie", "Don't choose now, Uncle Leo. Decide tomorrow.", "the young man scratches his head"),
        sc((), "F", f"the same apartment with the same two people and nobody else: the young man hangs the shirts up and yawns in pajamas while the little girl smiles; exactly two people",
           "the young man hangs the shirts and yawns", "leo", "Good idea, Rosie. I'll sleep on it.", "he flops onto the sofa and snores softly"),
        sc(("leo", "rosie"), None, f"in a toy shop, {L} stands in front of a gigantic teddy bear as tall as himself while {R} holds his hand; exactly two people",
           "the young man looks up at the giant bear", "leo", "Buy the giant teddy? I'll sleep on it.", "the little girl hugs the bear's foot")],
        [2, 2, 2]),
    "bai604d": ([
        sc(("rosie", "arthur"), None, f"in the farmhouse garden, {R} holds a folded picnic blanket and looks anxiously up at one small gray cloud while {A} sets a plate of sandwiches on a small table; exactly two people",
           "the little girl looks up at the little cloud", "arthur", "Don't worry now. Fix problems when they happen.", "the little girl spreads the blanket on the grass"),
        sc((), "F", f"the same garden with the same two people and nobody else: the little girl and the grandfather sit on the picnic blanket under a blue sky happily eating sandwiches; exactly two people",
           "the grandfather hands the little girl a sandwich", "arthur", "If it rains, we'll cross that bridge then.", "the little girl smiles and takes a big bite"),
        sc(("rosie", "arthur"), None, f"in the farmhouse kitchen, {R} holds one cookie beside a big glass jar that is almost empty while {A} raises one eyebrow; exactly two people",
           "the little girl takes a cookie out of the nearly empty jar", "rosie", "No more cookies tomorrow? We'll cross that bridge!", "the grandfather laughs and takes the last cookie")],
        [2, 2, 2]),
    "bai604e": ([
        sc(("rosie", "marmalade"), None, f"on a quiet pond bank, {R} sits on a blanket with a picnic while {M} naps beside her; exactly one girl and one cat",
           "the little girl lies back on the blanket", "rosie", "No plans today. Let's just see what happens.", "the cat stretches and purrs"),
        sc((), "F", f"the same pond bank with the same girl and cat and nobody else: the little girl and the cat sit together on the blanket on the grass and watch one little paper boat floating on the pond; exactly one girl and one cat",
           "the little paper boat drifts slowly across the pond", "rosie", "Okay, today we go with the flow.", "the cat yawns and the girl hums"),
        sc(("rosie", "marmalade"), None, f"in the cozy sitting room, {R} dances happily to music while {M} sways its tail on the sofa; exactly one girl and one cat",
           "the little girl spins round and round", "rosie", "Dance with me, Marmalade. Go with the flow!", "the cat closes its eyes and sways")],
        [(1, 1), (1, 1), (1, 1)]),
    "bai604f": ([
        sc(("oscar", "rosie"), None, f"at the colorful ice cream cart in the sunny square, {O} stands before many flavours scratching his head while {R} waits behind him; exactly two people",
           "the boy points at one flavour and then another", "oscar", "Chocolate or vanilla? I really can't decide.", "the little girl sighs and rolls her eyes"),
        sc((), "F", f"the same ice cream cart with the same two people and nobody else: the boy holds a cone with one scoop and the little girl gives him a thumbs up; exactly two people",
           "the boy holds up his cone with one scoop", "rosie", "Finally, you made up your mind!", "the boy licks it and smiles"),
        sc(("oscar", "rosie"), None, f"in the farmhouse hallway, {O} holds one red sneaker and one blue sneaker beside the front door while {R} taps her foot; exactly two people",
           "the boy holds up the two sneakers", "rosie", "Oscar, make up your mind, we're late!", "the boy puts on both different sneakers")],
        [2, 2, 2]),
    # ——— Lesson 5
    "bai605a": ([
        sc(("pike", "rosie"), None, f"in the farmhouse sitting room, {P} sits at a wooden table, trembling with very wide eyes, while {R} sits beside him and puts a tiny black plastic toy spider with eight legs and no wings on the table; exactly two people and one toy spider",
           "the neighbor stares at the tiny toy spider and shakes", "pike", "I'm really, really frightened of that spider!", "the little girl giggles and waves the toy"),
        sc((), "F", f"the same sitting room with the same two people and nobody else, only one man: the man with the grey mustache, still in the same chair, leans far back with both open hands raised in front of his chest, very wide eyes and open mouth, while the little girl has picked the tiny toy spider up and holds it in her fingers, so the table in front of them is now completely bare with nothing crawling on it; exactly two people and only one toy spider in the whole picture, the one in the girl's hand",
           "the neighbor leans far back and raises both hands", "pike", "I'm scared to death of spiders, even toys!", "the little girl puts the toy in her pocket"),
        sc(("pike", "rosie"), None, f"in the garden at night, {P} jumps back from a harmless owl sitting on the fence while {R} holds a lantern; exactly two people and one owl",
           "the owl hoots and the neighbor jumps", "rosie", "It's only an owl. Scared to death?", "the owl blinks and the neighbor straightens his vest")],
        [(2, (0, 1)), (2, (0, 1)), (2, 1)]),
    "bai605b": ([
        sc(("pike", "arthur"), None, f"over the garden fence, {P} stares at {A}'s shiny new red bicycle while {A} polishes it proudly; exactly two people",
           "the neighbor stares at the bicycle and sighs", "pike", "I want one like that. It isn't fair!", "the grandfather rings the bicycle bell"),
        sc((), "F", f"the same garden fence with the same two people and nobody else: the thin man on the left with the grey mustache and checked vest now has bright leaf-green skin on his face and hands, the old grandfather on the right with the white beard keeps his warm pink skin and polishes the bicycle; exactly two people",
           "the neighbor's face slowly turns green", "arthur", "Pike, you look green with envy!", "the neighbor ducks behind the fence"),
        sc(("pike", "arthur"), None, f"at the farmers market, {P} holds a tiny scraggy cabbage and stares at {A} who holds up a gigantic round cabbage; exactly two people",
           "the neighbor looks at the gigantic cabbage and sighs", "arthur", "Don't be green with envy. Have a leaf.", "the grandfather hands him one leaf")],
        [2, 2, 2]),
    "bai605c": ([
        sc(("june", "rosie"), None, f"in the flower garden, {J} sits in a rocking chair knitting with a calm smile while {R} sits beside her on the grass; exactly two people",
           "the grandmother knits and hums", "june", "I locked the door. Now I feel calm.", "the little girl rests her head on her knee"),
        sc((), "F", f"the same flower garden with the same two people and nobody else: the grandmother has her eyes closed and a plump white dove sits on her shoulder; exactly two people and one bird",
           "a white dove lands on her shoulder", "june", "Ah, peace of mind. Nothing to worry about.", "the little girl smiles and the dove coos"),
        sc(("june", "rosie"), None, f"in the warm kitchen, {R} sits at the wooden table with a happy smile while {J} stands beside the table holding one small cake on a plate with both hands; exactly two people",
           "the grandmother brings the cake to the table", "rosie", "Grandma, the cake is safe. Peace of mind!", "the grandmother sets the cake down and smiles")],
        [2, (2, 1), 2]),
    "bai605d": ([
        sc(("joe", "rosie"), None, f"in the muddy farmyard under a small gray rain cloud, {JO} holds a bucket with a broken handle while {R} holds an umbrella over him; exactly two people",
           "the farmer looks at the broken bucket and sighs", "joe", "First the rain, then mud, now a hole!", "the little girl lifts the umbrella higher"),
        sc((), "F", f"the same muddy farmyard with the same two people and nobody else: the farmer, now bareheaded with both hands empty, stamps one boot on his straw hat lying flat in the mud while the little girl holds the umbrella; exactly two people",
           "the farmer stamps his hat into the mud", "joe", "A hole in my boot? The last straw!", "the little girl covers her mouth and giggles"),
        sc(("joe", "rosie"), None, f"in the barn, {JO} puts one more hay bale on a tall wobbling stack while {R} covers her eyes; exactly two people",
           "the farmer lifts one more hay bale", "rosie", "Careful, Joe! That one is the last straw!", "the stack wobbles and settles softly")],
        [2, 2, 2]),
    "bai605e": ([
        sc(("alfie", "marmalade", "claire"), None, f"on the kitchen floor, {AL} sits next to an overturned milk bottle and a puddle of milk while {C} crouches beside him and {M} watches; exactly two people and one cat",
           "the bottle rolls slowly across the floor", "claire", "Oops! The milk is gone. Never mind.", "the tiny boy looks up at her"),
        sc((), "F", f"the same kitchen with the same two people and one cat and nobody else: the plump cat laps up the milk while the tiny boy giggles and the woman smiles; exactly two people and one cat",
           "the cat laps up the milk", "claire", "Don't cry over spilled milk, Alfie.", "the tiny boy giggles"),
        sc(("alfie", "marmalade", "claire"), None, f"in the kitchen, {C} holds a burnt black cake on a plate while {AL} giggles and {M} sniffs it; exactly two people and one cat",
           "the woman lifts the burnt black cake", "claire", "Burnt cake? Don't cry over spilled milk!", "the cat sniffs the cake and walks away")],
        [(2, 1), (2, 1), (2, 1)]),
    "bai605f": ([
        sc(("pike", "rosie"), None, f"in the farmhouse garden, {P} stamps his foot beside a rusty stuck gate, red-faced with little puffs of steam from his ears, while {R} covers her ears; exactly two people",
           "the neighbor stamps his foot and puffs", "pike", "I got so angry and shouted. I'm sorry.", "the little girl lowers her hands"),
        sc((), "F", f"the same garden gate with the same two people and nobody else: the neighbor bows apologetically and the little girl pats his arm; exactly two people",
           "the little girl pats his arm", "rosie", "It's okay, Pike. Anyone can lose their temper.", "the neighbor straightens his vest and smiles"),
        sc(("pike", "rosie"), None, f"in the farmhouse hall, {P} wrestles with a tangled green garden hose with little puffs of steam from his ears while {R} stands beside him; exactly two people",
           "the neighbor tugs at the tangled hose", "rosie", "Careful, Mr. Pike. Don't lose your temper!", "the hose springs loose and the neighbor sits down")],
        [2, 2, 2]),
}


def apply(films):
    """Thay cảnh 2–4 của các phim trong NEW; trả về {phim: (đếm khung 2, 3, 4)} cho HEADS."""
    heads = {}
    for film, (shots, counts) in NEW.items():
        films[film]["shots"] = films[film]["shots"][:1] + shots
        heads[film] = counts
    return heads


def retake(seeds, verdicts, step=10, seed=11):
    """Khoá phải sinh lại: khung F, T, P và clip c2–c4 của mọi phim trong NEW (cảnh 1 = khung den + clip c1 giữ nguyên).
    Đổi hạt giống (worker thấy tệp cũ lỗi thời thì cất sang tên khác rồi sinh lại, không xoá) và xoá kết quả soát cũ để đếm lượt lại từ đầu. Trả danh sách khoá."""
    keys = [f"{film}-{part}" for film in NEW for part in ("F", "T", "P", "c2", "c3", "c4")]
    for key in keys:
        seeds[key] = seeds.get(key, seed) + step
        verdicts.pop(key, None)
    return keys
