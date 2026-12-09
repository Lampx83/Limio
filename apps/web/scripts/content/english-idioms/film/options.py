"""10 phương án phim cho thầy chọn, cùng thành ngữ «under the weather»: mỗi phương án một cảnh NGHĨA ĐEN, một cảnh NGHĨA BÓNG và cú lật."""
REAL = ("Cinematic live-action film still, widescreen, shot on a 35mm camera in available light, deep focus with a sharp background, "
        "real ordinary people with visible skin pores, small blemishes, stray hairs, slightly asymmetric faces and creased everyday clothes, "
        "lived-in cluttered locations, fine film grain. Every person is a Westerner from Britain or the United States, white or Black, "
        "and every location is in an English-speaking Western country.")
NEG = "asian people, text, letters, writing, signage, shop signs, posters with writing, watermark, airbrushed, plastic smooth skin, beauty filter, studio portrait, perfect symmetry, fashion model, 3d render, illustration, anime, bokeh, blur, glow, " \
      "extra arms, extra hands, extra fingers, extra limbs, deformed hands, fused fingers, duplicated body parts"


def O(n, name, kind, style, cast, den, bong, lat, why, img_den, img_bong):
    return dict(n=n, name=name, kind=kind, style=style, cast=cast, den=den, bong=bong, lat=lat, why=why, img_den=img_den, img_bong=img_bong)


