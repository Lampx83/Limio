"""python3 -m unittest test_auto_book (trong thư mục book)"""
import datetime
import tempfile
import os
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

    def test_next_number_follows_the_last_successful_build(self):
        # lượt lỗi để lại b1-12, b1-13 dở dang: không đẩy số lên, dựng lại đúng số sau bản thành công
        self.assertEqual(a.next_number(["b1-9", "b1-11", "b1-12", "b1-13"], 11), 12)
        # mất latest.json thì theo bản lớn nhất trên đĩa
        self.assertEqual(a.next_number(["b1-9", "b1-11", "b501-3", "lat1", "b1-x"]), 12)
        self.assertEqual(a.next_number([]), 1)

    def test_stale_keeps_the_newest_builds_on_the_root_disk(self):
        names = ["b1-69", "b1-70", "b1-71", "b1-72", "auto-b70", "auto-b69.dang-do-1", "b-auto-68", "b-auto-72", "assets30", "b501-3", "song"]
        self.assertEqual(a.stale(names, 3, 72), ["auto-b69.dang-do-1", "b-auto-68", "b1-69"])


import auto_book  # noqa: E402


def at(day, hour, minute=0):
    """Mốc giờ Việt Nam trong tháng 12/2026."""
    return datetime.datetime(2026, 12, day, hour, minute, tzinfo=datetime.timezone(datetime.timedelta(hours=7))).timestamp()


class Pace(unittest.TestCase):
    def test_chi_dung_ban_dem(self):
        # thầy 11/12/2026: «sách lật thì mỗi ngày 1 lần và làm ban đêm»
        self.assertFalse(auto_book.due(None, at(11, 14)))
        self.assertFalse(auto_book.due(None, at(12, 0, 59)))
        self.assertTrue(auto_book.due(None, at(12, 1)))
        self.assertTrue(auto_book.due(None, at(12, 4, 59)))
        self.assertFalse(auto_book.due(None, at(12, 5)))

    def test_moi_dem_mot_ban(self):
        self.assertTrue(auto_book.due({"builtAt": at(11, 11)}, at(12, 1)))      # bản dựng tay ban ngày không tính cho đêm nay
        self.assertFalse(auto_book.due({"builtAt": at(12, 1, 20)}, at(12, 4)))
        self.assertTrue(auto_book.due({"builtAt": at(12, 1, 20)}, at(13, 1)))

    def test_extras_change_when_a_song_arrives(self):
        with tempfile.TemporaryDirectory() as home:
            before = auto_book.extras(home)
            os.makedirs(os.path.join(home, "song", "out", "studio"))
            with open(os.path.join(home, "song", "out", "studio", "song1-studio.json"), "w") as f:
                f.write("{}")
            self.assertNotEqual(before, auto_book.extras(home))


if __name__ == "__main__":
    unittest.main()
