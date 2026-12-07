"""Chữ tiếng Anh của bài mở đầu và Bài 1, khai theo từng cặp (đoạn đang chạy, đoạn thay). Dùng bởi translate.py.

Hộp «Nguồn gốc» dịch sát bản tiếng Việt, giữ nguyên mức chắc chắn và nguồn đã dẫn, không thêm chi tiết mới.
"""

INTRO = "d64b85a8-f39b-467b-b869-b4a920b2f9b7"
LESSON1 = "15d99af4-1f5b-4268-a813-31cfb5a8d2a3"

SUMMARY = [('aria-label="Tổng kết bài học"', 'aria-label="Lesson summary"'), (">Tổng kết</div>", ">Summary</div>")]
CONTENTS = [('aria-label="Mục lục bài học"', 'aria-label="Lesson contents"'), (">Trong bài này</div>", ">In this lesson</div>")]
TIP = ("💡 Mẹo thực hành", "💡 Practice tip")
TRAP = ("🚧 Bẫy thường gặp", "🚧 Common trap")
NOTE = ("⚠️ Lưu ý", "⚠️ Watch out")


def headings(*pairs):
    """Tên mục đứng trong thẻ (mục lục và tiêu đề)."""
    return [(f">{old}</", f">{new}</") for old, new in pairs]


def cells(*pairs, tag="td"):
    return [(f">{old}</{tag}>", f">{new}</{tag}>") for old, new in pairs]


