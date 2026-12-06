"""python3 -m unittest test_auto_book (trong thư mục book)"""
import unittest

import auto_book as a


class AutoBookTest(unittest.TestCase):
    def test_a_lesson_counts_only_when_assembled_and_every_video_is_on_disk(self):
        state = {"602": {"files": {"x": {}}}, "603": {"files": {}}, "604": {"files": {"x": {}}}}
        have = lambda path: "l602" in path or "l603" in path          # 604 thiếu tệp trên đĩa, 603 chưa ráp
        self.assertEqual(a.built_lessons(state, have), [602])
        self.assertEqual(a.built_lessons(None, have), [])

    def test_sources_name_six_films_and_the_intro(self):
        got = a.sources(601)
        self.assertEqual(list(got), ["bai601a", "bai601b", "bai601c", "bai601d", "bai601e", "bai601f", "intro601"])
        self.assertTrue(got["intro601"].endswith("gioithieu-l601en-01.mp4"))
        self.assertTrue(got["bai601c"].endswith("l601/rosie-bai601c.mp4"))

    def test_next_number_follows_the_highest_existing_build(self):
        self.assertEqual(a.next_number(["b1-9", "b1-11", "b501-3", "lat1", "b1-x"]), 12)
        self.assertEqual(a.next_number([]), 1)


if __name__ == "__main__":
    unittest.main()
