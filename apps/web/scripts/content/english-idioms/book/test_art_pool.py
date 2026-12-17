import unittest
import art_pool as p

NAMES = ["openbook", "lantern", "watch"]
POOL = [f"l{n:03d}-{i}" for n in range(1, 40) for i in range(1, 5)]
BASE = {"l001-1", "l002-2"}


class Pick(unittest.TestCase):
    def test_every_name_gets_the_requested_number_of_variants(self):
        got = p.pick_variants(POOL, NAMES, 6, BASE)
        self.assertEqual({n: len(v) for n, v in got.items()}, {n: 6 for n in NAMES})

    def test_no_picture_is_used_twice_and_base_pictures_are_left_out(self):
        got = p.pick_variants(POOL, NAMES, 6, BASE)
        used = [s for v in got.values() for s in v]
        self.assertEqual(len(used), len(set(used)))
        self.assertFalse(set(used) & BASE)

    def test_the_choice_is_the_same_on_every_run(self):
        self.assertEqual(p.pick_variants(POOL, NAMES, 6, BASE), p.pick_variants(list(reversed(POOL)), NAMES, 6, BASE))

    def test_too_small_a_pool_is_an_error_not_a_silent_repeat(self):
        with self.assertRaises(ValueError):
            p.pick_variants(POOL[:10], NAMES, 6, BASE)


class Urls(unittest.TestCase):
    ROWS = ["Lesson 6 · Shopping|/api/lesson-media/images/x-1-aaa.webp", "Lesson 12 · Nations|/api/lesson-media/images/x-2-bbb.webp",
            "Lesson 3 · Ties|/api/lesson-media/images/x-3-ccc.webp", "Lesson 12 · Nations|/api/lesson-media/images/x-2-bbb.webp", "Lesson 7 · Odd|/other/path.webp"]

    def test_only_lesson_pictures_from_lesson_six_on_and_each_once(self):
        self.assertEqual(p.parse_urls(self.ROWS), {"x-1-aaa": "/api/lesson-media/images/x-1-aaa.webp", "x-2-bbb": "/api/lesson-media/images/x-2-bbb.webp"})


class PerBook(unittest.TestCase):
    """17/12/2026: mỗi Book bốc bộ tranh làm biến thể riêng của mình, không lấy tranh của chính các bài trong Book đó (thầy: «gấp 10 số ảnh dùng chung», «không lặp ảnh trong cùng sách»)."""
    ROWS = {f"x{n:03d}-{i}": (n, f"/api/lesson-media/images/x{n:03d}-{i}.webp") for n in range(6, 60) for i in range(1, 7)}
    NAMES = ["openbook", "lantern", "watch"]

    def test_pictures_of_the_books_own_lessons_are_never_picked(self):
        got = p.pick_for_book(2, self.ROWS, self.NAMES, 6, own={6, 7, 8, 9, 10}, have=set(self.ROWS))
        used = {s for v in got.values() for s in v}
        self.assertFalse({s for s in used if self.ROWS[s][0] in {6, 7, 8, 9, 10}})
        self.assertEqual(len(used), 18)

    def test_different_books_get_different_sets_and_the_same_book_the_same_set(self):
        a = p.pick_for_book(2, self.ROWS, self.NAMES, 6, own={6}, have=set(self.ROWS))
        self.assertEqual(a, p.pick_for_book(2, self.ROWS, self.NAMES, 6, own={6}, have=set(self.ROWS)))
        self.assertNotEqual(a, p.pick_for_book(3, self.ROWS, self.NAMES, 6, own={6}, have=set(self.ROWS)))

    def test_pictures_not_in_the_local_cache_are_skipped(self):
        have = {s for s in self.ROWS if s.endswith("-1")}
        got = p.pick_for_book(2, self.ROWS, self.NAMES, 6, own=set(), have=have)
        self.assertTrue(all(s in have for v in got.values() for s in v))

    def test_a_pool_that_is_too_small_is_an_error(self):
        with self.assertRaises(ValueError):
            p.pick_for_book(2, self.ROWS, self.NAMES, 6, own=set(range(6, 60)), have=set(self.ROWS))

    def test_rows_keep_the_lesson_number_of_each_picture(self):
        rows = p.parse_rows(["Lesson 6 · Shopping|/api/lesson-media/images/x-1-aaa.webp", "Lesson 3 · Ties|/api/lesson-media/images/x-3-ccc.webp", "Lesson 12 · N|/api/lesson-media/images/x-1-aaa.webp"])
        self.assertEqual(rows, {"x-1-aaa": (6, "/api/lesson-media/images/x-1-aaa.webp")})


if __name__ == "__main__":
    unittest.main()
