"""Chạy: python3 -m unittest test_book_fix (trong thư mục film). Mỗi câu hỏng là lỗi thật của 45 kịch bản bị bỏ lại ngày 10/12/2026."""
import unittest

import book_fix as x
import book_rules as r
import book_gen
import viet_lai


class NotWronged(unittest.TestCase):
    """Câu người bản ngữ nói được thì không bị coi là thiếu thành ngữ."""

    def whole(self, idiom, line):
        return [p for p in r.line_problems(["a b", "c d", line, line + " Yes."], ("rosie",) * 4, idiom) if "use the whole idiom" in p]

    def test_chia_dong_tu_va_so_nhieu(self):
        self.assertEqual(self.whole("cry one's eyes out", "She cried her eyes out."), [])
        self.assertEqual(self.whole("fight for one's life", "They fought for their lives."), [])

    def test_it_is_doi_thanh_that_is(self):
        self.assertEqual(self.whole("it's all Greek to me", "That's all Greek to me."), [])


class Span(unittest.TestCase):
    def test_lay_dung_doan_thanh_ngu_trong_cau(self):
        self.assertEqual(x.span_of("cat got your tongue", "Has the cat got your tongue today?"), "cat got your tongue")
        self.assertEqual(x.span_of("turn the screw", "Dad, stop turning the screw!"), "turning the screw")

    def test_cau_khong_co_thanh_ngu(self):
        self.assertIsNone(x.span_of("turn the screw", "I like this soup."))


class Quotes(unittest.TestCase):
    def test_bo_loi_noi_trong_ngoac(self):
        self.assertEqual(x.strip_quotes('{A} shouts "Oh no!" and waves'), "{A} shouts and waves")

    def test_ten_do_vat_chi_bo_dau_ngoac(self):
        self.assertEqual(x.strip_quotes("{A} holds a 'treasure' box"), "{A} holds a treasure box")

    def test_dau_so_huu_giu_nguyen(self):
        self.assertEqual(x.strip_quotes("{A} takes {B}'s hat, it isn't hers"), "{A} takes {B}'s hat, it isn't hers")


class Target(unittest.TestCase):
    LINES = ["Same words.", "Other words.", "Home is here.", "Home is here."]

    def test_cho_can_sua(self):
        self.assertEqual(x.target("cảnh 4: câu thoại phải 2–10 từ (đang 11)", self.LINES), (3, "line"))
        self.assertEqual(x.target("line 3: use the whole idiom «x» naturally", self.LINES), (2, "line"))
        self.assertEqual(x.target("cảnh 2 before: từ cấm ['clock'] (…)", self.LINES), (1, "before"))
        self.assertEqual(x.target("cảnh 1 action: not suitable for children (pistol); use a harmless picture", self.LINES), (0, "action"))
        self.assertEqual(x.target("two scenes say the same sentence; the four lines must all be different", self.LINES), (3, "line"))

    def test_loi_khong_gan_voi_o_nao(self):
        self.assertIsNone(x.target("pair phải là hai id khác nhau", self.LINES))


class Fix(unittest.TestCase):
    def test_chi_thay_o_bi_loi_va_chon_phuong_an_qua_luat(self):
        film = {"hl": "x", "shots": [{"line": "one"}, {"line": "two"}, {"line": "three"}, {"line": "this line is far too long"}]}
        rules = lambda o: ["cảnh 4: câu thoại phải 2–3 từ (đang 6)"] if len(o["shots"][3]["line"].split()) > 3 else []
        asked = []

        def chat(prompt, **kw):
            asked.append(prompt)
            return "1. still much too long here\n2. «short one»\n"
        got, bad = x.fix(chat, film, "take a break", "rest", rules)
        self.assertEqual((bad, got["shots"][3]["line"], got["shots"][2]["line"]), ([], "short one", "three"))
        self.assertEqual(len(asked), 1)

    def test_khong_sua_duoc_thi_tra_lai_loi(self):
        film = {"shots": [{"line": "a"}, {"line": "b"}, {"line": "c"}, {"line": "d"}]}
        got, bad = x.fix(lambda p, **kw: "no good", film, "i", "m", lambda o: ["cảnh 4: câu thoại phải 2–3 từ (đang 1)"])
        self.assertEqual(len(bad), 1)
        self.assertEqual(got["shots"][3]["line"], "d")


class Reason(unittest.TestCase):
    def test_gom_ly_do_bang_tieng_viet(self):
        failed = {"a": ["cảnh 4: câu thoại phải 2–8 từ (đang 9)"], "b": ["cảnh 1: câu thoại phải 2–8 từ (đang 9)"],
                  "c": ["two scenes say the same sentence; …"]}
        self.assertEqual(x.summary(failed), "3 kịch bản chưa đạt: câu thoại dài quá số từ cho phép (2), hai cảnh nói trùng một câu (1)")

    def test_khong_con_gi(self):
        self.assertEqual(x.summary({}), "")


class Spoken(unittest.TestCase):
    """10/12: «act one's age» trượt mãi vì Qwen để nguyên one's trong câu nói. Chữ này máy tự đổi được."""

    def test_the_placeholder_in_a_spoken_line_becomes_a_real_word(self):
        film = {"hl": "act one's age", "core": "age", "shots": [{"line": "Leo, act one's age!"}, {"line": "He should control oneself."},
                                                              {"line": "That is someone’s hat."}]}
        got = book_gen.repair(film, ["leo"], "act one's age")
        self.assertEqual([s["line"] for s in got["shots"]], ["Leo, act your age!", "He should control yourself.", "That is your hat."])
        self.assertEqual(got["hl"].lower(), "act your age")


class Similar(unittest.TestCase):
    def test_an_idiom_with_only_short_words_besides_ones_is_not_rejected(self):
        film = {"hl": "act your age", "core": "age", "shots": [{}, {}, {}, {}]}
        self.assertNotIn("hl không giống thành ngữ gốc", book_gen.validate_film(film, ["leo"], "act one's age"))


class Loop(unittest.TestCase):
    """Máy viết không bỏ cuộc: lặp đến khi không còn kịch bản trượt."""

    BAD = {"a": ["cảnh 4: câu thoại phải 2–8 từ (đang 9)"]}

    def run_with(self, results):
        rounds, naps, said, tallies = [], [], [], iter(results)
        viet_lai.write_until_done([2], lambda which: rounds.append(1), lambda which: next(tallies), naps.append, said.append)
        return len(rounds), naps, said

    def test_nhieu_vong_khong_tien_van_viet_tiep_va_nghi_lau_dan(self):
        rounds, naps, said = self.run_with([(29, self.BAD)] * 30 + [(30, {})])
        self.assertEqual((rounds, said[-1]), (30, ""))
        self.assertEqual((naps[0], naps[1], max(naps)), (60, 120, viet_lai.LONGEST_NAP))

    def test_dang_viet_lai_thi_noi_vi_sao(self):
        _, _, said = self.run_with([(28, self.BAD), (29, self.BAD), (30, {})])
        self.assertIn("câu thoại dài quá số từ cho phép (1)", said[0])


if __name__ == "__main__":
    unittest.main()