# ---------------------------------------------------------------- bài mở đầu
INTRO_BODY = CONTENTS + headings(
    ("Khoá học này dành cho ai", "Who this course is for"),
    ("Làm quen với nhà Rosie", "Meet Rosie's family"),
    ("Thành ngữ là gì, và vì sao khó", "What an idiom is, and why it's hard"),
    ("Cách học một bài (khoảng 20 phút)", "How to study a lesson (about 20 minutes)"),
    ("Lộ trình và lịch học", "The road ahead"),
    ("Dùng thành ngữ cho đúng", "Using idioms well"),
) + [
    ("Bạn đã đọc và nghe được tiếng Anh cơ bản, nhưng vẫn &quot;đứng hình&quot; khi gặp những câu như", "You can already read and follow basic English, yet you still freeze at sentences like"),
    ("</em> hay <em>", "</em> or <em>"),
    ("Khoá này giúp bạn <strong>tự học thật nhiều thành ngữ thông dụng</strong>, chia theo chủ đề, mỗi chủ đề 4 thành ngữ. Không cần giáo viên đi kèm: mọi giải thích và đáp án đều nằm ngay trong bài.",
     "This course helps you <strong>teach yourself a great many common idioms</strong>, grouped by topic, four idioms to a topic. You don't need a teacher beside you: every explanation and answer is inside the lesson."),
    ("📌 Ghi nhớ", "📌 Remember"),
    ("<strong>&quot;Làm chủ&quot; nghĩa là gì?</strong> Với mỗi thành ngữ, bạn đạt đủ bốn mức: (1) nhận ra khi nghe hoặc đọc; (2) giải thích được bằng tiếng Việt; (3) nhớ đúng nguyên dạng; (4) dùng đúng trong câu của chính mình. Các bài luyện tập kiểm tra cả bốn mức này.",
     "<strong>What does mastering an idiom mean?</strong> For every idiom you reach all four levels: (1) you recognise it when you hear or read it; (2) you can explain it in plain English; (3) you remember its exact form; (4) you use it correctly in sentences of your own. The practice exercises test all four."),
    ("Video của khoá dùng chung một dàn nhân vật: cô bé Rosie, gia đình và những người quanh em. Cảnh mở đầu thường diễn đúng nghĩa đen, chẳng hạn một chiếc bánh quy ngồi xếp hình khi nói về",
     "The course videos share one cast: little Rosie, her family and the people around them. The opening scene often acts out the literal meaning, such as a cookie doing a jigsaw puzzle for"),
    (". Cảnh buồn cười đó là cái móc giúp bạn nhớ nghĩa thật. Mười hai gương mặt bạn gặp trong các phim:", ". That funny picture is the hook that helps you remember the real meaning. Twelve faces you meet in the films:"),
] + cells(("7 tuổi", "Age 7"), ("72 tuổi", "Age 72"), ("38 tuổi", "Age 38"), ("40 tuổi", "Age 40"), ("23 tuổi", "Age 23"), ("56 tuổi", "Age 56"), ("52 tuổi", "Age 52"), ("Chó của ông", "Grandpa's dog"),
          ("Cô bé hay hiểu mọi thứ theo nghĩa đen.", "A little girl who tends to take everything literally."),
          ("Ông ngoại của Rosie, mê kể chuyện xưa.", "Rosie's grandfather, who loves telling old stories."),
          ("Mẹ Rosie, trưởng nhóm ở công ty.", "Rosie's mum, a team leader at work."),
          ("Bố Rosie, chủ tiệm bánh và cà phê.", "Rosie's dad, who runs a bakery café."),
          ("Cậu của Rosie, nhân viên mới đi làm.", "Rosie's uncle, new in his first office job."),
          ("Giám đốc công ty, nghiêm mà công bằng.", "The company director, strict but fair."),
          ("Ông hàng xóm thích khoe, hay láu cá.", "A show-off neighbour with a sly streak."),
          ("Nhỏ, lông xù, mê bánh thưởng.", "Small, scruffy and mad about treats."), tag="span") + [
    ("Thành ngữ (idiom) là cụm từ mà nghĩa thật <strong>không suy ra được từ nghĩa của từng chữ</strong>. Khó vì ba lẽ: nghĩa bóng, dạng cố định (không thêm bớt tuỳ ý), và sắc thái hoặc vùng miền.",
     "An idiom is a phrase whose real meaning <strong>can't be worked out from its individual words</strong>. Idioms are hard for three reasons: the figurative meaning, the fixed form (you can't add or drop words at will), and tone or region."),
] + cells(("Thành ngữ", "Idiom"), ("Dịch từng chữ", "Word-for-word picture"), ("Nghĩa thật", "Real meaning"), ("Phần", "Part"), ("Nội dung", "What's in it"), tag="th") + cells(
    ("một miếng bánh", "a slice of cake"), ("việc rất dễ", "something very easy"),
    ("gãy chân", "breaking your leg"), ("chúc may mắn trước khi biểu diễn", "“good luck” before a performance"),
    ("làm đổ đậu", "knocking over the beans"), ("lỡ tiết lộ bí mật", "letting a secret out"),
    ("Bài mở đầu", "Introduction"), ("Bài này", "This lesson"), ("Phần", "Each part"),
    ("Mỗi phần 5 bài chủ đề (20 thành ngữ) và 1 bài Ôn tập", "5 topic lessons (20 idioms) and 1 review lesson"),
    ("Kiểm tra làm chủ", "Mastery test"), ("Cứ 10 phần (50 bài) có một bài kiểm tra tổng hợp", "One combined test after every 10 parts (50 lessons)"),
) + [
    TRAP, TIP, NOTE,
    ("Dịch từng chữ cho ra nghĩa đen. Gặp một cụm nghe vô lý, hãy nghĩ ngay: có thể đây là thành ngữ.", "Translating word for word only gives you the literal meaning. When a phrase sounds absurd, think at once: this may be an idiom."),
    ("<strong>Đoán trước (1 phút):</strong> nhìn bốn thành ngữ, đoán nghĩa. Sai cũng không sao.", "<strong>Guess first (1 minute):</strong> look at the four idioms and guess what they mean. Being wrong is fine."),
    ("<strong>Đọc từng thành ngữ (8 phút):</strong> nghĩa, ví dụ, và hộp Cách nhớ hoặc Bẫy.", "<strong>Study each idiom (8 minutes):</strong> the meaning, examples, and a memory tip or common trap."),
    ("<strong>Ôn nhanh (1 phút):</strong> bảng thành ngữ và nghĩa.", "<strong>Quick review (1 minute):</strong> the table of idioms and meanings."),
    ("<strong>Nói thử, viết thử (3 phút):</strong> tự đặt một câu về chính bạn. Không bỏ qua bước này.", "<strong>Say it, write it (3 minutes):</strong> make a sentence about yourself. Don't skip this step."),
    ("<strong>Luyện tập (7 phút):</strong> 13 câu có đáp án và giải thích ngay.", "<strong>Practice (7 minutes):</strong> 13 questions with answers and explanations straight away."),
    ("<strong>Ôn lại:</strong> hôm sau và một tuần sau, đọc lại bảng Ôn nhanh hoặc làm lại quiz.", "<strong>Come back:</strong> the next day and a week later, reread the Quick review table or retake the quiz."),
    ("<strong>Quy tắc vàng</strong> Cố nhớ ra câu trả lời <strong>trước</strong>, xem đáp án <strong>sau</strong>. Cố nhớ mà sai vẫn nhớ lâu hơn là chỉ đọc lại.",
     "<strong>The golden rule</strong> Try to recall the answer <strong>first</strong>, check it <strong>second</strong>. A failed attempt to remember still lasts longer than rereading."),
    ("Nhịp gợi ý: <strong>một bài mỗi ngày</strong> thì mỗi khối 10 phần xong trong khoảng hai tháng; <strong>ba bài mỗi tuần</strong> thì khoảng bốn tháng. Khoá có thể được bổ sung thêm bài mới theo thời gian. Bài Ôn tập trộn cả thành ngữ của các phần trước để ôn cách quãng, nên đừng bỏ qua. Mức đạt của bài ôn tập và bài kiểm tra là 80%.",
     "Suggested pace: at <strong>one lesson a day</strong>, each block of 10 parts takes about two months; at <strong>three lessons a week</strong>, about four months. New lessons may be added over time. Review lessons mix in idioms from earlier parts for spaced practice, so don't skip them. The pass mark for reviews and tests is 80%."),
    ("<strong>Đừng nhồi.</strong> Một đoạn văn dùng một hai thành ngữ đúng chỗ tự nhiên hơn nhiều so với năm sáu cái.", "<strong>Don't cram them in.</strong> One or two well-placed idioms in a paragraph sound far more natural than five or six."),
    ("<strong>Nhìn nhãn sắc thái</strong> dưới mỗi thành ngữ: <em>thân mật</em>, <em>trang trọng</em>, <em>Anh-Anh</em>, <em>Anh-Mỹ</em>, <em>hơi cũ</em>. Trong email công việc hay bài thi viết, ưu tiên cụm trung tính.",
     "<strong>Check the register label</strong> under each idiom: <em>informal</em>, <em>formal</em>, <em>British</em>, <em>American</em>, <em>old-fashioned</em>. In work emails or written exams, prefer neutral phrases."),
    ("<strong>Giữ nguyên dạng.</strong> Chỉ đổi những chỗ được phép (đại từ sở hữu, thì của động từ, số nhiều), như the apple of <em>my</em> eye.", "<strong>Keep the form.</strong> Change only what may change (possessives, verb tense, plurals), as in the apple of <em>my</em> eye."),
    ("<strong>Cẩn thận với cụm nhắc đến quốc tịch</strong> (Bài 12): hiểu để nhận ra khi đọc, nhưng cân nhắc trước khi dùng.", "<strong>Take care with phrases that mention nationalities</strong> (Lesson 12): learn to recognise them when reading, but think twice before using them."),
    ("<strong>Về nguồn nội dung</strong> Danh mục và thứ tự chủ đề của bài 1–50 lấy theo chương trình", "<strong>About the sources</strong> The list and topic order of lessons 1–50 follow the programme"),
    ("</em> của QQEnglish (chương trình đó thiết kế cho giáo viên dạy kèm 1-1). Các bài từ 51 trở đi do Limio chọn thêm theo chủ đề và đối chiếu với từ điển mở Wiktionary. Toàn bộ giải thích, ví dụ, mẹo nhớ và câu hỏi trong khoá này do Limio soạn lại cho người tự học; một số cụm được ghi lại theo dạng chuẩn hoặc bổ sung chú thích vùng miền.",
     "</em> by QQEnglish (designed for one-to-one tutors). Lessons 51 onwards were chosen by Limio by topic and checked against the open dictionary Wiktionary. All explanations, examples, memory tips and questions in this course were written by Limio for self-study; some phrases are given in their standard form or with a note on regional use."),
]

