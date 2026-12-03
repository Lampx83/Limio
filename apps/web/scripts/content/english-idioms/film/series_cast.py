"""Dàn nhân vật cố định của bộ phim minh hoạ English Idioms (10 người, 1 chú chó, 1 cô mèo), một phong cách xuyên suốt là phương án 21
(3D điện ảnh gia đình). Người Anh, không nhân vật châu Á; tự thiết kế, tránh giống nhân vật của hãng phim.
Vai ngoài dàn (bác sĩ, cảnh sát, thẩm phán, phóng viên, huấn luyện viên, đám đông…) là khách mời, sinh riêng cho từng tập.

`ref` = khung đã có để giữ đúng mặt (ông và Rosie lấy từ phim 21). `look` dùng cho đề vẽ, `voice` dùng cho đề clip.
"""
SERIES = [
    dict(id="arthur", name="Grandpa Arthur", age="72", role="Ông ngoại, hay kể chuyện xưa", ref="opt21-den",
         look="the tall bearded grandfather in his flat tweed cap and green knitted jumper", voice="a warm elderly British man, gentle gravelly voice"),
    dict(id="rosie", name="Rosie", age="7", role="Cháu gái, hiểu mọi thứ theo nghĩa đen", ref="opt21-den",
         look="the little curly-haired girl with a green headband, red striped top and brown corduroy dungarees", voice="a cheerful little British girl, bright clear voice"),
    dict(id="claire", name="Claire", age="38", role="Mẹ Rosie, trưởng nhóm ở công ty", ref=None,
         look="a British woman in her late thirties with a straight chestnut ponytail and side fringe, hazel eyes, a few freckles, a mustard-yellow blazer over a navy top",
         voice="a brisk friendly British woman in her thirties"),
    dict(id="ben", name="Ben", age="40", role="Bố Rosie, chủ tiệm bánh và cà phê", ref=None,
         look="a broad round-faced British man of about forty with short ginger hair and a short ginger beard, a teal checked shirt with rolled sleeves and a plain cream baker's apron",
         voice="a hearty good-natured British man around forty"),
    dict(id="leo", name="Leo", age="23", role="Cậu của Rosie, nhân viên mới", ref=None,
         look="a tall lanky young British man of twenty-three with messy dark-blond hair, a long nose and slightly big ears, a pale blue shirt with a loosened coral tie",
         voice="an eager young British man, quick slightly nervous voice"),
    dict(id="maya", name="Maya", age="22", role="Sinh viên, bạn thân của Leo", ref=None,
         look="a young Black British woman of twenty-two with long braids tied in a high bun, silver hoop earrings, a purple knitted cardigan over a white T-shirt, headphones around her neck",
         voice="a confident young British woman, lively voice"),
    dict(id="harper", name="Ms. Harper", age="56", role="Giám đốc công ty, nghiêm mà công bằng", ref=None,
         look="a tall upright British woman in her late fifties with silver hair in a smooth low bun, strong cheekbones, a deep burgundy trouser suit with a small pearl brooch, calm commanding gaze",
         voice="a calm authoritative older British woman"),
    dict(id="pike", name="Mr. Pike", age="52", role="Hàng xóm khoe mẽ, láu cá, gây chuyện", ref=None,
         look="a thin British man in his fifties with slicked-back salt-and-pepper hair, a thin pencil moustache, one raised eyebrow, a loud mustard-and-green checked waistcoat and a bow tie, smug grin",
         voice="a smooth boastful British man in his fifties"),
    dict(id="biscuit", name="Biscuit", age="", role="Chó của ông, cho các câu về loài vật", ref=None,
         look="a small scruffy wire-haired mongrel dog with sandy beige fur, one dark brown floppy ear and one upright ear, a plain red collar, sitting on four legs, tongue out", voice=""),
    # thêm 03/12/2026: thầy thấy dàn nhiều người lớn quá, cần thêm 2 trẻ em và 1 con vật
    dict(id="oscar", name="Oscar", age="9", role="Bạn hàng xóm của Rosie, tò mò, hay bày trò", ref=None,
         look="a short sturdy nine-year-old British boy with warm brown skin, short tight black curls, round tortoiseshell glasses, a wide gap-toothed grin, a sky-blue hooded sweatshirt, olive shorts and orange sneakers",
         voice="a lively nine-year-old British boy, quick excited voice"),
    dict(id="ivy", name="Ivy", age="11", role="Chị họ của Rosie, mọt sách, thích giải thích", ref=None,
         look="a slim eleven-year-old British girl with straight auburn-red hair in two short braids, freckles across her nose, a navy cardigan with yellow buttons over a white collared shirt and a green plaid skirt, hugging a thick book",
         voice="a clever eleven-year-old British girl, precise confident voice"),
    dict(id="marmalade", name="Marmalade", age="", role="Cô mèo của Claire, kiêu kỳ, cho các câu về mèo", ref=None,
         look="a plump fluffy ginger tabby cat with a white chest and white paws, half-closed green eyes with a proud lazy expression, a dark teal collar with a tiny brass bell, sitting upright with its tail curled round its paws", voice=""),
]
BY_KEY = {"nv_" + c["id"]: c for c in SERIES}
# Đề cho chân dung lấy từ khung phim: sửa ảnh (giữ nguyên mặt, dáng) thay vì dựng theo ảnh mẫu (bản đầu của ông ra dáng búp bê, lệch với phim).
KEEP_ONLY = {"arthur": "Remove the little girl, the rain cloud, the rain and the garden. Keep only the grandfather, exactly the same face, beard, flat cap, green jumper and body proportions, dry, standing relaxed and smiling, on a plain soft warm beige studio backdrop.",
             "rosie": "Remove the grandfather, the rain cloud, the rain and the garden. Keep only the little girl, exactly the same face, curly hair, green headband, striped top, dungarees and body proportions, centred, smiling, on a plain soft warm beige studio backdrop."}
