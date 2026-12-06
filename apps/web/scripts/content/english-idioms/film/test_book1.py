"""python3 -m unittest test_book1 (trong thư mục film). Book 1 (khoá đã xếp bài dễ lên trước): Lesson n mang mã bai{600+n}, phim a–f."""
import unittest

import soat
from lessons import FRAMES, LESSON_FILMS, keys
from series_cast import SERIES

# (thành ngữ đúng như tiêu đề mục trong bài, chữ lõi: cảnh 2 nói nghĩa bằng lời thường nên không được có; cảnh 3, 4 phải dùng lại)
BOOK = {
    601: [("practice makes perfect", "practice"), ("lend a hand", "hand"), ("couch potato", "potato"), ("take it easy", "easy"),
          ("a piece of cake", "piece of cake"), ("get a move on", "move on")],
    602: [("easier said than done", "said"), ("hit the nail on the head", "nail"), ("get the picture", "picture"),
          ("don't judge a book by its cover", "cover"), ("miss the point", "point"), ("learn by heart", "heart")],
    603: [("love at first sight", "first sight"), ("break the ice", " ice"), ("break someone's heart", "heart"),
          ("long time no see", "long time no see"), ("fall in love", "love"), ("none of someone's business", "business")],
    604: [("don't get your hopes up", "hopes"), ("wait and see", "wait and see"), ("sleep on it", "sleep on"),
          ("plan of action", "plan of action"), ("go with the flow", "flow"), ("make up one's mind", "mind")],
    605: [("scared to death", "scared to death"), ("green with envy", "envy"), ("peace of mind", "peace of mind"),
          ("the last straw", "last straw"), ("don't cry over spilled milk", "spilled milk"), ("lose one's temper", "temper")],
}
REUSED = "bai601c"      # couch potato: dùng lại nguyên phim đã duyệt bai001d


def films(code):
    return [f for f in LESSON_FILMS if f.startswith(f"bai{code}")]


class BookOneTest(unittest.TestCase):
    def test_six_films_per_lesson_in_the_order_of_the_lesson(self):
        for code, wanted in BOOK.items():
            self.assertEqual(films(code), [f"bai{code}{c}" for c in "abcdef"], code)
            self.assertEqual([LESSON_FILMS[f]["idiom"] for f in films(code)], [w[0] for w in wanted], code)

    def test_each_film_opens_with_the_idiom_explains_it_plainly_then_uses_it_again(self):
        for code, wanted in BOOK.items():
            for film, (_, core) in zip(films(code), wanted):
                lines = [s["en"] for s in LESSON_FILMS[film]["shots"]]
                self.assertEqual(len(lines), 4, film)
                self.assertIn(LESSON_FILMS[film]["hl"], lines[0], film)
                self.assertNotIn(core, " " + lines[1].lower(), film)
                for line in lines[2:]:
                    self.assertIn(core, " " + line.lower(), film)
                for line in lines:
                    self.assertLessEqual(len(line.split()), 12, f"{film}: «{line}» không kịp nói trong clip 8 giây")
                self.assertTrue(LESSON_FILMS[film]["sense_en"] and LESSON_FILMS[film]["ask_en"], film)

    def test_cast_comes_from_the_series_and_frames_say_how_many_are_in_them(self):
        known = {c["id"] for c in SERIES}
        for code in BOOK:
            for film in films(code):
                if film == REUSED: continue
                for part, shot in zip(FRAMES, LESSON_FILMS[film]["shots"]):
                    self.assertEqual(set(shot["who"]) - known, set(), f"{film}-{part}")
                    self.assertLessEqual(len(shot["who"]) + bool(shot["ref"]), 3, f"{film}-{part}")
                    self.assertTrue(shot["who"] or shot["ref"], f"{film}-{part}")
                    self.assertRegex(shot["img"], r"exactly (one|two|three) ", f"{film}-{part}")

    def test_couch_potato_reuses_the_approved_film(self):
        self.assertEqual(LESSON_FILMS[REUSED]["shots"], LESSON_FILMS["bai001d"]["shots"])

    def test_every_frame_has_an_expected_headcount_and_is_checked(self):
        for code in BOOK:
            wanted = {f"{film}-{part}" for film in films(code) for part in FRAMES}
            self.assertEqual(wanted - set(soat.EXPECT), set())
            self.assertEqual(len(soat.lesson_keys(code)), 48)
            self.assertEqual(sorted(soat.lesson_keys(code)), sorted(keys(f"bai{code}") + keys(f"bai{code}", clips=True)))


if __name__ == "__main__":
    unittest.main()
