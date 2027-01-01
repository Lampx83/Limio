"""Chạy: python3 -m unittest test_loi (trong thư mục film). Số liệu mốc giờ lấy từ clip Bài 1 do Whisper nghe được (04/12/2026)."""
import unittest

from loi import shot_line, window


def words(*items):
    return [(w, a, b) for w, a, b in items]


class WindowTest(unittest.TestCase):
    def test_stray_word_after_the_line_is_muted_and_excluded(self):
        heard = words(("Look!", 1.34, 1.94), ("Biscuit", 2.58, 3.18), ("is", 3.18, 3.30), ("a", 3.30, 3.42),
                      ("smart", 3.42, 3.72), ("cookie", 3.72, 4.02), ("too!", 4.02, 4.42), ("Clear!", 4.70, 5.24))
        w = window(heard, "Look! Biscuit is a smart cookie too!")
        self.assertEqual((w.start, w.end), (1.34, 4.42))
        self.assertEqual(w.mute, [(4.58, 5.49)])
        self.assertTrue(w.ok)

    def test_mute_never_reaches_back_into_the_line(self):
        heard = words(("big", 3.04, 3.34), ("cheese", 3.34, 3.76), ("now!", 3.76, 4.10), ("Clear!", 4.14, 4.50))
        w = window(heard, "big cheese now!")
        self.assertEqual(w.mute[0][0], 4.13)

    def test_spelling_variants_still_match(self):
        heard = words(("Miss", 2.34, 2.6), ("Harper", 2.6, 3.0), ("is", 3.0, 3.1), ("here.", 5.0, 5.48))
        w = window(heard, "Ms. Harper is here.")
        self.assertEqual((w.start, w.end, w.mute, w.ok), (2.34, 5.48, [], True))

    def test_when_the_last_word_is_not_heard_nothing_is_muted(self):
        heard = words(("What", 1.0, 1.3), ("a", 1.3, 1.4), ("smart", 1.4, 1.8), ("rookie", 1.8, 2.4))
        w = window(heard, "What a smart cookie")
        self.assertEqual((w.start, w.end, w.mute, w.ok), (1.0, 2.4, [], False))

    def test_digits_heard_for_number_words(self):
        heard = words(("A", 1.0, 1.1), ("5", 1.1, 1.4), ("o'clock", 1.4, 1.8), ("shadow", 1.8, 2.3), ("at", 2.3, 2.4), ("8!", 2.4, 2.9))
        self.assertTrue(window(heard, "A five o'clock shadow at eight!").ok)

    def test_the_line_of_a_clip_is_looked_up_from_its_key(self):
        self.assertEqual(shot_line("bai002a-c1"), "Farmer Joe, why does your cart have a fifth wheel?")

    def test_silent_clip_is_reported(self):
        w = window([], "Hello there")
        self.assertFalse(w.ok)


class NoiThuaTruocCau(unittest.TestCase):
    """28/12/2026: máy quay đọc luôn lời dặn («about two seconds…») bằng miệng nhân vật khác trước câu thoại; bước soát cũ chỉ kiểm có đủ câu."""
    BABBLE = words(("Orm's", 0.3, 0.8), ("about", 0.8, 1.2), ("two", 1.2, 1.5), ("seconds.", 1.5, 2.1),
                   ("You", 6.86, 7.1), ("know,", 7.1, 7.6), ("love", 8.0, 8.4), ("is", 8.4, 8.6), ("blind.", 8.6, 9.44))

    def test_words_before_the_line_are_counted_and_muted(self):
        w = window(self.BABBLE, "You know, love is blind.")
        self.assertEqual((w.ok, w.lead, w.start, w.end, w.mute), (True, 4, 6.86, 9.44, [(0.2, 2.2)]))

    def test_a_script_word_inside_the_babble_does_not_start_the_line(self):
        w = window(words(("You", 0.3, 0.5)) + self.BABBLE, "You know, love is blind.")
        self.assertEqual((w.lead, w.start), (5, 6.86))

    def test_the_mute_never_touches_the_line(self):
        close = [(x, a, b) if a < 6 else (x, a - 4.7, b - 4.7) for x, a, b in self.BABBLE]
        self.assertEqual(window(close, "You know, love is blind.").mute, [(0.2, 2.13)])

    def test_a_first_word_stretched_back_over_leftover_babble_starts_late(self):
        """bai616b-c2: máy nghe ghi «It» dài 1,84 giây, đè lên một chữ thừa «Good.»; tắt tiếng phải tới sát chữ thật."""
        heard = words(("about", 2.02, 2.66), ("two", 2.66, 2.84), ("seconds", 2.84, 3.24), ("It", 5.36, 7.2), ("looks", 7.2, 8.54), ("perfect.", 8.54, 9.04))
        w = window(heard, "It looks perfect.")
        self.assertEqual((w.start, w.mute), (6.4, [(1.92, 6.37)]))

    def test_a_stretched_first_word_without_babble_is_not_muted(self):
        w = window(words(("That", 0.0, 1.3), ("helmet", 1.3, 1.78)), "That helmet")
        self.assertEqual((w.start, w.mute), (0.5, []))

    def test_a_word_or_two_is_left_alone(self):
        w = window(words(("Oh", 0.3, 0.6)) + self.BABBLE[4:], "You know, love is blind.")
        self.assertEqual((w.lead, w.mute), (1, []))


