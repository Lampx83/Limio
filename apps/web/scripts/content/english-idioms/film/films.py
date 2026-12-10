"""Cảnh quay của 10 phim mẫu «under the weather». Mỗi phim 4 cảnh: c1 nghĩa đen, c2 nghĩa bóng, c3 và c4 cú lật.
Phim 21 (thầy, 03/12/2026): sau thẻ đếm ngược, cảnh 2 nói NGHĨA bằng lời thường (không nhắc thành ngữ) để người xem tự đối chiếu; cảnh 3, 4 mới dùng lại thành ngữ.
Mỗi cảnh có khung đầu riêng: `ref` = khung dùng làm ảnh mẫu để giữ nhân vật (None = vẽ mới). Một người nói mỗi cảnh, không nhắc bàn tay, không xin chữ.
"""
BEN = "a young man with a relaxed British voice"
EMMA = "a young woman with a clear soft British voice"
MARCUS = "a young man with a calm deep American voice"
TOM = "a young man with an expressive American voice"
DAVIS = "a woman with a calm dry British voice"
DETEC = "a woman with a low suspicious American voice"
BOSS = "a middle-aged man with a nervous British voice"
COW = "a young woman with a flat tired American voice"
DAD = "a tired middle-aged man with a warm American voice"
KID = "a cheerful six-year-old girl with a small clear American voice"
CATV = "a small theatrical cartoon voice, speaking English"
OWNER = "a young woman with a sweet American voice"
BOY = "a young boy with a clear American voice"
CLOUD = "a squeaky friendly cartoon voice, speaking English"
PENG = "a small high cartoon voice, speaking English"
PENG2 = "a cheerful deeper cartoon voice, speaking English"
CAPY = "a very slow calm deep voice, speaking English"
STORK = "a sharp stern cartoon voice, speaking English"


def C(frame, ref, img, action, voice="", en="", vi="", sec=5):
    return dict(frame=frame, ref=ref, img=img, action=action, voice=voice, en=en, vi=vi, sec=sec)


def den(action, voice="", en="", vi="", sec=5):
    return C("den", None, "", action, voice, en, vi, sec)