INTRO_SUMMARY = SUMMARY + [
    ("Học theo thứ tự: đoán trước, đọc, nói thử/viết thử, luyện tập, rồi ôn lại sau một ngày và một tuần.", "Study in order: guess, read, say and write, practise, then come back after a day and after a week."),
    ("Cố nhớ trước, xem đáp án sau; giữ nguyên dạng thành ngữ; chú ý nhãn sắc thái.", "Recall first and check second; keep each idiom's form; watch the register labels."),
]

# ---------------------------------------------------------------- Bài 1
MEANINGS = [
    ("người lanh lợi, khôn khéo", "a clever, quick-thinking person"),
    ("cục cưng, người/vật được yêu quý nhất", "someone you love more than anyone else"),
    ('nhân vật quan trọng, "sếp lớn"', "the most important person in a group"),
    ("người lười vận động, suốt ngày ườn trên sofa", "someone who lazes around watching TV"),
]


def quoted(text):
    return text.replace('"', "&quot;")


def para(vi, labels_vi, labels_en):
    return (f"<strong>Tiếng Việt:</strong> {quoted(vi)}  ·  <em>{labels_vi}</em>", f"<strong>Register:</strong> <em>{labels_en}</em>")


LESSON1_HEAD = [
    (">20 phút</span>", ">20 minutes</span>"), (">4 phần</span>", ">4 parts</span>"), (">13 câu ôn tập</span>", ">13 review questions</span>"),
    ('aria-label="Mục tiêu bài học"', 'aria-label="Learning objectives"'), (">Mục tiêu bài học</div>", ">Learning objectives</div>"),
    ("Học xong bài này, bạn có thể:", "After this lesson you can:"),
    ("Giải thích được nghĩa của 4 thành ngữ:", "Explain what four idioms mean:"),
    ("Nhận ra thành ngữ nào hợp với một tình huống cho trước.", "Pick the idiom that fits a given situation."),
    ("Nhìn tranh và gọi đúng thành ngữ.", "Look at a picture and name the right idiom."),
    ("Nhớ nguyên dạng (không thêm bớt từ) khi nói và viết.", "Keep the exact form, with no words added or dropped, when you speak and write."),
]