OPTIONS = [
    O(1, "Cuộc gọi xin nghỉ", "real", "Hài tình huống, kiểu phim ngắn đời thường", "Sinh viên Ben và cô giáo Davis (người Anh)",
      "Giữa sân trường nắng chang chang, một đám mây giông chỉ trút mưa lên đầu Ben.",
      "Ben trùm chăn, mũi đỏ, gọi video xin nghỉ: “I'm a bit under the weather.”",
      "Chăn tuột xuống: sau lưng là bãi biển. Cô Davis: “Lovely weather you're under.”",
      "Bị bắt quả tang là cảnh khó quên; người xem tranh luận cô sẽ xử Ben thế nào.",
      "a young British man with messy brown hair and freckles in a creased denim jacket standing on a sunny red-brick British university courtyard, drenched, a single small dark storm cloud pouring rain only on him, his white and Black British classmates stand several steps away completely dry in bright sunshine and stare",
      "a young British man with messy brown hair and freckles wrapped to the chin in a worn checked blanket, red nose, sitting close to a laptop camera"),
    O(2, "Hẹn hò ngày mưa", "real", "Phim tình cảm, phố cổ nước Anh", "Cô gái Emma và chàng trai Tom",
      "Emma đi giữa phố khô ráo, riêng chỗ cô đứng mưa như trút.",
      "Emma gọi huỷ hẹn: “Sorry, I'm under the weather.” Tom đội mưa mang cháo tới.",
      "Cửa mở: trong nhà đang chuẩn bị tiệc sinh nhật bất ngờ cho chính Tom.",
      "Có hồi hộp, hiểu lầm rồi vỡ oà; dễ thành series dài tập.",
      "a young British woman with auburn shoulder-length hair walking in a narrow old English town cobblestone street on a bright afternoon, a column of heavy rain falling only on her, plain stone houses with shutters, everything else dry",
      "a young foreign man with curly ginger hair and round glasses, rain-soaked, standing at an apartment door at night holding nothing, looking worried, a young auburn-haired woman in a faded sweater peeking out with a pale face"),
    O(3, "Thám tử văn phòng", "real", "Trinh thám hài, ánh sáng tương phản kiểu phim đen", "Nữ thám tử, trưởng phòng và năm nhân viên",
      "Thám tử soi đèn vào một nhân viên đang ướt sũng dưới đám mây giữa phòng.",
      "Đúng ngày nộp việc, cả phòng lần lượt gọi “I'm under the weather.”",
      "Manh mối là cát trên giày. Thủ phạm đầu têu: chính trưởng phòng.",
      "Người xem đoán thủ phạm, bình luận nhiều.",
      "a dim detective-style office with window blind shadows, a middle-aged American woman in a wrinkled trench coat shining a desk lamp at a drenched balding white British office worker with a small rain cloud above his head",
      "an open-plan office with many empty chairs, a tired middle-aged woman detective examining sand grains on a leather shoe on a desk, late afternoon light"),
    O(4, "Phim tài liệu giả ở công ty", "real", "Nhân vật nói thẳng với ống kính, hài tỉnh bơ", "Một nhóm đồng nghiệp",
      "Tuyết rơi thật, chỉ ở đúng bàn làm việc của Tom; không ai thèm nhìn.",
      "Phỏng vấn riêng: “I'm just a bit under the weather.” Phía sau đồng nghiệp bịt mũi lùi xa.",
      "Cảnh cuối: cả văn phòng trùm chăn, chỉ còn Tom khoẻ re.",
      "Giống quay thật nhất, khó nhận ra là AI nhất.",
      "a man with curly ginger hair and glasses working calmly at an ordinary office desk while snow falls only on his desk, coworkers behind ignoring it, handheld documentary framing",
      "a man with curly ginger hair and glasses, red nose, talking to the camera in an office interview corner, behind him two coworkers covering their faces with scarves and leaning away"),
    O(5, "Con gái hiểu nghĩa đen", "real", "Hài gia đình, ấm áp", "Ông bố và con gái nhỏ",
      "Cô bé tưởng tượng bố đứng co ro giữa cơn bão.",
      "Bố nằm sofa: “Daddy's under the weather.” Con gái vội trùm áo mưa cho bố.",
      "Sáng sau con gái cũng nói “I'm under the weather” để khỏi đi học.",
      "Trẻ con hiểu nghĩa đen rất tự nhiên, phụ huynh dễ chia sẻ.",
      "a tired American father in a grey t-shirt huddled alone in a dramatic storm in front of a wooden suburban house, rain and wind",
      "a six-year-old girl with curly blonde hair earnestly pulling a bright yellow raincoat hood over her sick father who lies on a living room sofa indoors, toys on the floor"),
    O(6, "Sinh tồn trong ký túc", "real", "Nhại phim bom tấn: cảm cúm mà như sống còn", "Tom và Marcus",
      "Tom gào thét giữa bão tuyết trên đỉnh núi, nhạc hùng tráng.",
      "Cắt về ký túc xá: Tom sổ mũi, thều thào: “Tell my mom… I'm under the weather.”",
      "Marcus tỉnh bơ: “It's a cold. Drink water.”",
      "Tương phản cực mạnh, cắt một nhát là nhớ.",
      "an exhausted ginger-haired man with frosted eyebrows shouting in a violent blizzard on a rocky mountain ridge, epic wide shot",
      "a ginger-haired man lying dramatically in a messy student dorm bed with a red nose and a thermometer on the pillow, a calm young Black American man with short twists eating instant noodles beside him, bored"),
    O(7, "Mèo Mochi giả ốm", "toon", "Hoạt hình 3D kiểu phim chiếu rạp", "Mèo cam Mochi và cô chủ",
      "Mochi ướt nhẹp dưới đám mây cau có bay theo.",
      "Mochi nằm ổ rên: “I'm under the weather.” Cô chủ cưng nựng, cho ăn pate.",
      "Nghe hai chữ “bác sĩ”, Mochi bật dậy nhảy múa.",
      "Mèo dễ nhận diện, trẻ em và người lớn đều mê.",
      "a chubby orange tabby cat with a white chest and huge amber eyes sitting soaked and grumpy under a small angry-looking storm cloud in a sunny garden",
      "a chubby orange tabby cat with a white chest lying dramatically in a cushion basket with a thermometer beside it, a young blonde American woman kneeling and offering a bowl of food"),
    O(8, "Bạn Mây", "toon", "Hoạt hình 2D nét đậm, màu phẳng, có linh vật", "Cậu bé và đám mây Nimbo",
      "Đám mây Nimbo ngồi hẳn lên đầu cậu bé và tè mưa.",
      "Cậu bé sốt nằm giường: “I'm under the weather.” Nimbo lúng túng làm y tá.",
      "Nimbo hắt hơi ra cầu vồng: giờ nó mới “under the weather”.",
      "Linh vật Nimbo làm được logo kênh và đồ lưu niệm.",
      "a boy with a spiky orange hair tuft and a red scarf, a round blue-grey cloud mascot with big eyes sitting on his head raining",
      "a boy with a spiky orange hair tuft lying in bed with a red nose, a round blue-grey cloud mascot with big eyes wearing a tiny nurse cap hovering beside him"),
    O(9, "Làng đất nặn", "toon", "Hoạt hình đất nặn thủ công", "Hai bạn chim cánh cụt",
      "Cánh cụt đứng dưới trận tuyết chỉ rơi một mình nó.",
      "Nó quấn khăn, mũi đỏ: “I'm a bit under the weather.”",
      "Bạn nó mang kem đá tới “chữa bệnh”.",
      "Trông thủ công, ấm, không sợ cảm giác giả.",
      "a claymation penguin with a yellow beak standing in a tiny clay village, a single cotton cloud snowing only on it, visible fingerprints in the clay",
      "a claymation penguin with a red nose wrapped in a knitted orange scarf in a tiny clay bed, a second clay penguin offering an ice cream cone"),
    O(10, "Capybara công sở", "toon", "Hoạt hình 3D con vật nhân hoá, hài trầm", "Capybara nhân viên và sếp cò",
      "Capybara ngồi bất động dưới sấm chớp, mặt không đổi sắc.",
      "Gọi điện từ bồn nước nóng: “Boss, I'm under the weather.”",
      "Sếp cò im lặng rồi… trèo vào bồn cùng.",
      "Đang là hình ảnh được giới trẻ thích, dễ thành meme.",
      "an expressionless capybara in a small necktie sitting calmly at a tiny desk under a dramatic thundercloud with lightning",
      "an expressionless capybara with a folded towel on its head soaking in a steaming outdoor hot spring next to an old-fashioned phone, a tall stern white stork in a suit collar watching"),
]

