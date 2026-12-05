"""python3 -m unittest test_report"""
import unittest

from report import compose, finished

BASE = {"now": "10:00 05/12", "swapped": True, "attach": {"ảnh": 700, "audio": 990, "lỗi": 0}, "generated": 640, "stale_hours": 0, "disk_free_gb": 69, "notes": "", "complete": False}


class ReportTest(unittest.TestCase):
    def test_counts_of_the_new_syllabus(self):
        subject, text = compose(BASE)
        self.assertIn("10:00 05/12", subject)
        self.assertIn("đang chạy trên khoá", text)
        self.assertIn("700/996", text)
        self.assertIn("990/996", text)
        self.assertIn("640/996", text)
        self.assertNotIn("CẦN XEM", subject)

    def test_hidden_import_is_said(self):
        self.assertIn("đã nhập, còn ẩn", compose(dict(BASE, swapped=False))[1])

    def test_attach_errors_a_stalled_loop_and_a_full_disk_are_flagged(self):
        for change in ({"attach": {"ảnh": 700, "audio": 990, "lỗi": 3}}, {"stale_hours": 5}, {"disk_free_gb": 5}):
            self.assertIn("CẦN XEM", compose(dict(BASE, **change))[0], change)

    def test_missing_source_says_unknown_instead_of_inventing(self):
        _, text = compose(dict(BASE, attach=None, generated=None, swapped=None))
        self.assertEqual(text.count("chưa đọc được"), 3)

    def test_standing_notes_are_included(self):
        self.assertIn("Video giải thích cho bài mới chưa làm", compose(dict(BASE, notes="Video giải thích cho bài mới chưa làm."))[1])

    def test_finished_only_when_media_is_full_and_the_course_is_marked_complete(self):
        full = dict(BASE, attach={"ảnh": 996, "audio": 996, "lỗi": 0}, complete=True)
        self.assertTrue(finished(full))
        self.assertFalse(finished(dict(full, complete=False)))
        self.assertFalse(finished(dict(full, attach={"ảnh": 995, "audio": 996, "lỗi": 0})))
        self.assertFalse(finished(dict(full, attach=None)))

    def test_newly_completed_lessons_are_announced_once_with_links(self):
        full = [{"n": n, "id": f"id{n}", "title": f"Lesson {n} · T{n}"} for n in range(1, 14)]
        subject, text = compose(dict(BASE, attach={**BASE["attach"], "đủ": full}, told=[1]))
        self.assertIn("thêm 12 bài hoàn chỉnh", subject)
        self.assertIn("13/166", text)
        self.assertIn("Lesson 2 · T2\nhttps://limio.vn/learn/english-idioms/lessons/id2", text)
        self.assertNotIn("lessons/id1\n", text)
        self.assertNotIn("lessons/id13", text)
        self.assertIn("và thêm bài 12, 13", text)
        subject, text = compose(dict(BASE, attach={**BASE["attach"], "đủ": full}, told=list(range(1, 14))))
        self.assertIn("tiến độ", subject)
        self.assertNotIn("Mới xong", text)

    def test_an_old_summary_without_the_list_says_nothing_about_full_lessons(self):
        self.assertNotIn("hoàn chỉnh", compose(BASE)[1])


if __name__ == "__main__":
    unittest.main()