LESSON1_BODY = CONTENTS + headings(
    ("Đoán trước (1 phút)", "Guess first (1 minute)"), ("Bốn thành ngữ", "Four idioms"), ("Ôn nhanh", "Quick review"), ("Nói thử, viết thử", "Say it, write it"),
) + [
    ("Bài này lấy đồ ăn để nói về con người. Xem video mở bài ở đầu trang: bốn hình, bốn cụm từ, chưa có lời giải.", "This lesson uses food to talk about people. Watch the video at the top of the page: four pictures, four phrases, no explanations yet."),
    ("<strong>Đoán nhanh:</strong> nối mỗi cụm với một nghĩa rồi bấm Kiểm tra.", "<strong>Quick guess:</strong> match each phrase with a meaning, then check your answers."),
    ("Chưa cần đúng — đoán sai rồi mới thấy đáp án thường nhớ lâu hơn là đọc thẳng.", "No need to get it right: a wrong guess followed by the answer usually sticks better than simply reading it."),
] + [(f">{vi}</li>", f">{en}</li>") for vi, en in MEANINGS] + [(f">{quoted(vi)}</td>", f">{en}</td>") for vi, en in MEANINGS] + cells(("Thành ngữ", "Idiom"), ("Nghĩa tiếng Việt", "Meaning"), tag="th") + [
    para(MEANINGS[0][0], "thân mật · danh từ", "informal · noun"),
    para(MEANINGS[1][0], "trung tính · danh từ", "neutral · noun"),
    para(MEANINGS[2][0], "thân mật · hơi đùa · danh từ", "informal · playful · noun"),
    para(MEANINGS[3][0], "thân mật · hơi chê · danh từ", "informal · mildly critical · noun"),
    ("Trình duyệt không hỗ trợ phát âm thanh.", "Your browser can't play audio."),
    ("<strong>Ví dụ</strong>", "<strong>Examples</strong>"),
    (" — <em>Đừng định qua mặt Lena — cô ấy rất lanh và kiểm tra mọi con số hai lần.</em>", ""),
    (" — <em>Phải là người rất lanh mới vừa điều hành ba cửa hàng vừa học xong đại học.</em>", ""),
    (" — <em>Cháu trai út là cục cưng của bà.</em>", ""),
    (" — <em>Quán cà phê nhỏ này là báu vật của anh nên anh chẳng nghỉ ngày nào.</em>", ""),
    (" — <em>Lịch sự trong bữa tối nhé — sếp lớn của trụ sở chính sắp đến.</em>", ""),
    (" — <em>Anh thích làm nhân vật số một của câu lạc bộ cờ vua, dù chỉ có sáu thành viên.</em>", ""),
    (" — <em>Cuối tuần tôi ườn ra xem hết cả một bộ phim dài tập.</em>", ""),
    (" — <em>Đừng để lũ trẻ thành &quot;khoai tây sofa&quot; — cho chúng ra ngoài chơi đi.</em>", ""),
    TIP, TRAP, NOTE,
    ("<strong>Cách nhớ:</strong> hình dung chiếc bánh quy đội bóng đèn sáng trên đầu. Thường khen sự lanh lợi, nhanh trí chứ không chỉ là điểm cao.",
     "<strong>How to remember it:</strong> picture a cookie with a bright light bulb over its head. It usually praises quick thinking and good sense, not just high marks."),
    ("Dạng cố định: eye luôn ở số ít, one's đổi theo người (my, her, their...). Không nói the apple of eyes.", "The form is fixed: eye stays singular, and one's changes with the person (my, her, their…). Don't say the apple of eyes."),
    ("<strong>Ghi chú:</strong> Giọng hơi đùa, đôi khi mỉa nhẹ. Trong văn bản trang trọng hãy dùng a senior executive hoặc a key figure.", "<strong>Note:</strong> the tone is playful, sometimes mildly mocking. In formal writing, use a senior executive or a key figure."),
    ("<strong>Cách nhớ:</strong> củ khoai tây nằm yên trên sofa, chẳng nhúc nhích. Hay đi với TV, game, phim.", "<strong>How to remember it:</strong> a potato that sits on the sofa and never moves. It often comes up with TV, video games and films."),
    # nguồn gốc: smart cookie
    ("📜 Nguồn gốc: chưa rõ vì sao", "📜 Origin: no one knows why"),
    ("Trong tiếng Anh-Mỹ, cookie (bánh quy) được dùng để gọi một con người từ khoảng thập niên 1920: dẫn chứng sớm nhất mà từ điển Oxford (OED) ghi cho nghĩa này nằm trên báo Chicago Tribune năm 1928.",
     "In American English, cookie has been used to mean a person since about the 1920s: the earliest example the Oxford English Dictionary (OED) records for this sense is from the Chicago Tribune in 1928."),
    ("Cụm smart cookie thấy trên báo Oakland Tribune ngày 4/6/1939:", "Smart cookie appears in the Oakland Tribune on 4 June 1939:"),
    ("Còn vì sao chiếc bánh quy lại thành “người” thì các nguồn dưới đây không giải thích. Gặp câu chuyện nào kể quá chắc chắn về chỗ này, bạn nên dè dặt.",
     "As for why a biscuit came to stand for a person, the sources below don't say. If you meet a story that sounds very sure about it, be cautious."),
    (">Wordnik, dẫn từ điển OED</a>", ">Wordnik, citing the OED</a>"),
    # nguồn gốc: the apple of one's eye
    ("📜 Nguồn gốc: gốc rất cổ", "📜 Origin: very old roots"),
    ("Apple of the eye ban đầu không nói về quả táo nào cả: nó chỉ con ngươi, chấm tròn ở giữa mắt. Con mắt là thứ người ta giữ gìn nhất, nên cụm này dần dùng cho người hay vật được yêu quý nhất.",
     "The apple of the eye was not about fruit at first: it meant the pupil, the round dot in the middle of the eye. Since our eyes are what we guard most closely, the phrase came to mean the person or thing loved most."),
    ("Dấu vết sớm nhất thường được dẫn là bản tiếng Anh cổ của sách Pastoral Care, gắn với vua Alfred Đại đế (cuối thế kỷ 9).",
     "The earliest trace usually cited is the Old English version of the book Pastoral Care, linked to King Alfred the Great (late 9th century)."),
    ("Kinh Thánh bản King James (1611) cũng có câu kể về việc gìn giữ một người “as the apple of his eye” (Phục truyền 32:10), giúp cụm này đi rất xa.",
     "The King James Bible (1611) also tells of someone being kept “as the apple of his eye” (Deuteronomy 32:10), which helped the phrase travel very far."),
    # nguồn gốc: big cheese
    ("📜 Nguồn gốc: còn tranh cãi", "📜 Origin: still debated"),
    ("Cheese ở đây có lẽ không phải phô mai. Ở London thế kỷ 19, người ta khen một thứ hạng nhất bằng câu “that’s the cheese”.",
     "The cheese here is probably not cheese at all. In 19th-century London, people praised something first-rate by saying “that’s the cheese”."),
    ("Cách giải thích được trang World Wide Words cho là có khả năng nhất: người Anh sống ở Ấn Độ mượn chữ chiz (tiếng Ba Tư và Hindi, nghĩa là “thứ”) trong lối nói “the real chiz”, tức đúng thứ thiệt; về nước thì chiz bị nghe thành cheese. Đầu thế kỷ 20 người Mỹ thêm chữ big: năm 1912 một tờ báo đã viết “Roosevelt looks like the big cheese”.",
     "The explanation the website World Wide Words considers most likely: Britons living in India borrowed the word chiz (Persian and Hindi for “thing”) in the phrase “the real chiz”, meaning the genuine article; back home, chiz was heard as cheese. In the early 20th century Americans added big: in 1912 a newspaper wrote “Roosevelt looks like the big cheese”."),
    ("Người Mỹ hay kể rằng cụm này đến từ khối phô mai khổng lồ biếu Tổng thống Jefferson, nhưng chuyện đó gần như chắc chắn không liên quan. Ngay giả thuyết chữ chiz cũng chưa ngã ngũ.",
     "Americans often say the phrase comes from a giant cheese presented to President Jefferson, but that story is almost certainly unrelated. Even the chiz theory is not settled."),
    (">Blog Oxford University Press</a>", ">Oxford University Press blog</a>"),
    # nguồn gốc: couch potato
    ("📜 Nguồn gốc: biết cả người đặt ra", "📜 Origin: we even know who coined it"),
    ("Ở Mỹ, người mê tivi từng bị gọi đùa là boob tuber: boob tube là cái tivi, còn tuber là loại củ, như củ khoai tây.",
     "In the United States, TV addicts were once jokingly called boob tubers: the boob tube is the television, and a tuber is a vegetable like the potato."),
    ("Giữa thập niên 1970 ở California, Tom Iacino chơi chữ từ đó: gọi điện tìm một người bạn cùng hội, anh dùng luôn cái tên couch potato. Hoạ sĩ truyện tranh Robert Armstrong vẽ một củ khoai tây nằm ườn làm biểu tượng, lập hội The Couch Potatoes rồi đăng ký nhãn hiệu (hồ sơ ghi ngày dùng đầu tiên là 15/7/1976).",
     "In mid-1970s California, Tom Iacino played on that word: phoning to ask for a friend from the same circle, he called him the couch potato. Cartoonist Robert Armstrong drew a lounging potato as an emblem, started a club called The Couch Potatoes and registered the name as a trademark (the filing gives 15 July 1976 as the date of first use)."),
    ("Cuối năm 1979, báo Los Angeles Times đã nhắc tên nhóm Couch Potatoes trong danh sách đoàn tham gia cuộc diễu hành vui Doo Dah ở Pasadena.",
     "Late in 1979 the Los Angeles Times listed the Couch Potatoes among the groups in the Doo Dah Parade, a spoof parade in Pasadena."),
    ("Nguồn: <a", "Sources: <a"),
    # ôn nhanh, nói thử
    ("<strong>Xem lại video mở bài</strong> ở đầu trang: mỗi khi một hình hiện lên, tự nói nghĩa và một câu có cụm đó, rồi so với bảng trên và với lần đoán lúc đầu.",
     "<strong>Watch the opening video again</strong> at the top of the page: as each picture appears, say the meaning and a sentence with the phrase, then compare with the table above and with your first guess."),
    ("<strong>Thử thách 3 phút:</strong> Viết 2 câu: ai là the apple of your eye, và cuối tuần bạn có hay là a couch potato không?",
     "<strong>3-minute challenge:</strong> write two sentences. Who is the apple of your eye? And are you often a couch potato at the weekend?"),
    ("Viết hoặc nói câu trả lời của bạn trước, rồi mới so với gợi ý:", "Write or say your own answer first, then compare it with this sample:"),
]