STYLE_EN = {7: "stylised 3d animation with soft fur", 8: "bold thick-outline 2d cartoon with flat bright colours", 9: "handmade stop-motion clay animation", 10: "stylised 3d animation of anthropomorphic animals"}
for _o in OPTIONS:
    _o["style_en"] = STYLE_EN.get(_o["n"], "")

# 11–20: thêm phương án hoạt hình, tham khảo cách làm của phim học tiếng (VOA «English in a Minute», Muzzy, nhân vật linh vật kiểu Duolingo, PBS «Say What?!»);
# nhân vật đều tự tạo, không dùng nhân vật có bản quyền.
_MORE = [
    (11, "Một phút, một thành ngữ", "Hoạt hình phẳng hiện đại, tiết tấu nhanh dưới 60 giây (kiểu English in a Minute)", "Ông Walter ria mép khổng lồ",
     "Ông đứng giữa phố nắng, bị một đám mây riêng dội ướt cả bộ ria.", "Ở nhà, ria rũ xuống, ông nói: “I'm under the weather.”", "Bộ ria hắt hơi và tự đòi đi nghỉ.",
     "Ngắn gọn, một nhân vật một đặc điểm, xem một lần nhớ.", "flat modern 2d editorial animation with bold shapes and a limited warm palette",
     "a tall thin man with a gigantic curly brown moustache standing on a sunny city street, drenched by one small private rain cloud above him",
     "the same tall thin man with a gigantic drooping brown moustache sitting in an armchair with a red nose and a blanket"),
    (12, "Phiêu lưu xứ Thành Ngữ", "Hoạt hình sách tranh phiêu lưu, một quái vật lông xù hiểu mọi thứ theo nghĩa đen (cảm hứng Muzzy)", "Quái vật cam Bumble và cô bé Lucy",
     "Bumble nghe “under the weather” liền chui xuống dưới một đám mây to.", "Lucy sốt nằm giường: “I'm under the weather.”", "Bumble đẩy cả đám mây ra ngoài cửa sổ để cứu bạn.",
     "Có tuyến truyện dài hơi: mỗi tập quái vật hiểu nhầm một câu.", "storybook adventure 2d animation with soft painted textures",
     "a squat pear shaped shaggy mustard orange creature with one tuft of purple hair, a big round blue nose and long floppy ears, crouching directly under a big grumpy storm cloud in a green meadow, a small red-haired girl in a yellow dress watching",
     "the same small red-haired girl lying in bed with a red nose, the same squat shaggy mustard orange creature with a purple tuft and long floppy ears peeking worriedly through the bedroom window"),
    (13, "Nhà Cáo", "Hoạt hình mầm non nét tròn, màu sáng, gia đình thú", "Cáo bố, cáo mẹ và cáo con",
     "Cả nhà đi dã ngoại, mưa chỉ rơi lên cáo bố.", "Cáo bố nằm ghế: “Daddy Fox is under the weather.”", "Cáo con che ô cho bố ngay trong phòng khách.",
     "Dễ cho trẻ nhỏ, câu chữ đơn giản.", "very simple rounded preschool 2d animation with flat pastel colours and thick soft outlines",
     "a family of three very round cream and cinnamon cartoon foxes with tiny short legs having a picnic on a sunny hill, the plump father fox wearing round spectacles and a thick navy blue fisherman sweater, rain from a tiny cloud falling only on him",
     "the same plump father fox in his round spectacles and navy blue fisherman sweater lying on a round yellow sofa with a red nose and a thermometer, the little fox child beside him"),
    (14, "Ếch Pip và Nhím Dot", "Hai linh vật vector cá tính, hài đối đáp (cảm hứng linh vật ứng dụng học tiếng)", "Ếch xanh lắm lời và nhím tím tỉnh bơ",
     "Ếch Pip cố trốn một đám mây đuổi theo khắp nơi.", "Pip gọi cho Dot: “I'm under the weather.”", "Dot đưa Pip… một cái xô để hứng mưa.",
     "Hai tính cách đối nghịch, dễ thành meme và nhãn dán.", "bold vector mascot animation with huge expressive eyes and flat saturated colours",
     "a talkative bright green cartoon frog running across a sunny playground chased by a small dark rain cloud",
     "the same bright green cartoon frog wrapped in a pink blanket with a red nose talking on a banana-shaped phone, a calm purple hedgehog with half-closed eyes in the corner"),
    (15, "Phim câm 1930", "Hoạt hình đen trắng kiểu phim cổ, chân tay mềm dẻo, hài hình thể", "Chàng mũ quả dưa Ollie",
     "Ollie nhảy múa tránh cơn mưa đuổi theo đúng nhịp.", "Ollie nằm co, thốt lên: “I'm under the weather.”", "Đám mây mang súp đến xin lỗi.",
     "Phong cách lạ, nổi bật giữa dòng video.", "1930s black and white rubber hose cartoon with film grain and bouncy shapes",
     "a lanky cartoon young man with a long pointed human nose, freckles, a tall crooked top hat, a long striped scarf and checked trousers dancing on an old city street under a single smiling rain cloud",
     "the same lanky cartoon young man with a long pointed nose and a striped scarf lying in an iron bed with an ice pack on his head and a sad face, his tall crooked top hat on the bedpost"),
    (16, "Siêu anh hùng cảm cúm", "Truyện tranh Mỹ chuyển động, chấm tram, góc máy kịch tính", "Siêu anh hùng Captain Brave",
     "Anh đứng hiên ngang giữa tâm bão như trận chiến cuối.", "Về nhà, vẫn mặc đồ anh hùng, anh rên: “I'm under the weather.”", "Kẻ thù gọi tới, anh xin nghỉ ốm; kẻ thù cũng đang ốm.",
     "Đối lập anh hùng và sổ mũi, hợp người lớn trẻ.", "dynamic american comic book animation with halftone dots and dramatic angles",
     "a short chubby middle aged superhero with a bald head, a bushy ginger moustache, round aviator goggles, a mustard yellow and dark green padded suit with a completely plain front and a long orange scarf flying behind him, standing heroically in the middle of a violent thunderstorm on a skyscraper roof",
     "the same short chubby bald superhero with a ginger moustache and goggles in his mustard yellow and dark green suit slumped on a couch with a red nose, a blanket and used tissues around"),
    (17, "Xưởng rối nỉ", "Rối nỉ nhiều màu, kiểu chương trình thiếu nhi", "Rối len Gus và rối tím Mabel",
     "Gus đứng dưới đám mây bông đang phun nước.", "Gus hắt hơi: “I'm under the weather.”", "Mabel vắt khô Gus rồi phơi lên dây.",
     "Chất liệu thật, ấm, ít cảm giác máy móc.", "hand knitted wool puppet theatre with visible stitches and wooden button eyes, real miniature set",
     "a hand knitted teal wool puppet with two flat wooden button eyes, a stitched yarn mouth, a patchwork flat cap and a long striped scarf standing in a miniature garden set under a cotton cloud sprinkling water on it",
     "the same teal knitted wool puppet with wooden button eyes and a patchwork cap with a red felt nose tucked into a tiny puppet bed, a small purple knitted sock puppet with button eyes leaning over"),
    (18, "Sách giấy cắt dán", "Hoạt hình giấy cắt nhiều lớp như sách mở ra", "Cô bé giấy June",
     "June đi dưới đám mây giấy đang rắc giọt giấy xanh lên riêng cô.", "June cuộn trong chăn giấy: “I'm under the weather.”", "Cô cắt đám mây ra làm gối.",
     "Đẹp, nhẹ nhàng, dễ làm thành sách tranh kèm theo.", "layered paper cut-out collage animation with soft shadows",
     "a little paper cut-out girl with two brown paper braids walking on a paper hill while a paper cloud drops blue paper raindrops only on her",
     "the same paper cut-out girl wrapped in a patterned paper blanket with a red paper nose by a paper window"),
    (19, "Thị trấn đồ chơi gỗ", "Hoạt hình đồ chơi gỗ, góc nhìn mô hình thu nhỏ", "Bác thợ bánh bằng gỗ Hugo",
     "Mưa chỉ rơi trên đầu bác thợ bánh giữa chợ nắng.", "Tiệm đóng cửa, bác nằm: “I'm under the weather.”", "Cả thị trấn mang bánh tới, đám mây xếp hàng ăn ké.",
     "Khác lạ, mỗi cư dân là một nhân vật cho tập sau.", "stop-motion wooden toy town with painted wooden figures and tilt-free sharp miniature detail",
     "a painted wooden toy baker figure with a tall white hat standing in a sunny toy market square while rain from a wooden cloud falls only on him",
     "the same painted wooden toy baker figure lying in a tiny wooden bed with a red painted nose inside a toy bakery"),
    (20, "Nét vẽ nguệch ngoạc", "Hoạt hình nét bút phác tối giản trên nền giấy, một màu nhấn", "Cậu người que Max",
     "Đám mây nguệch ngoạc đuổi theo Max khắp trang giấy.", "Max nằm bẹp: “I'm under the weather.”", "Max lấy tẩy xoá luôn đám mây.",
     "Rẻ và nhanh nhất khi làm cả nghìn thành ngữ, ít lỗi hình.", "minimal sketchy doodle animation with black ink lines on off-white paper and one yellow accent colour",
     "a simple doodle boy with a big round head and a single tuft of hair running from a scribbled rain cloud on a plain paper background",
     "the same simple doodle boy lying flat on a doodle bed with a red nose and a droopy face"),
]
for n, name, style, cast, den_, bong, lat, why, style_en, img_den, img_bong in _MORE:
    o = O(n, name, "toon", style, cast, den_, bong, lat, why, img_den, img_bong); o["style_en"] = style_en
    OPTIONS.append(o)