FILMS = {
    1: [den("rain keeps pouring only on him, he looks up at the little cloud, wipes nothing, sighs and complains", BEN, "Why is it only raining on me?", "Sao mưa chỉ trút xuống mỗi mình tôi?"),
        C("F", "den", "the same young man with messy brown hair and freckles wrapped to the chin in a worn checked blanket in a dim messy bedroom with drawn curtains, red nose, sitting close to a laptop camera, looking miserable",
          "he coughs weakly into the camera and says in a feeble voice", BEN, "Ms. Davis, I'm a bit under the weather today.", "Thưa cô, hôm nay em hơi mệt trong người.", 5),
        C("T", "F", "the same young man in the same checked blanket which has slipped to his waist, wearing a bright flowered beach shirt, behind him a sunny beach with blue sea and a seagull",
          "the blanket slides down, a seagull squawks loudly right behind him, he freezes with wide guilty eyes", "", "", "", 4),
        C("P", None, "a 42-year-old Black British woman with short natural curly hair and a coral-red blazer sitting at a cluttered office desk, looking at a laptop screen with one raised eyebrow",
          "she leans toward the laptop, raises an eyebrow and says drily", DAVIS, "Under the weather? Looks like lovely weather to me.", "Mệt vì thời tiết à? Cô thấy trời đẹp lắm mà.", 5)],
    2: [den("rain pours only on her as she walks, she stops and looks up, annoyed", EMMA, "Why does the rain follow me?", "Sao mưa cứ bám theo mình vậy?"),
        C("F", "den", "the same young woman curled on a small sofa in a cluttered apartment at night, phone held against her ear by her shoulder, pale face, grey sweater",
          "she speaks softly into the phone with a weak voice", EMMA, "Sorry, Tom. I'm under the weather tonight.", "Xin lỗi Tom, tối nay em hơi mệt."),
        C("T", None, "a rain-soaked young foreign man with curly ginger hair and round glasses standing at an apartment door at night, a wet paper food bag tucked under his arm, hopeful worried face",
          "water drips from his hair, he knocks with his elbow and calls gently", TOM, "I brought you hot soup!", "Anh mang súp nóng tới đây!", 4),
        C("P", "F", "the same young woman now smiling brightly in a living room decorated with balloons and a birthday cake with candles, friends cheering behind",
          "she grins, the friends cheer, and she says happily", EMMA, "Surprise! Happy birthday! I was not sick at all.", "Bất ngờ chưa! Chúc mừng sinh nhật! Em có ốm đâu.", 5)],
    3: [den("the lamp light shakes slightly, rain falls from the small cloud on the man, the woman detective narrows her eyes and asks", DETEC, "So. You are under the weather?", "Vậy là anh đang “dưới thời tiết”?"),
        C("F", "den", "a nervous middle-aged white British office manager in a creased shirt standing in an empty open-plan office with many vacant chairs, phone held against his ear by his shoulder",
          "he glances around and says nervously", BOSS, "Sorry. My whole team is under the weather today.", "Xin lỗi, hôm nay cả nhóm tôi đều ốm.", 5),
        C("T", "den", "the same woman detective in the wrinkled trench coat leaning close over an office desk, studying a leather shoe covered in sand under a desk lamp",
          "she studies the shoe closely, looks up at the camera and says slowly", DETEC, "Sand... on a sick man's shoe.", "Cát... trên giày của người đang ốm.", 5),
        C("P", "F", "the same middle-aged office manager now wearing a flowered beach shirt and sunglasses pushed up on his head, sunburnt red face, caught in the office doorway",
          "he smiles awkwardly and confesses", BOSS, "Okay. We had a lovely beach day.", "Thôi được. Cả nhóm đi biển vui lắm.", 5)],
    4: [den("snow keeps falling only on his desk, he types calmly, then looks into the camera and says flatly", TOM, "It's fine. It happens on Mondays.", "Không sao. Thứ Hai nào cũng thế.", 5),
        C("F", "den", "the same man with curly ginger hair and glasses sitting in a plain office interview corner, red nose, a little snow still on his shoulders, facing the camera",
          "he sniffs and explains to the camera in a documentary interview", TOM, "I'm just a bit under the weather.", "Tôi chỉ hơi mệt trong người thôi.", 5),
        C("T", None, "a tired young blonde office woman wrapped in two thick scarves and a face mask pulled below her chin, sitting in a plain office interview corner, red nose",
          "she stares into the camera, sniffs loudly and says without emotion", COW, "He said that yesterday. Now we all are.", "Hôm qua anh ấy cũng nói vậy. Giờ cả phòng ốm.", 5),
        C("P", "F", "the same man with curly ginger hair and glasses standing cheerful and healthy in an office where all his white and Black coworkers lie under blankets at their desks",
          "he stretches his shoulders, beams at the camera and says brightly", TOM, "Wow. I feel great today!", "Ồ, hôm nay tôi khoẻ quá!", 4)],
    5: [den("the storm roars, he shivers and shouts toward the house", DAD, "It is so cold out here!", "Ngoài này lạnh quá!", 4),
        C("F", "den", "the same American father in a grey t-shirt lying on a living room sofa under a thin blanket, red nose, toys on the floor",
          "he turns his head weakly and says", DAD, "Daddy is under the weather today.", "Hôm nay bố hơi mệt trong người.", 5),
        C("T", "F", "a six-year-old girl with curly blonde hair fastening a bright yellow raincoat hood on the same father who lies on the sofa indoors looking confused",
          "the girl pats the hood happily and says proudly", KID, "Don't worry! Now you won't get wet!", "Bố đừng lo! Giờ bố không bị ướt nữa!", 5),
        C("P", "T", "the same six-year-old girl lying on the same sofa under the blanket with a sly smile, the father in an apron standing behind her",
          "she closes her eyes, sighs theatrically and says with a sly smile", KID, "I'm under the weather. No school today.", "Con cũng mệt. Hôm nay nghỉ học nhé.", 5)],
    6: [den("the blizzard howls, he struggles against the wind and screams heroically", TOM, "I can't feel my face!", "Tôi mất cảm giác ở mặt rồi!", 4),
        C("F", "den", "the same ginger-haired man lying dramatically in a messy student dorm bed, red nose, thermometer on the pillow, staring at the ceiling",
          "he whispers like a dying hero", TOM, "Tell my mom... I'm under the weather.", "Nhắn mẹ tôi... tôi đang ốm.", 5),
        C("T", None, "a calm young Black American man with short twists and a white T-shirt sitting on a dorm chair eating instant noodles from a cup, completely unimpressed",
          "he slurps noodles, does not look impressed and says flatly", MARCUS, "Dude. It's a cold. Drink some water.", "Ông ơi, cảm thường thôi. Uống nước đi.", 5),
        C("P", "T", "the same young Black American man now with a bright red nose and watery eyes wrapped in a blanket on the dorm chair, noodle cup forgotten",
          "he sneezes loudly, looks shocked and whispers", MARCUS, "Oh no. Now I'm under the weather.", "Thôi xong. Giờ đến lượt tôi ốm.", 5)],
    7: [den("rain falls from the angry little cloud, the cat flattens its ears and gives a long grumpy meow", sec=4),
        C("F", "den", "the same chubby orange tabby cat lying dramatically in a cushion basket indoors with a thermometer beside it, eyes half closed",
          "the cat sighs dramatically and speaks weakly", CATV, "Meow... I'm under the weather.", "Meo... em hơi mệt trong người.", 5),
        C("T", None, "a kind young blonde American woman in a cosy cardigan kneeling beside a cat basket, concerned sweet face, living room",
          "she tilts her head with concern and says sweetly", OWNER, "Poor baby. Let's go to the vet.", "Tội quá. Mình đi bác sĩ thú y nhé.", 5),
        C("P", "F", "the same chubby orange tabby cat standing upright on its back legs dancing happily on top of the cushion basket, huge grin",
          "the cat leaps up, dances wildly and shouts joyfully", CATV, "Suddenly I feel amazing!", "Tự nhiên em khoẻ re!", 4)],
    8: [den("the cloud keeps raining on his head, the boy puffs his cheeks and shouts upward", BOY, "Nimbo, get off my head!", "Nimbo, xuống khỏi đầu tớ!", 4),
        C("F", "den", "the same boy with spiky orange hair and red scarf lying in bed with a red nose, the same round blue-grey cloud mascot floating by the window",
          "the boy sniffs and says weakly", BOY, "I'm under the weather.", "Tớ hơi mệt trong người.", 4),
        C("T", "F", "the same round blue-grey cloud mascot wearing a tiny nurse cap hovering over the bed, looking proud and helpful, the boy watching",
          "the cloud bobs up and down helpfully and says", CLOUD, "I am the weather. So I will move over!", "Tớ chính là thời tiết. Để tớ tránh ra!", 5),
        C("P", "T", "the same round blue-grey cloud mascot with a red nose and watery eyes sneezing out a small bright rainbow, the boy laughing in bed",
          "the cloud sneezes a rainbow, blinks and says in a stuffy voice", CLOUD, "Uh oh. Now I'm under the weather.", "Chết rồi. Giờ tớ cũng mệt.", 5)],
    9: [den("snow keeps falling only on the penguin, it looks up and complains", PENG, "Snow again? Only on me?", "Lại tuyết? Chỉ rơi trúng tớ?", 4),
        C("F", "den", "the same clay penguin with a red nose wrapped in a knitted orange scarf lying in a tiny clay bed",
          "the penguin sniffs and says sadly", PENG, "I'm a bit under the weather.", "Tớ hơi mệt trong người.", 4),
        C("T", None, "a second chubby clay penguin with a blue bobble hat holding a tall ice cream cone against its belly, beaming proudly in a clay bedroom",
          "the penguin bounces in proudly and announces", PENG2, "Ice cream! It cures everything!", "Kem đây! Chữa bách bệnh!", 4),
        C("P", "F", "the same clay penguin in the orange scarf frozen solid inside a clear clay ice cube on the tiny bed, only the eyes moving",
          "the penguin shivers inside the ice cube and mutters through chattering beak", PENG, "Not... that... weather.", "Không phải... kiểu thời tiết... đó.", 5)],
    10: [den("lightning flashes and rain pours, the capybara does not move at all and says very slowly", CAPY, "This is fine.", "Ổn mà.", 4),
         C("F", "den", "the same expressionless capybara with a folded towel on its head soaking in a steaming outdoor hot spring, an old-fashioned phone beside its ear",
           "the capybara speaks very slowly into the phone", CAPY, "Boss... I'm under the weather.", "Sếp ơi... em hơi mệt.", 5),
         C("T", None, "a tall stern white stork in a dark suit collar standing beside a steaming outdoor hot spring, narrowed eyes",
           "the stork leans down and asks sharply", STORK, "Really? And which weather is this?", "Thật à? Đây là thời tiết nào vậy?", 5),
         C("P", "T", "the same tall stern white stork now soaking up to its chest in the steaming hot spring with a folded towel on its head, next to the expressionless capybara",
           "the stork sinks into the water with a long sigh and says", STORK, "Fine. Me too. Move over.", "Thôi được. Tôi cũng mệt. Nhích ra.", 5)],
}

