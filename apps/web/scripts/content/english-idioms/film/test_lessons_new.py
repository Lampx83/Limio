"""python3 -m unittest test_lessons_new (trong thư mục film). Phim của đề cương 6 thành ngữ: bài mới n mang mã bai{500+n}."""
import unittest

import soat
from lessons import FRAMES, LESSON_FILMS, keys
from series_cast import SERIES

LESSON_1 = ["make an appearance", "spread like wildfire", "keep one's ears open", "lend an ear", "beat around the bush", "spill the tea"]
# chữ lõi của thành ngữ: cảnh 2 nói nghĩa bằng lời thường nên không được có; cảnh 3, 4 phải dùng lại
CORE = ["appearance", "wildfire", "ears open", " ear", "bush", "spill"]


def films():
    return [f for f in LESSON_FILMS if f.startswith("bai501")]


class NewLessonOneTest(unittest.TestCase):
    def test_six_films_in_the_order_of_the_lesson(self):
        self.assertEqual(films(), [f"bai501{c}" for c in "abcdef"])
        self.assertEqual([LESSON_FILMS[f]["idiom"] for f in films()], LESSON_1)

    def test_each_film_opens_with_the_idiom_explains_it_plainly_then_uses_it_again(self):
        for film, core in zip(films(), CORE):
            lines = [s["en"] for s in LESSON_FILMS[film]["shots"]]
            self.assertEqual(len(lines), 4, film)
            self.assertIn(LESSON_FILMS[film]["hl"], lines[0], film)
            self.assertNotIn(core, " " + lines[1].lower(), film)
            for line in lines[2:]:
                self.assertIn(core, " " + line.lower(), film)
            for line in lines:
                self.assertLessEqual(len(line.split()), 12, f"{film}: «{line}» không kịp nói trong clip 8 giây")

    def test_cast_comes_from_the_series_and_never_more_than_three_pictures(self):
        known = {c["id"] for c in SERIES}
        for film in films():
            for part, shot in zip(FRAMES, LESSON_FILMS[film]["shots"]):
                self.assertEqual(set(shot["who"]) - known, set(), f"{film}-{part}")
                self.assertLessEqual(len(shot["who"]) + bool(shot["ref"]), 3, f"{film}-{part}")
                self.assertTrue(shot["who"] or shot["ref"], f"{film}-{part}")
                self.assertRegex(shot["img"], r"exactly (one|two|three) ", f"{film}-{part}")

    def test_every_frame_has_an_expected_headcount_and_is_checked(self):
        wanted = {f"{film}-{part}" for film in films() for part in FRAMES}
        self.assertEqual(wanted - set(soat.EXPECT), set())
        self.assertTrue(all(soat.checkable(k) for k in wanted))

    def test_a_six_idiom_lesson_is_ready_only_with_all_forty_eight_pieces(self):
        self.assertEqual(len(soat.lesson_keys(501)), 48)
        self.assertEqual(len(soat.lesson_keys(2)), 32)
        self.assertEqual(sorted(soat.lesson_keys(501)), sorted(keys("bai501") + keys("bai501", clips=True)))
        state = {k: {"md5": "m", "ok": True} for k in soat.lesson_keys(501)[:-8]}
        self.assertFalse(soat.ready(501, state, lambda k: "m"))


if __name__ == "__main__":
    unittest.main()