# Mỗi phương án là một PHONG CÁCH / KIỂU LÀM VIDEO khác nhau (cùng thành ngữ «under the weather»).
# Sáu phương án người thật cần kiểu hình riêng, nếu không nhìn giống nhau.
_LOOKS = {
    1: ("Phim hài tình huống truyền hình, sáng và rõ", "Bright clean television sitcom look, even lighting, eye-level static camera, saturated natural colours."),
    2: ("Phim điện ảnh lãng mạn, nắng vàng", "Romantic film look, warm golden late afternoon light, soft amber colour grade, graceful wide composition."),
    3: ("Phim trinh thám đen trắng", "Black and white film noir look, hard side light, deep shadows, low camera angle, high contrast."),
    4: ("Phim tài liệu giả, máy cầm tay", "Handheld office documentary look, flat fluorescent light, slightly crooked framing, muted greyish colours."),
    5: ("Video gia đình tự quay", "Amateur family home video look from a handheld camcorder, warm indoor lamp light, low child-height camera, casual framing."),
    6: ("Phim sinh tồn ngoài thiên nhiên", "Wilderness survival documentary look, extreme wide angle action camera held very close to faces, cold greenish daylight."),
}
for _o in OPTIONS:
    if _o["n"] in _LOOKS:
        _o["style"], _o["look"] = _LOOKS[_o["n"]]

