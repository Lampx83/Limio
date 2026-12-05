"""python3 -m unittest test_report"""
import unittest

from report import compose, finished

BASE = {"now": "10:00 05/12", "english": {"total": 313, "applied_left": 40, "waiting": ["Lesson A: còn 3 đoạn chưa dịch"], "errors": []},
        "images": {"done": 700, "total": 996}, "videos_vi": 245, "films": {"done": 41, "queued": 73, "running": 1, "failed": 2}, "disk_free_gb": 69, "stale_hours": 0}


class ReportTest(unittest.TestCase):
    def test_counts_and_percent(self):
        subject, text = compose(BASE)
        self.assertIn("10:00 05/12", subject)
        self.assertIn("273/313", text)
        self.assertIn("700/996", text)
        self.assertIn("xong 41, đang chạy 1, chờ 73, hỏng 2", text)
        self.assertIn("245 video giải thích còn nói tiếng Việt", text)

    def test_standing_notes_are_included(self):
        self.assertIn("Phim từ Bài 4 chưa tự chạy", compose(dict(BASE, notes="Phim từ Bài 4 chưa tự chạy."))[1])

    def test_waiting_and_errors_are_listed_but_short(self):
        s = dict(BASE, english=dict(BASE["english"], errors=[f"bài {i}: lỗi" for i in range(30)]))
        _, text = compose(s)
        self.assertIn("còn 3 đoạn chưa dịch", text)
        self.assertIn("bài 0: lỗi", text)
        self.assertNotIn("bài 20: lỗi", text)
        self.assertIn("và 25 mục nữa", text)

    def test_stalled_publisher_is_flagged_in_subject(self):
        subject, text = compose(dict(BASE, stale_hours=5))
        self.assertIn("CẦN XEM", subject)
        self.assertIn("5 giờ", text)

    def test_missing_source_says_unknown_instead_of_inventing(self):
        _, text = compose(dict(BASE, films=None, english=None))
        self.assertIn("Phim nhà Rosie: chưa đọc được", text)
        self.assertIn("Bản tiếng Anh: chưa đọc được", text)

    def test_english_lesson_videos_and_pieces_needing_a_look(self):
        subject, text = compose(dict(BASE, video_lessons=[3, 2], film_notes=["CẦN XEM · bai002d-den: chữ số: thấy [6, 8]"]))
        self.assertIn("Video bài đã thay sang tiếng Anh (tự động): Bài 2, 3.", text)
        self.assertIn("bai002d-den", text)
        self.assertIn("CẦN XEM", subject)

    def test_finished_only_when_everything_is_done(self):
        done = dict(BASE, english=dict(BASE["english"], applied_left=0, waiting=[]), images={"done": 996, "total": 996}, videos_vi=0,
                    films={"done": 900, "queued": 0, "running": 0, "failed": 0}, films_complete=True)
        self.assertTrue(finished(done))
        self.assertFalse(finished(BASE))
        self.assertFalse(finished(dict(done, films_complete=False)))
        self.assertFalse(finished(dict(done, english=None)))


if __name__ == "__main__":
    unittest.main()