LESSON1_SUMMARY = SUMMARY + [
    ("Thành ngữ chỉ người (smart cookie, big cheese, couch potato) dùng như danh từ nên cần mạo từ: a smart cookie, a couch potato.",
     "Idioms that name people (smart cookie, big cheese, couch potato) work as nouns, so they need an article: a smart cookie, a couch potato."),
    ("the apple of one's eye là dạng cố định: eye luôn số ít, one's đổi theo người.", "the apple of one's eye is a fixed form: eye is always singular, and one's changes with the person."),
]

LESSONS = {
    INTRO: {
        "title": "Start here · How to learn idioms on your own",
        "description": "Who this course is for, what an idiom is, how to study a lesson in 20 minutes, and the road ahead.",
        "html": {"ea79f562": INTRO_BODY, "f7f06ebb": INTRO_SUMMARY},
    },
    LESSON1: {
        "title": "Lesson 1 · Food — Words that describe people",
        "description": "This lesson uses food to describe people: a cookie, a piece of cheese, an apple, a potato. Before you read on, try to guess what kind of person each phrase means.",
        "html": {"8cf158bc": LESSON1_HEAD, "c9eee9ca": LESSON1_BODY, "3d209eb3": LESSON1_SUMMARY},
        "videos": {"e5f40920": {"url": "{{video:intro}}", "posterUrl": "{{poster:intro}}", "transcriptUrl": "{{vtt:intro}}", "title": "Intro video: four food idioms", "captionLang": "en", "durationSec": 48}},
    },
}