QUESTIONS = {
    1: "Nếu là cô Davis, bạn sẽ đáp Ben thế nào?",
    2: "Bạn tha cho Emma vì cú lừa này không?",
    3: "Ai là người đầu têu? Bạn đoán ra từ cảnh nào?",
    4: "Công ty bạn có ngày nào cả phòng cùng ốm không?",
    5: "Hồi bé bạn từng giả ốm để nghỉ học chưa?",
    6: "Bạn là kiểu Tom hay kiểu Marcus khi bị cảm?",
    7: "Thú cưng nhà bạn có giả ốm bao giờ chưa?",
    8: "Nếu thời tiết của bạn biết nói, nó tên gì?",
    9: "Bạn sẽ mang gì cho bạn mình khi họ “under the weather”?",
    10: "Sếp của bạn sẽ làm gì khi nghe câu này?",
}

# Phương án 11–20 mới có hai khung để chọn (nghĩa đen, nghĩa bóng); viết đủ cảnh khi thầy chọn.
from options import OPTIONS as _OPS
for _o in _OPS:
    if _o["n"] > 10:
        FILMS[_o["n"]] = [den(""), C("F", "den", _o["img_bong"], "")]

# Phim đủ bốn cảnh cho hai bản hoạt hình điện ảnh (21, 24)
GRANDPA = "a warm elderly British man, gentle gravelly voice"
ROSIE = "a cheerful little British girl, bright clear voice"
CLARA = "a sweet young British woman, light melodic voice"
_o21, _o24 = _OPS[20], _OPS[23]
FILMS[21] = [
    den("rain keeps pouring from the tiny cloud onto the grandfather, water streaming off the peak of his flat cap, he takes one step aside and the cloud follows him, the little girl tilts her head", GRANDPA, "Now why is it only raining on me?", "Sao mưa chỉ rơi xuống mỗi mình ông thế này?"),
    C("F", "den", _o21["img_bong"], "the grandfather sniffs, gives a small sneeze, then smiles weakly at the little girl as she brings the mug closer", GRANDPA, "I'm not feeling very well today, Rosie.", "Hôm nay ông thấy trong người không được khoẻ, Rosie ạ."),
    C("T", "F", "the room is now a big blanket fort: colourful patchwork quilts draped high overhead and hanging down on both sides of the grandfather's armchair, a large glowing yellow paper sun hanging inside the fort between them, warm golden light on their faces, the grandfather wide-eyed with delight and the little curly-haired girl standing proudly beside him", "the paper sun lights up and warm golden light fills the blanket tent, the grandfather's eyes grow wide with delight, the girl beams", ROSIE, "Then I'll make you some nicer weather!", "Vậy cháu sẽ làm cho ông một bầu trời đẹp hơn!"),
    C("P", "T", "inside the warm blanket tent the grandfather and the little girl sit close together, the tiny grey cloud now floating above the girl's head, one drop on her pink nose", "the tiny cloud drifts over the girl and she gives a big sneeze, the grandfather chuckles and pulls the blanket around her", GRANDPA, "Oh dear. Now you're under the weather too!", "Ôi, giờ đến lượt cháu bị mệt rồi!"),
]
# Nhịp cảnh (thầy, 03/12/2026): vài giây im lặng cho người xem hiểu bối cảnh, câu thoại, rồi còn một khoảng phản ứng. Mỗi cảnh ~7,5 s.
_BEATS21 = [
    ("rain pours from the tiny cloud onto the grandfather only, water streaming off the peak of his flat cap, he takes one slow step aside, the cloud follows him, he looks up at it, puzzled",
     "he holds his arms out, shrugs and looks down at the little girl, who tilts her head and smiles while the rain keeps falling on him alone"),
    ("the grandfather sits wrapped in the knitted blanket, sniffs and gives one small sneeze while the little girl walks closer with the steaming mug",
     "he takes the warm mug, sighs and smiles weakly at her, and she looks at him with concern, then starts to think"),
    ("the little girl thinks for a moment, her face brightens, and the big paper sun inside the blanket tent lights up, filling it with warm golden light",
     "the grandfather's eyes grow wide with delight, he laughs quietly and the girl beams proudly"),
    ("the grandfather and the girl sit happily in the warm tent, the tiny grey cloud drifts over and stops above the girl's head, a raindrop lands on her nose and she gives a big sneeze",
     "the grandfather chuckles and pulls the blanket around her, they snuggle together and smile while the tiny cloud floats above them"),
]
for _c, (_b, _a) in zip(FILMS[21], _BEATS21): _c.update(before=_b, after=_a, sec=10)
FILMS[24] = [
    den("the young baker woman sings and twirls in the sunny meadow while the little cloud pours only on her, the ducklings shake water off their fluffy feathers", CLARA, "Such a lovely day! Except right here.", "Trời đẹp quá! Trừ đúng chỗ này."),
    C("F", "den", _o24["img_bong"], "the young woman sighs softly and sneezes, the ducklings tilt their heads and the hedgehog twitches its nose with concern", CLARA, "I'm under the weather, my little friends.", "Các bạn nhỏ ơi, mình thấy trong người không khoẻ."),
    C("T", "F", "a crowd of ducklings and hedgehogs pushing an enormous copper soup pot, bigger than all of them, through the round cottage door while the young woman watches from bed", "the ducklings and hedgehogs heave the giant steaming pot into the room, soup sloshing, the young woman sits up with astonished eyes, joyful orchestral bustle"),
    C("P", "T", "the young woman laughing in bed while the ducklings and hedgehog sleep around her in tiny blankets with pink noses, the little grey rain cloud resting inside the empty copper pot", "a tiny duckling sneezes, the young woman laughs softly and tucks the little animals in", CLARA, "Oh no. Now we're all under the weather!", "Ôi không, giờ cả nhà mình đều mệt rồi!"),
]