# 21–26: các kiểu hoạt hình điện ảnh quen thuộc (3D gia đình, vẽ tay cổ tích). Chỉ mượn kiểu hình:
# nhân vật tự tạo, đề không nêu tên hãng hay nhân vật có bản quyền.
# Tay chân thừa (thầy 07/12: «bị 4 tay rồi»): đề âm ảnh chỉ có tác dụng khi quality high/medium/max. Khung phim bài chạy «fast» (Qwen-Image-Edit-2511 + Lightning 4 bước,
# không bật LESSON_QUALITY=high) nên đề âm KHÔNG đi kèm khung phim bài; chặn tay thừa ở khung là nhờ soát (soat.extra_hands). Clip LTX cũng không.
LIMBS_NEG = "extra arms, extra hands, extra fingers, extra limbs, deformed hands, fused fingers, duplicated body parts"
NEG_TOON = "asian people, text, letters, writing, signage, shop signs, posters with writing, watermark, logo, photograph, flat vector art, blur, " + LIMBS_NEG
_F3D = "high-end 3d animated family feature film look, large expressive eyes, soft rounded shapes, richly textured materials, warm cinematic lighting"
_FILMIC = [
    (21, "Ông ngoại và đám mây", "3D điện ảnh gia đình, ấm áp và xúc động (kiểu Pixar)", "Ông Arthur và cháu gái Rosie",
     "Giữa khu vườn đầy nắng, một đám mây nhỏ chỉ mưa lên đầu ông Arthur.", "Ông ngồi ghế bành, mũi đỏ: “I'm under the weather.”", "Rosie dựng chiếc lều chăn quanh ông để làm trời nắng.",
     "Có tình cảm ông cháu, người lớn và trẻ em đều xem.", _F3D,
     "a tall lean old British grandfather with a short salt-and-pepper beard, a flat brown tweed cap, a long narrow face, a clean-shaven upper lip and a forest green fisherman jumper, standing in a sunny cottage garden, one tiny grey rain cloud hovering directly over the top of his cap and pouring a thick shower straight down onto his cap and shoulders, his jumper soaked and dripping, his little granddaughter with a curly dark blonde bob, a green headband, a red and white striped top and brown corduroy dungarees standing completely dry beside him in warm sunshine and looking up in surprise",
     "the same tall bearded grandfather in his flat tweed cap and green jumper sitting in a deep armchair with a faintly pink nose of normal size, tired watery eyes and a knitted blanket, the same little curly-haired granddaughter in striped top and corduroy dungarees bringing him a steaming mug"),
    (22, "Chiếc dù bị cảm", "3D đồ vật biết sống, kể bằng biểu cảm (kiểu phim ngắn Pixar)", "Chiếc dù cán đầu vịt Poppy",
     "Ngày nắng đẹp, đám mây chỉ đuổi theo chiếc dù cán đầu vịt.", "Dù nằm trên gối, hắt hơi: “I'm under the weather.”", "Chủ nhà phải che cho chiếc dù.",
     "Đồ vật làm nhân vật nên dùng được cho rất nhiều thành ngữ.", _F3D,
     "a small furled old green tartan umbrella with a living carved wooden duck head handle on top, the duck head with two expressive eyes and a yellow beak, waddling along a sunny village lane while a tiny dark cloud rains only on it",
     "the same old green tartan umbrella with the living carved wooden duck head handle lying on a soft white pillow in a cosy bedroom, a pink tip on its yellow beak and a tiny thermometer beside it"),
    (23, "Dưới đáy biển", "3D thế giới đại dương rực rỡ (kiểu phim biển Pixar)", "Bạch tuộc tím Otto và cá ngựa Sunny",
     "Giữa rạn san hô, một đám mây giông tí hon mưa… ngay dưới nước, đúng đầu Otto.", "Otto cuộn trong vỏ sò: “I'm under the weather.”", "Sunny hỏi: dưới biển lấy đâu ra thời tiết?",
     "Phi lý theo cách vui, màu sắc rất bắt mắt.", _F3D,
     "a round purple cartoon octopus with huge eyes in a colourful coral reef under the sea, a tiny dark storm cloud floating right above its head and dripping bubbles, a tiny orange spotted seahorse staring",
     "the same round purple octopus with a red nose curled up inside a big open seashell under a seaweed blanket, the same tiny orange spotted seahorse beside it"),
    (24, "Cô thợ bánh và đàn vịt con", "Hoạt hình vẽ tay cổ tích thời kinh điển, nền màu nước (kiểu Disney 2D)", "Cô thợ bánh Clara, đàn vịt con và nhím",
     "Clara hát giữa đồng hoa nắng, riêng cô bị một đám mây dội mưa.", "Clara nằm trong căn nhà gỗ: “I'm under the weather.”", "Đàn vịt con và nhím đẩy vào một nồi súp to hơn cả bọn.",
     "Dịu dàng, giàu nhạc, hợp làm bài hát ghi nhớ.", "classic hand-drawn fairy tale feature animation, clean flowing ink lines, soft cel shading, lush watercolour backgrounds",
     "a cheerful freckled young British baker woman with short curly ginger hair, a mustard blouse with rolled sleeves and a flour-dusted blue striped apron singing in a sunny flower meadow, one small cloud raining only on her, three fluffy ducklings and a hedgehog watching",
     "the same freckled baker woman with short curly ginger hair resting in a plain wooden bed in a storybook cottage with a pink nose, the same three ducklings and hedgehog gathered on the quilt"),
    (25, "Hiệp sĩ nhỏ và ốc sên", "3D cổ tích phiêu lưu nhạc kịch (kiểu Disney 3D)", "Hiệp sĩ Finn và ốc sên Gilbert",
     "Giữa đồng cỏ rực nắng, đám mây giông chỉ nhắm vào cậu hiệp sĩ nhí.", "Finn quấn chăn trong giáp: “I'm under the weather.”", "Rồng đến thách đấu, thấy vậy nấu cháo cho chàng.",
     "Hoành tráng, có phản diện đáng yêu cho tập sau.", "polished 3d animated fairy tale musical look, sweeping scenery, glossy hair, vivid jewel colours, large expressive eyes",
     "a little eight year old British boy knight with messy blond hair, freckles and a much too big silver armour standing in a wide sunny green meadow with a small round stone watchtower far in the distance, one small dark storm cloud hanging directly above his head and pouring heavy rain only on him, his hair and armour dripping wet, a large friendly snail with big eyes at his side staying dry in the sunshine",
     "the same little blond boy knight in armour wrapped in a purple blanket on a wooden bed in a small stone cottage with a pink nose, the same large friendly snail wearing a tiny nurse cap"),
    (26, "Robot sửa mây", "3D khoa học viễn tưởng dễ thương, ít thoại (kiểu Pixar)", "Robot nhỏ Tock và cô kỹ sư Maya",
     "Trên mái nhà đầy nắng, một đám mây chỉ trút mưa lên robot Tock.", "Tock nằm cắm sạc, đèn nhấp nháy: “I'm under the weather.”", "Maya sấy khô robot bằng máy sấy tóc.",
     "Gần với dân công nghệ, dễ thành linh vật kênh.", _F3D,
     "a small friendly boxy teal robot with two round glowing eyes standing on a sunny city rooftop, a tiny rain cloud pouring only on it, a young Black British woman engineer with curly hair and orange overalls watching",
     "the same small boxy teal robot lying on a workshop bench plugged into a charger with drooping dim eyes and a blanket, the same young engineer with curly hair beside it"),
]
for n, name, style, cast, den_, bong, lat, why, style_en, img_den, img_bong in _FILMIC:
    o = O(n, name, "toon", style, cast, den_, bong, lat, why, img_den, img_bong); o["style_en"] = style_en; o["quality"] = "high"
    OPTIONS.append(o)