class ChuZs(unittest.TestCase):
    """bai620a «catch some Zs»: máy nghe ghi «Z's», bộ so chữ coi là khác nên 11 clip tốt bị loại (25/12/2026)."""

    def test_the_apostrophe_in_zs_does_not_make_the_line_wrong(self):
        for heard in ("Z's.", "Zs", "Z's!"):
            words = [("We", 1.0, 1.2), ("should", 1.2, 1.5), ("catch", 1.5, 1.8), ("some", 1.8, 2.0), (heard, 2.0, 2.4)]
            self.assertTrue(window(words, "We should catch some Zs.").ok, heard)

    def test_another_last_word_is_still_wrong(self):
        words = [("We", 1.0, 1.2), ("should", 1.2, 1.5), ("catch", 1.5, 1.8), ("some", 1.8, 2.0), ("bees", 2.0, 2.4)]
        self.assertFalse(window(words, "We should catch some Zs.").ok)


class GachNoiVaKhoangTrang(unittest.TestCase):
    """bai658d-c3 01/01/2027: máy nghe tách «bright-eyed» thành «bright» và «-eyed», bộ so coi là thiếu chữ nên bốn bản tốt đều bị loại."""
    LINE = "I am bright-eyed and bushy-tailed!"

    def test_a_hyphenated_word_heard_in_two_pieces_matches(self):
        w = window(words(("I", 2.0, 2.2), ("am", 2.2, 2.4), ("bright", 2.4, 2.8), ("-eyed", 2.8, 3.1), ("and", 3.1, 3.3), ("bushy", 3.3, 3.7), ("-tailed!", 3.7, 4.2)), self.LINE)
        self.assertEqual((w.ok, w.start, w.end, w.mute), (True, 2.0, 4.2, []))

    def test_a_word_split_by_the_listener_matches(self):
        w = window(words(("A", 1.0, 1.1), ("friend", 1.1, 1.5), ("in", 1.5, 1.7), ("deed", 1.7, 2.1)), "A friend indeed.")
        self.assertEqual((w.ok, w.end), (True, 2.1))

    def test_two_script_words_heard_as_one_match(self):
        w = window(words(("Do", 1.0, 1.2), ("not", 1.2, 1.4), ("throwaway", 1.4, 2.2)), "Do not throw away!")
        self.assertEqual((w.ok, w.end), (True, 2.2))

    def test_a_different_word_is_still_caught(self):
        w = window(words(("I", 2.0, 2.2), ("am", 2.2, 2.4), ("bright", 2.4, 2.8), ("and", 3.1, 3.3), ("bushy", 3.3, 3.7)), self.LINE)
        self.assertFalse(w.ok)

    def test_stray_words_after_the_line_are_still_muted(self):
        w = window(words(("bushy", 3.3, 3.7), ("-tailed!", 3.7, 4.2), ("Clear!", 5.0, 5.4)), "bushy-tailed!")
        self.assertEqual((w.ok, w.end, w.mute), (True, 4.2, [(4.88, 5.65)]))


if __name__ == "__main__":
    unittest.main()
