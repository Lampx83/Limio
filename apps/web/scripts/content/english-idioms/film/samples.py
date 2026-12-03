"""Dàn nhân vật cố định và kịch bản phim mẫu cho khoá English Idioms (bản mẫu chờ duyệt, 03/12/2026).

Mỗi thành ngữ: `social` = cảnh cho bản mạng xã hội, `lesson` = các tình huống cho bản trong giáo trình. Quay dọc 9:16, một người nói mỗi cảnh.
Quy tắc đề (rút từ khoá HSK): khung ngang ngực, không nhắc bàn tay, không xin chữ.
"""
CAST = {
    "linh": ("a 20-year-old Vietnamese woman with a short black bob haircut, round cheeks and a bright mustard-yellow knit sweater",
             "a young woman with a clear lively voice, speaking English"),
    "tom": ("a 22-year-old American man with curly ginger hair, round tortoiseshell glasses and a forest-green hoodie",
            "a young man with an expressive American voice"),
    "minh": ("a 21-year-old Vietnamese man with neat black hair swept to one side and a blue denim jacket over a white T-shirt",
             "a young man with a relaxed playful voice, speaking English"),
    "davis": ("a 42-year-old Black British woman with short natural curly hair, small gold earrings and a coral-red blazer",
              "a woman with a calm warm British voice"),
    "mochi": ("a chubby orange tabby cat with a white chest and big amber eyes", ""),
}

STYLE = ("Photorealistic live-action sitcom still, bright warm daylight, vivid colours, everything in sharp focus from front to back, "
         "natural skin texture, vertical medium close-up framed from the chest up.")


def S(sid, who, frame, action, en="", vi="", sec=5):
    return {"id": sid, "who": who, "frame": frame, "action": action, "en": en, "vi": vi, "sec": sec}


