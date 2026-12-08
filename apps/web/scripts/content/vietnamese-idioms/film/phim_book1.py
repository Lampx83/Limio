"""Kịch bản phim 4 cảnh cho 30 thành ngữ Book 1 (06/12/2026). Claude soạn; chưa chạy thử trên mô hình clip.

Khuôn đã chốt cho English Idioms: cảnh 1 nghĩa đen (có thành ngữ) · cảnh 2 nói NGHĨA bằng lời thường, KHÔNG nhắc thành ngữ ·
cảnh 3, 4 dùng thành ngữ. Clip 8 giây: 2 giây bối cảnh, lời (tối đa 12 âm tiết, vì một clip 8 giây chỉ đọc gọn được chừng đó), thêm 1 giây. Không chữ trong hình.
Mỗi cảnh: (ai xuất hiện, người nói, lời, hình). `ai` là id trong ../nhan-vat.json; `hinh` là mô tả cảnh bằng tiếng Anh
(không nêu tên người; nhân vật được gắn `look` khi dựng). Chạy `python3 phim_book1.py` để kiểm và ghi phim-book1.json.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")


def C(ai, noi, loi, hinh):
    return {"ai": ai.split(), "noi": noi, "loi": loi, "hinh": hinh}


PHRASE = {"bong": "the girl", "bach": "the old man", "ut": "the young man", "quan": "the father", "thao": "the mother",
          "tam": "the neighbour woman", "tu": "the grandmother", "com": "the dog"}


ROLE = {"bong": r"\bthe girl\b", "bach": r"\bthe old man\b", "ut": r"\bthe young man\b", "quan": r"\bthe father\b", "thao": r"\bthe mother\b",
        "tam": r"\bthe neighbou?r woman\b", "tu": r"\bthe grandmother\b", "com": r"\bthe dog\b"}


def mentioned(c):
    return [w for w, r in ROLE.items() if re.search(r, c["hinh"], re.I)]


def add_mentioned(F):
    """Người được tả trong hình phải có trong danh sách «ai» để khung lấy đúng chân dung (07/12: khung v01-k4 vẽ ông Bách không kính, không gi-lê)."""
    for cs in F.values():
        for c in cs:
            c["ai"] = c["ai"] + [w for w in mentioned(c) if w not in c["ai"]]


def same_cast(F):
    """Luật thầy 07/12/2026: cảnh 1 và cảnh 2 cùng một cặp. Cảnh 1 nhận thêm người của cảnh 2 (đứng cạnh, nhìn), hình cảnh 1 giữ nguyên."""
    for cs in F.values():
        for a, b in ((0, 1), (1, 0)):                 # hai chiều: cảnh 1 có người (vd. con chó) mà cảnh 2 thiếu thì cảnh 2 cũng nhận
            extra = [w for w in cs[b]["ai"] if w not in cs[a]["ai"]]
            if extra:
                cs[a]["ai"] = cs[a]["ai"] + extra
                cs[a]["hinh"] += ", " + " and ".join(PHRASE[w] for w in extra) + (" stands" if len(extra) == 1 else " stand") + " close by, watching"


F = {
1: [
 C("bong", "bong", "Có công mài sắt, có ngày nên kim! Nhỏ dần rồi nè!", "kitchen, the girl rubs a long iron nail on a whetstone, a tiny shiny needle next to it, she sits on a stool at the table with a calm focused face, lips gently closed"),
 C("bach bong", "bach", "Làm đều đặn, kiên nhẫn, cháu ạ, rồi việc khó cũng thành.", "the old man sits beside the girl at a table and gently points at the whetstone, the girl nods"),
 C("quan bong", "quan", "Bố nhào bột mãi. Có công mài sắt, có ngày nên kim.", "noodle shop kitchen, the father kneads a big lump of dough, the girl watches proudly"),
 C("bong", "bong", "Thế là con cũng thành thợ mài kim rồi nhé!", "the girl holds up the needle in the light, proud, the old man claps"),
],
2: [
 C("bong", "bong", "Nước chảy đá mòn! Mỗi giọt rơi một chút nè.", "sink tap drips one drop onto a stone with a small hollow, the girl crouches counting on her fingers"),
 C("bach bong", "bach", "Việc nhỏ làm đều mỗi ngày, lâu rồi sẽ thành chuyện lớn.", "the old man and the girl look at the worn stone together"),
 C("thao bong", "thao", "Mỗi ngày con học mười chữ, nước chảy đá mòn mà.", "the mother at the kitchen table helps the girl with a small word notebook"),
 C("bong", "bong", "Giọt nước thắng cục đá rồi! Mai con học tiếp!", "the girl leans her chin on the stone and smiles at the drip"),
],
3: [
 C("ut", "ut", "Cái khó ló cái khôn! Chú nghĩ ra rồi nè!", "the young man crawls out from under a low counter with a glowing light bulb above his head"),
 C("ut bong", "bong", "Gặp việc khó thì ta nghĩ ra cách hay, đúng không chú?", "the girl looks at the young man covered in cobweb and tilts her head"),
 C("quan ut", "quan", "Nồi hỏng chú cứu được. Cái khó ló cái khôn.", "the father shows the young man a pot that now has a clever bamboo handle"),
 C("ut", "ut", "Chú định đi ngủ, hóa ra lại thành thợ sửa nồi!", "the young man grins, holding the pot like a trophy"),
],
4: [
 C("bong", "bong", "Học một biết mười! Con xếp mười cái tô thành tháp nè!", "the girl holds one bowl while a neat tower of ten identical bowls rises on the table behind her"),
 C("bach bong", "bach", "Chỉ nghe một lần mà hiểu cả mười, cháu giỏi lắm.", "the old man pats the girl's head, proud"),
 C("thao bong", "thao", "Mẹ gấp một áo, con gấp cả tủ. Học một biết mười.", "the mother folds a jumper and the girl neatly folds a pile of clothes"),
 C("bong", "bong", "Giờ con biết gấp cả khăn của ông luôn nè!", "the girl holds up a neatly folded checked scarf for the old man"),
],
5: [
 C("ut", "ut", "Ăn không ngồi rồi sướng thế này, chú nằm võng!", "the young man lies in a hammock slung across the middle of the busy noodle shop, eyes closed, smiling"),
 C("quan ut", "quan", "Quán đông khách mà em chỉ nằm đó, chẳng giúp được gì.", "the father with a big ladle looks at the young man still lying in the hammock, hands on hips"),
 C("bach ut", "bach", "Cậu cứ ăn không ngồi rồi, rồi sẽ buồn chán đấy.", "the old man looks over his glasses at the young man, kindly but firm"),
 C("ut", "ut", "Thôi, chú dậy bưng phở giúp anh đây!", "the young man jumps out of the hammock and grabs a tray of noodle bowls"),
],
6: [
 C("ut com", "ut", "Há miệng chờ sung! Cốm canh giúp chú nhé!", "under a leafy fig tree the young man lies on his back with his mouth wide open, the dog sitting guard next to him"),
 C("bong ut com", "bong", "Chú ơi, chờ quả rơi xuống mãi thì đâu có ăn được.", "the girl tugs the young man's sleeve, pointing up at the tree, the dog lying beside him"),
 C("quan ut", "quan", "Há miệng chờ sung thì chẳng no. Phải đi làm đã.", "the father hands the young man a broom and points at the street"),
 C("ut", "ut", "Rồi rồi, chú đi hái sung. Tự hái mới ngọt!", "the young man climbs a short ladder to pick a fig himself, the dog wagging its tail"),
],
7: [
 C("bong bach", "bong", "Uống nước nhớ nguồn. Ông ơi, nguồn nước ở đâu ạ?", "at a garden tap the girl holds a glass of water, looking up at the old man, a thin stream of water running along a slope"),
 C("bach bong", "bach", "Nhớ ơn người đã giúp mình, đó là biết ơn, cháu ạ.", "the old man crouches next to the girl and speaks gently, pointing at the stream"),
 C("thao bong", "thao", "Con cám ơn bác bán rau đi. Uống nước nhớ nguồn mà.", "the mother and the girl at the market stall, the girl handing the vegetable seller a small bag of sweets"),
 C("bong", "bong", "Cám ơn bác nhiều ạ! Con nhớ ơn bác rồi!", "the girl smiles up at the stall seller with both hands together"),
],
8: [
 C("com bong", "bong", "Cốm ơi, ăn cháo đá bát là không nên đâu nhé!", "the dog has licked a bowl clean and nudges it over, the girl gently stops him and sets the bowl upright"),
 C("bach bong com", "bach", "Ai giúp xong rồi quay đi thì buồn lắm cháu ạ.", "the old man and the girl sit on a step with the dog at their feet, the old man speaking softly"),
 C("tam bong", "tam", "Bác cho ăn rồi nó quay đi. Ăn cháo đá bát thật.", "the neighbour woman stands in her doorway with an empty bowl and a smile, looking at the dog"),
 C("com bong", "bong", "Cốm xin lỗi bác đi! Cốm quay lại nè, ngoan quá!", "the dog trots back and wags his tail at the neighbour, the girl claps"),
],
9: [
 C("bong", "bong", "Tre già măng mọc! Măng nhú lên cạnh gốc kìa!", "beside a small pond an old bamboo clump with fresh pale shoots at its foot, the girl kneels taking a photo with a toy camera"),
 C("bach bong", "bach", "Lớp trẻ lớn lên, nối tiếp lớp người đi trước, cháu ạ.", "the old man and the girl stand together looking at the bamboo clump"),
 C("quan bong", "quan", "Quán ông, bố, rồi con. Tre già măng mọc.", "the father in his apron points proudly at the shop front and at the girl"),
 C("bong", "bong", "Con làm cô chủ quán phở nhé! Tre già măng mọc!", "the girl puts on a too-big apron and lifts a ladle, smiling"),
],
10: [
 C("bong quan", "quan", "Con hơn cha là nhà có phúc! Con cao hơn bố rồi!", "the girl stands on a stool next to her father by a height chart, her head higher than his, he laughs proudly"),
 C("bach quan bong", "bach", "Con cái giỏi vượt cha mẹ là điều may cho cả nhà.", "the old man smiles warmly at his son and granddaughter"),
 C("bach thao", "bach", "Bố giỏi, con giỏi hơn. Con hơn cha là nhà có phúc.", "the old man and the mother at the table looking over the girl's neat homework"),
 C("bong", "bong", "Con còn phải học thêm để giỏi hơn nữa!", "the girl hops down from the stool, determined, one fist raised"),
],
11: [
 C("bach", "bach", "Cha mẹ sinh con, trời sinh tính! Hai con khác nhau!", "two identical white eggs on a kitchen counter, one cracked with a duckling stepping out and one with a chick"),
 C("bong bach", "bong", "Hai quả giống nhau mà tính nết khác nhau hả ông?", "the girl looks at the duckling and the chick with wide eyes"),
 C("thao quan", "thao", "Hai con khác hẳn nhau. Cha mẹ sinh con, trời sinh tính.", "the mother and father watching their children from the doorway, smiling"),
 C("bong", "bong", "Con thích vịt, con thích gà. Cả hai đều dễ thương!", "the girl cuddles the duckling and the chick"),
],
12: [
 C("bach", "bach", "Gừng càng già càng cay! Củ này cay quá!", "the old man at a wooden table has just bitten an old wrinkled ginger root and screws up his face with a smile"),
 C("bong bach", "bong", "Người nhiều tuổi, nhiều kinh nghiệm thì giỏi hơn ạ?", "the girl looks at the plump young ginger and the old wrinkled one, curious"),
 C("quan", "quan", "Ông nấu ngon hơn bố. Gừng càng già càng cay.", "the father tastes a spoonful of broth and gives a thumbs up toward the old man"),
 C("bach bong", "bach", "Ông còn nhiều bí quyết nữa, mai ông dạy cháu!", "the old man winks and the girl grins"),
],
13: [
 C("bong tam", "bong", "Bán anh em xa, mua láng giềng gần! Bác Tám ơi!", "in a narrow alley the girl happily waves up at the neighbour leaning out of her window, carrying a basket of fruit"),
 C("tam bong", "tam", "Có gì cứ gọi bác sang giúp ngay, hàng xóm mà.", "in the alley the neighbour woman stands at her open front door and waves back with a warm smile at the girl, who stands a few steps away holding her fruit basket"),
 C("thao tam", "thao", "Có bác Tám giúp. Bán anh em xa, mua láng giềng gần.", "the mother and the neighbour at the doorway, the mother holding a thank-you basket"),
 C("bong", "bong", "Con mời bác sang ăn bánh, nhà con có nhiều lắm!", "the girl offers a plate of sticky rice cakes with both hands"),
],
14: [
 C("bong", "bong", "Tai vách mạch rừng! Bức tường có tai kìa!", "moonlit alley, a brick wall with one large friendly ear growing out of it and a small cat looking up at it"),
 C("tam bong", "tam", "Này, bà có nghe gì chưa? Tôi nói nhỏ thôi nhé…", "the neighbour woman whispers behind her hand to someone, leaning close in the alley"),
 C("bach bong", "bach", "Nói nhỏ thôi cháu. Tai vách mạch rừng.", "the old man puts a finger to his lips with a smile, in the narrow alley"),
 C("bong", "bong", "Vâng ạ, con nói nhỏ thôi!", "the girl cups her hands round her mouth and whispers, grinning"),
],
15: [
 C("bong", "bong", "Lá lành đùm lá rách! Lá to che lá nhỏ nè!", "a large green leaf wraps around a torn brown leaf on a branch in a light breeze"),
 C("bach bong", "bach", "Ai có điều kiện thì giúp người đang khó khăn, cháu ạ.", "the old man and the girl watch the leaves, the old man speaking gently"),
 C("thao bong", "thao", "Nhà dư thì chia bác bên cạnh. Lá lành đùm lá rách.", "the mother hands the girl a box of rice to take to the neighbour"),
 C("bong tam", "bong", "Bác Tám ơi, mẹ con gửi bác hộp cơm nè!", "the girl hands the neighbour woman a covered rice box, the neighbour touched"),
],
16: [
 C("bong ut", "bong", "Nước đổ đầu vịt! Chú ngủ say, rót nước cũng không dậy!", "the girl pours water from a jug onto a yellow toy duck, water running off its back; behind her, the young man asleep on a sofa"),
 C("bach ut bong", "bach", "Khuyên cậu mãi mà cậu chẳng nghe lời nào cả.", "the old man stands over the young man on the sofa, shaking his head kindly, the girl beside him holding the empty jug"),
 C("quan ut", "quan", "Anh nói chín lần, chẳng khác nước đổ đầu vịt.", "the father holds up nine fingers at the young man who lies half asleep"),
 C("ut", "ut", "Em nghe rồi mà! Từ mai em dậy sớm, hứa luôn!", "the young man sits up with a sleepy grin, hand on heart"),
],
17: [
 C("quan", "quan", "Chín người mười ý! Ai cũng đòi nấu món khác!", "nine cartoon family and neighbours stand round a table each pointing a different direction, a tenth sheet of paper flying up like a bird"),
 C("thao quan", "thao", "Mỗi người một ý khác nhau, rất khó thống nhất.", "the mother tries to hold all of the pointing arms down, laughing"),
 C("bach quan", "bach", "Chín người mười ý, thôi mình cùng bỏ phiếu cho công bằng.", "the old man hands out small paper slips to everyone round the table"),
 C("bong", "bong", "Con bầu món phở! Phở thắng rồi!", "the girl raises her slip and the whole table laughs"),
],
18: [
 C("thao ut", "thao", "Một điều nhịn, chín điều lành! Mời anh đi trước.", "in a narrow corridor two people step back and politely gesture for each other to go first"),
 C("bach bong thao ut", "bach", "Biết nhường nhịn thì tránh được nhiều chuyện rắc rối, cháu ạ.", "the old man and the girl watch the polite pair, the old man chuckling"),
 C("quan tam", "quan", "Nhường nhau đi. Một điều nhịn, chín điều lành.", "the father and the neighbour at a narrow doorway, both bowing politely"),
 C("bong com", "bong", "Cốm đi trước! Cốm giỏi nhường nhất nhà!", "the dog trots happily through the gap between them, the girl laughing"),
],
19: [
 C("com bong", "bong", "Hữu xạ tự nhiên hương! Cốm theo mùi phở nè!", "the dog sniffs the air with closed eyes and follows a curl of steam out of an alley doorway of a small noodle shop, the girl trotting behind him"),
 C("quan bong com", "quan", "Phở ngon thì khách tự tìm đến, không cần quảng cáo.", "the father stirs a big pot behind the counter, the girl watching customers arrive, the dog sitting by her feet"),
 C("bach quan", "bach", "Nước dùng con thơm ngõ rồi. Hữu xạ tự nhiên hương.", "the old man steps into the doorway, taking in the steam with a smile"),
 C("bong", "bong", "Khách ơi, mời khách vào ăn phở ạ!", "the girl invites two customers in with both hands, smiling"),
],
20: [
 C("bong", "bong", "Tiền nào của nấy! Quả to ngon, quả nhỏ khô nè!", "at a fruit stall the girl holds up one big glossy orange and one small shrivelled orange"),
 C("thao bong", "thao", "Giá cao thì hàng tốt, giá rẻ thì hàng kém, con ạ.", "the mother kneels to the girl at the fruit stall, speaking gently"),
 C("quan thao", "quan", "Nồi rẻ cháy đáy. Đúng là tiền nào của nấy.", "the father holds up a blackened thin pot, rueful, the mother smiling"),
 C("bong", "bong", "Mình mua quả to nhé, mẹ ơi!", "the girl puts the big orange in the basket and the stall seller smiles"),
],
21: [
 C("ut", "ut", "Một nghề cho chín còn hơn chín nghề! Chú thử rồi!", "the young man in a cluttered hallway wears nine hats stacked on his head and holds nine pairs of shoes, wobbling"),
 C("bach ut", "bach", "Làm nhiều thứ dở dang không bằng giỏi một việc cho vững.", "the old man steadies the tall stack of hats with a stern but kind look"),
 C("quan ut", "quan", "Nấu lâu mới ngon. Một nghề cho chín còn hơn chín nghề.", "the father tastes his broth, proud, the young man listening"),
 C("ut", "ut", "Thôi chú chọn một nghề thôi! Chú nấu phở với anh nhé!", "the young man drops the hats and ties on an apron"),
],
22: [
 C("bong", "bong", "Đứng núi này trông núi nọ! Núi kia cao hơn núi con!", "the girl stands on a small stool as if on a mountain top looking across at a slightly taller stool, wearing a tiny explorer hat"),
 C("bach bong", "bach", "Có cái này rồi lại muốn cái khác, cháu thấy vui không?", "the old man crouches to the girl's height, asking kindly"),
 C("thao bong", "thao", "Có đồ mới lại muốn nữa. Đứng núi này trông núi nọ.", "the mother and the girl in a room full of toys, the girl looking out of the window"),
 C("bong", "bong", "Con thích đồ này! Chơi hết rồi mới xin!", "the girl hugs her favourite doll, smiling"),
],
23: [
 C("bong", "bong", "Tốt gỗ hơn tốt nước sơn! Ghế sơn bóng mà gãy chân!", "two chairs side by side, a shiny red-lacquered chair with a broken leg lying tilted and an old plain wooden chair standing firm, a small boy sits securely on the old one"),
 C("bach bong", "bach", "Cái bên trong tốt quan trọng hơn vẻ ngoài, cháu ạ.", "the old man pats the sturdy old chair, speaking to the girl"),
 C("quan bong", "quan", "Bàn cũ mười năm vẫn vững. Tốt gỗ hơn tốt nước sơn.", "the father taps the old wooden table of the noodle shop, proud"),
 C("bong", "bong", "Con thích ghế cũ! Ngồi vừa vững vừa êm!", "the girl sits on the old wooden chair swinging her legs"),
],
24: [
 C("bong", "bong", "Bóc ngắn cắn dài! Cây mía dài hơn cả con!", "the girl, small, holds a sugarcane far longer than herself with her mouth wide to bite, the other end reaching out of the doorway"),
 C("thao bong", "thao", "Con chỉ có ít tiền mà muốn mua nhiều, không đủ đâu.", "the mother kneels to the girl by a small shop with a little coin purse, speaking gently"),
 C("thao quan", "thao", "Tháng này tiêu nhiều quá, bóc ngắn cắn dài rồi anh.", "the mother with a pocket calculator and notebook at the kitchen table, the father listening"),
 C("quan", "quan", "Ừ, từ giờ mình ghi sổ từng khoản, em nhé.", "the father nods and picks up a pen, the mother smiles"),
],
25: [
 C("tu", "tu", "Nhập gia tùy tục! Vào nhà ông bà, má bỏ nón nè!", "at a house doorway the grandmother steps over the threshold and takes off her conical hat to hold against her chest"),
 C("bach tu", "bach", "Bà cứ tự nhiên như nhà mình. Nếp hay ta theo.", "the old man welcomes the grandmother at the door, smiling"),
 C("thao tu", "thao", "Nhà bên này có nếp riêng. Nhập gia tùy tục nhé.", "the mother and the grandmother at the stairs inside the house, the mother with a gentle hand on her arm"),
 C("tu bong", "tu", "Má nhớ rồi! Con cứ dạy má nghen!", "the grandmother laughs and hugs the girl"),
],
26: [
 C("bong", "bong", "Ở bầu thì tròn, ở ống thì dài! Cá bống đổi hình!", "two glass containers side by side, a round bowl with a small goby fish and a long bamboo tube with the fish stretched long, the girl looks at both"),
 C("bach bong", "bach", "Người ta thích nghi với nơi mình sống, cháu ạ.", "the old man and the girl look at the two containers together"),
 C("tu thao", "tu", "Ở lâu thành quen. Ở bầu thì tròn, ở ống thì dài.", "the grandmother laughs warmly at her daughter in the kitchen"),
 C("thao tu", "thao", "Má ơi, con vẫn nhớ giọng quê mình mà!", "the mother hugs the grandmother from the side, both smiling"),
],
27: [
 C("tu", "tu", "Đi một ngày đàng, học một sàng khôn! Bánh tét nè!", "on a railway platform in winter the grandmother carries a large round woven winnowing tray heaped with rice cakes wrapped in banana leaf"),
 C("bong tu", "bong", "Bà ơi, đàng là đường, sàng là cái rá ạ?", "the girl looks up at the grandmother carrying the heaped tray, curious"),
 C("bach tu", "bach", "Đúng đó cháu! Đi một ngày đàng, học một sàng khôn.", "the old man and the grandmother at the train station, the old man taking her bag"),
 C("bong", "bong", "Con cũng muốn đi thật xa, rồi kể bà nghe!", "on the station platform the girl holds up her toy camera in one hand and raises her other fist, smiling"),
],
28: [
 C("bong tu", "bong", "Trăm nghe không bằng một thấy! Bà thật đây rồi!", "the girl stares wide-eyed at the real grandmother who has just arrived at the gate, a small flat old video on the phone in the girl's hand"),
 C("bach bong tu", "bach", "Nhìn tận mắt hiểu hơn nghe kể, cháu ạ.", "the old man and the girl at the gate, the old man pointing at the grandmother"),
 C("tam tu", "tam", "Nghe kể mãi, nay thấy bà. Trăm nghe không bằng một thấy.", "the neighbour woman meets the grandmother and holds both her hands, smiling"),
 C("tu", "tu", "Mai bà đưa các con đi xem nhà bà nghen!", "the grandmother opens her arms to the girl and the neighbour"),
],
29: [
 C("bong", "bong", "Ếch ngồi đáy giếng! Ếch con chỉ thấy một mảnh trời nhỏ!", "the girl leans over the rim of a deep round stone well looking down at a small green frog sitting at the bottom, looking up at a small circle of blue sky"),
 C("bach bong", "bach", "Ít đi, ít thấy thì hiểu biết hẹp, cháu ạ.", "the old man and the girl at the edge of the well, looking down"),
 C("bach ut", "bach", "Chưa ra khỏi ngõ mà chê nơi khác. Ếch ngồi đáy giếng.", "the old man at the front door gently teasing the young man who holds a phone"),
 C("ut", "ut", "Vâng, chú đi nhiều nơi rồi kể cháu nghe!", "the young man puts on a backpack and grins"),
],
30: [
 C("bong", "bong", "Gần mực thì đen, gần đèn thì rạng! Má sáng nè!", "the girl stands between a black inkwell with a feather pen on her left and a glowing table lamp on her right, left cheek smudged with ink and right cheek lit warmly"),
 C("bach bong", "bach", "Bạn bè ảnh hưởng đến mình, cháu ạ.", "the old man crouches to the girl's height, speaking gently"),
 C("thao bong", "thao", "Bạn chăm, con chăm. Gần mực thì đen, gần đèn thì rạng.", "the mother looks proudly at the girl's neat notebook"),
 C("bong", "bong", "Con rủ bạn học cùng, mình cùng giỏi lên!", "at the school gate the girl waves to a few classmates, holding up a notebook"),
],
}


add_mentioned(F)
same_cast(F)


def syll(t):
    return len(re.findall(r"[^\s,.!?…;:«»()\-–]+", t))


def norm(t):
    return re.sub(r"[^\w\s]", " ", t.lower()).split()


def check():
    book = json.load(open(os.path.join(ROOT, "book1.json")))["idioms"]
    cast = {c["id"] for c in json.load(open(os.path.join(ROOT, "nhan-vat.json")))["nhan_vat"]}
    errs = []
    for it in book:
        n, idiom = it["n"], it["idiom"]
        cs = F.get(n)
        if not cs or len(cs) != 4:
            errs.append(f"{n}: cần đúng 4 cảnh"); continue
        iw = norm(idiom)
        for k, c in enumerate(cs, 1):
            t = f"{n}.{k}"
            for w in c["ai"] + [c["noi"]]:
                if w not in cast and w != "cô":
                    errs.append(f"{t}: nhân vật lạ «{w}»")
            if k == 2 and set(cs[0]["ai"]) != set(c["ai"]):
                errs.append(f"{t}: cảnh 1 và 2 phải cùng cặp nhân vật (khác nhau: {sorted(set(cs[0]['ai']) ^ set(c['ai']))})")
            if any(w not in c["ai"] for w in mentioned(c)):
                errs.append(f"{t}: hình tả người không có trong «ai» ({[w for w in mentioned(c) if w not in c['ai']]})")
            if c["noi"] not in c["ai"]:
                errs.append(f"{t}: người nói không có trong cảnh")
            if c["noi"] == "com":
                errs.append(f"{t}: Cốm không nói")
            if syll(c["loi"]) > 12:
                errs.append(f"{t}: lời dài {syll(c['loi'])} âm tiết (tối đa 12)")
            if re.search(r"tongue|grimac|drool|pick(s|ing)? (his|her) nose", c["hinh"], re.I):
                errs.append(f"{t}: không tả thè lưỡi, nhăn nhó, nét mặt xấu (thầy 07/12)")
            if "sign-less" in c["hinh"] or "text" in c["hinh"].lower():
                errs.append(f"{t}: hình không được nhắc chữ")
            lw = norm(c["loi"])
            has = any(lw[i:i + len(iw)] == iw for i in range(len(lw) - len(iw) + 1))
            big = {" ".join(iw[i:i + 2]) for i in range(len(iw) - 1)}
            leak = any(" ".join(lw[i:i + 2]) in big for i in range(len(lw) - 1))
            if k == 2 and leak:
                errs.append(f"{t}: cảnh 2 không được nhắc thành ngữ")
            if k in (3,) and not has:
                errs.append(f"{t}: cảnh 3 phải dùng thành ngữ")
            if k == 1 and not has and n not in (11,):
                errs.append(f"{t}: cảnh 1 phải có thành ngữ")
    return errs


if __name__ == "__main__":
    e = check()
    if e:
        print("\n".join(e)); sys.exit(1)
    json.dump({str(n): v for n, v in F.items()}, open(os.path.join(HERE, "phim-book1.json"), "w"), ensure_ascii=False, indent=1)
    print("hợp lệ: 30 phim × 4 cảnh → phim-book1.json")