# ---------------------------------------------------------------- bài luyện tập Bài 1 (sửa tại chỗ, không tạo quiz mới)
IDIOMS = {
    "smart": ("smart cookie", "a clever, quick-witted person."),
    "apple": ("the apple of one's eye", "a person or thing that someone loves and treasures above all others."),
    "cheese": ("big cheese", "an important or powerful person in a group or company."),
    "potato": ("couch potato", "a person who spends too much time sitting or lying down, usually watching TV."),
}


def answer(key, lead="Answer"):
    name, meaning = IDIOMS[key]
    return f"{lead}: “{name}” — {meaning}"


def situation(text, key):
    return {"prompt": f"Situation: “{text}” — which idiom fits best?", "explanation": answer(key)}


def picture(key):
    return {"prompt": "Look at the picture: which idiom fits it?", "explanation": answer(key)}


def gap(text, key):
    return {"prompt": f"Complete the idiom (one word; capital letters don't matter):\n{text}", "explanation": answer(key, "Full form")}


QUIZZES = {
    "aaa38d88-6583-40c3-b3c8-5b2882e2fc4f": {
        "title": "Practice · Lesson 1: Food",
        "questions": {
            "l01-match": {"prompt": "Match each idiom with its meaning.", "explanation": "Check each pair against the Quick review table in the lesson.", "options": dict(MEANINGS)},
            "l01-s1": situation("Everyone assumed the new intern would need weeks of training, but she worked out the whole filing system by lunchtime on her first day.", "smart"),
            "l01-s2": situation("Mr. Hale has four children, but everyone in town knows that his youngest daughter is the one he adores most.", "apple"),
            "l01-s3": situation("A manager whispered that the person in the grey suit makes the final decisions for the whole company.", "cheese"),
            "l01-s4": situation("After work, Ben lies on the sofa with a bag of chips and doesn't move until bedtime.", "potato"),
            "l01-p1": picture("cheese"),
            "l01-p2": picture("potato"),
            "l01-p3": picture("smart"),
            "l01-p4": picture("apple"),
            "l01-g1": gap("a smart ____", "smart"),
            "l01-g2": gap("the apple of one's ____", "apple"),
            "l01-g3": gap("a big ____", "cheese"),
            "l01-g4": gap("couch ____", "potato"),
        },
    },
}

MISCONCEPTIONS = [{
    "id": "b3368864-72e3-496d-a984-058578755508",
    "name": "Confused with another idiom on the same topic",
    "description": "Chose an idiom from the same topic with a different meaning: the picture was remembered, but the meaning was not checked.",
}]