IDIOMS = {
    "under-the-weather": {
        "idiom": "under the weather", "mean": "hơi ốm, trong người không khoẻ", "mean_en": "feeling a little sick",
        "form": "be / feel + (a bit) under the weather", "register": "Thân mật, dùng được cả khi xin phép nghỉ",
        "variants": ["I'm a bit under the weather.", "She's feeling under the weather today.", "I've been under the weather since Monday."],
        "yourturn": ("Sorry, I can't come. I'm feeling a bit under the weather.", "Xin lỗi, mình không đến được. Mình hơi mệt trong người."),
        "hook": "MƯA CHỈ RƠI TRÚNG MỘT NGƯỜI?!",
        "question": "Lần gần nhất bạn “under the weather” là khi nào?\nTrả lời bằng MỘT câu tiếng Anh dưới bình luận 👇",
        "social": ["A1", "A2", "A3", "A4", "A5"],
        "lesson": [("Tình huống 1 · Với bạn bè", ["A1", "A2", "A3", "A4"], "Bạn bè hỏi thăm: nói giảm, nhẹ nhàng rằng mình hơi ốm."),
                   ("Tình huống 2 · Xin phép thầy cô", ["B1", "B2"], "Dùng thì hiện tại hoàn thành tiếp diễn + since: ốm từ hôm nào đến giờ."),
                   ("Tình huống 3 · Dùng sai!", ["C1", "C2"], "Không liên quan đến thời tiết: trời mưa không làm bạn “under the weather”.")],
        "shots": [
            S("A1", ["tom"], "{tom} sits at a small cafe table indoors, a small dark grey rain cloud floats just above the head and rain pours only on this person, wet curls, miserable face",
              "rain keeps falling from the little cloud only on the man, he looks up at it, sighs and asks sadly", "Why is it only raining on me?", "Sao mưa chỉ rơi trúng mỗi mình tôi?"),
            S("A2", ["linh"], "{linh} sits at a cafe table indoors, leaning forward with a puzzled worried face",
              "she tilts her head, looks concerned and asks", "Tom, are you okay? You look terrible!", "Tom, cậu ổn không? Trông thảm quá!"),
            S("A3", ["tom"], "{tom} sits at a cafe table indoors, pale face, red nose, a small dark grey rain cloud above the head with light rain",
              "he sniffs, answers weakly and then sneezes loudly", "I'm a bit under the weather.", "Mình hơi mệt trong người."),
            S("A4", ["linh"], "{linh} sits at a cafe table indoors, eyes wide with sudden understanding",
              "her face lights up, she points her chin forward and says firmly", "Oh! You're sick! Go home and rest.", "À! Cậu ốm rồi! Về nghỉ đi.", 5),
            S("A5", ["mochi"], "{mochi} sits on a cafe table with a tiny grey rain cloud just above its head, wet fur, grumpy face",
              "tiny rain falls on the cat, the cat blinks and gives a loud funny sneeze, cafe ambience", sec=4),
            S("B1", ["minh"], "{minh} sits on a bed wrapped in a thick checked blanket, red nose, facing the camera as in a video call",
              "he speaks to the camera in a weak polite voice", "Ms. Davis, I've been under the weather since Monday.", "Thưa cô Davis, em bị mệt từ hôm thứ Hai.", 6),
            S("B2", ["davis"], "{davis} sits at a desk in a bright school office, kind attentive face, facing the camera",
              "she nods kindly and replies", "I'm sorry to hear that. Get some rest.", "Cô rất tiếc. Em nghỉ ngơi đi."),
            S("C1", ["tom"], "{tom} stands by a large window with heavy rain outside, grinning proudly",
              "he glances at the rain and announces cheerfully to the camera", "Look at that rain! I'm so under the weather!", "Mưa kìa! Mình đang ở dưới trời mưa đây!", 5),
            S("C2", ["linh"], "{linh} stands in a bright living room, trying not to laugh",
              "she laughs, shakes her head and corrects him", "No, Tom! It means you feel sick, not wet.", "Không, Tom! Nghĩa là thấy ốm, không phải bị ướt.", 5),
        ],
    },
    "spill-the-beans": {
        "idiom": "spill the beans", "mean": "lỡ lời tiết lộ bí mật, nói toạc ra", "mean_en": "reveal a secret",
        "form": "spill the beans (about + điều bí mật) · quá khứ: spilled / spilt", "register": "Thân mật, vui; không dùng trong văn bản trang trọng",
        "variants": ["Come on, spill the beans!", "Who spilled the beans about the party?", "Please don't spill the beans."],
        "yourturn": ("Okay, I'll tell you, but don't spill the beans!", "Được rồi mình kể, nhưng đừng tiết lộ nhé!"),
        "hook": "ĐỔ ĐẬU RỒI… VÀ LỘ LUÔN BÍ MẬT",
        "question": "Bạn từng lỡ miệng lộ bí mật nào chưa?\nKể bằng tiếng Anh, nhớ dùng “spill the beans” 👇",
        "social": ["D1", "D2", "D3", "D4", "D5"],
        "lesson": [("Tình huống 1 · Lộ bí mật", ["D1", "D2", "D3", "D4"], "Quá khứ / câu hỏi: ai đó đã làm lộ chuyện chưa? spill the beans about …"),
                   ("Tình huống 2 · Giục người khác kể", ["E1", "E2"], "“Come on, spill the beans!” = Kể đi nào! Thân mật, tò mò."),
                   ("Tình huống 3 · Dặn giữ bí mật", ["F1", "F2"], "Dạng phủ định: don't spill the beans. Đáp lại: My lips are sealed.")],
        "shots": [
            S("D1", ["minh"], "{minh} stands behind a kitchen counter where a huge glass jar has tipped over and thousands of brown dry beans cover the counter, frozen wide-eyed guilty face",
              "beans keep pouring and rolling across the counter, the man freezes, stares at the camera and says quietly", "Uh-oh.", "Thôi chết.", 4),
            S("D2", ["linh"], "{linh} stands in a kitchen, narrowed suspicious eyes, brown beans scattered on the counter in front",
              "she leans in toward the camera and asks sharply", "Minh! Did you spill the beans about the party?", "Minh! Cậu làm lộ chuyện bữa tiệc rồi à?", 5),
            S("D3", ["minh"], "{minh} stands in a kitchen with a sheepish forced smile",
              "he shrugs his shoulders, smiles awkwardly and says", "I only told one person!", "Mình chỉ kể cho đúng một người!", 4),
            S("D4", ["tom"], "{tom} wears a shiny cone party hat and stands in a kitchen doorway beaming with joy",
              "he bounces happily and shouts with delight", "I love surprise parties!", "Mình mê tiệc bất ngờ lắm!", 4),
            S("D5", ["mochi"], "{mochi} sits in the middle of a big pile of brown dry beans on a kitchen counter, looking straight at the camera",
              "the cat slowly looks left, then right, then stares into the camera and meows once, beans roll off the counter", sec=4),
            S("E1", ["davis"], "{davis} sits at a desk in a bright classroom, curious playful smile",
              "she leans forward, raises her eyebrows and says teasingly", "Come on, spill the beans. Who helped you study?", "Nào, kể đi. Ai giúp em học bài?", 5),
            S("E2", ["linh"], "{linh} sits at a student desk in a bright classroom, shy embarrassed smile",
              "she looks down, then up and confesses", "Okay, okay. It was my cat.", "Dạ, dạ. Là con mèo của em ạ.", 4),
            S("F1", ["linh"], "{linh} stands close to the camera in a school corridor, serious secretive face",
              "she glances sideways and whispers to the camera", "Please don't spill the beans. It's a secret.", "Đừng tiết lộ nhé. Bí mật đấy.", 5),
            S("F2", ["minh"], "{minh} stands in a school corridor, solemn face with a hint of a grin",
              "he nods solemnly and says in a low voice", "Don't worry. My lips are sealed.", "Yên tâm. Mình kín miệng lắm.", 4),
        ],
    },
}
