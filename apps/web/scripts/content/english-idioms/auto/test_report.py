"""python3 -m unittest test_report"""
import json
import os
import tempfile
import unittest

from report import collect, compose, finished

BASE = {"now": "10:00 05/12", "swapped": True, "attach": {"ảnh": 700, "audio": 990, "lỗi": 0}, "generated": 640, "stale_hours": 0, "disk_free_gb": 69, "notes": "", "complete": False}


NOW = 1_800_000_000
FRESH = {"updatedAt": NOW - 600, "stages": [{"name": "Khung phim Book 1", "done": 23, "total": 30, "note": ""},
                                           {"name": "Clip", "done": 82, "total": 120, "note": "GPU chia lượt"}], "blockers": []}


class TwoPartReportTest(unittest.TestCase):
    def test_both_parts_appear_with_counts_and_percentages(self):
        subject, text = compose(dict(BASE, now_epoch=NOW, en_film=FRESH, vi=dict(FRESH, stages=[{"name": "Thành ngữ Book 1", "done": 5, "total": 30, "note": ""}])))
        self.assertIn("ENGLISH IDIOMS", text)
        self.assertIn("VIETNAMESE IDIOMS", text)
        self.assertIn("- Khung phim Book 1: 23/30 (77%)", text)
        self.assertIn("- Clip: 82/120 (68%) — GPU chia lượt", text)
        self.assertIn("- Thành ngữ Book 1: 5/30 (17%)", text)
        self.assertIn("English + Vietnamese", subject)
        self.assertNotIn("CẦN XEM", subject)

    def test_a_missing_part_says_not_received_and_is_not_guessed(self):
        subject, text = compose(dict(BASE, now_epoch=NOW, en_film=FRESH, vi=None))
        self.assertIn("Chưa nhận được trạng thái từ luồng vi-run", text)
        self.assertNotIn("CẦN XEM", subject)

    def test_a_stale_part_raises_the_flag_but_a_listed_blocker_only_informs(self):
        old = dict(FRESH, updatedAt=NOW - 9 * 3600)
        self.assertIn("CẦN XEM", compose(dict(BASE, now_epoch=NOW, en_film=FRESH, vi=old))[0])
        waiting = dict(FRESH, blockers=["chờ thầy chốt đối tượng người học"])
        subject, text = compose(dict(BASE, now_epoch=NOW, en_film=FRESH, vi=waiting))
        self.assertNotIn("CẦN XEM", subject)
        self.assertIn("Đang vướng hoặc chờ: chờ thầy chốt đối tượng người học", text)

    def test_unknown_counts_are_not_invented(self):
        _, text = compose(dict(BASE, now_epoch=NOW, en_film=dict(FRESH, stages=[{"name": "Bài hát", "done": None, "total": None, "note": "chờ Vidgen có API nhạc"}]), vi=FRESH))
        self.assertIn("- Bài hát — chờ Vidgen có API nhạc", text)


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
        vi_full = {"updatedAt": 1, "stages": [{"name": "Thành ngữ", "done": 30, "total": 30, "note": ""}], "blockers": []}
        full = dict(BASE, attach={"ảnh": 996, "audio": 996, "lỗi": 0}, complete=True, vi=vi_full)
        self.assertTrue(finished(full))
        self.assertFalse(finished(dict(full, vi=None)), "Vietnamese chưa xong thì thư vẫn phải đi")
        self.assertFalse(finished(dict(full, vi=dict(vi_full, stages=[{"name": "Thành ngữ", "done": 29, "total": 30, "note": ""}]))))
        self.assertFalse(finished(dict(full, complete=False)))
        self.assertFalse(finished(dict(full, attach={"ảnh": 995, "audio": 996, "lỗi": 0})))
        self.assertFalse(finished(dict(full, attach=None)))

    def test_lessons_with_only_pictures_and_sound_are_never_called_complete(self):
        media = [{"n": n, "id": f"id{n}", "title": f"Lesson {n} · T{n}"} for n in range(1, 6)]
        subject, text = compose(dict(BASE, attach={**BASE["attach"], "đủ": media}, done_lessons=[]))
        self.assertIn("Bài hoàn chỉnh (đủ nội dung, ảnh, tiếng, video nhà Rosie, sách lật): 0/166.", text)
        self.assertIn("Riêng phần ảnh và tiếng: 5/166 bài đã đủ 6 ảnh và 6 tiếng.", text)
        self.assertNotIn("lessons/id", text)
        self.assertNotIn("hoàn chỉnh", subject)

    def test_newly_completed_lessons_are_announced_once_with_links(self):
        done = [{"n": n, "id": f"id{n}", "title": f"Lesson {n} · T{n}"} for n in range(1, 14)]
        subject, text = compose(dict(BASE, done_lessons=done, told_done=[1]))
        self.assertIn("thêm 12 bài hoàn chỉnh", subject)
        self.assertIn("sách lật): 13/166.", text)
        self.assertIn("Lesson 2 · T2\nhttps://limio.vn/learn/english-idioms/lessons/id2", text)
        self.assertNotIn("lessons/id1\n", text)
        self.assertNotIn("lessons/id13", text)
        self.assertIn("và thêm bài 12, 13", text)
        subject, text = compose(dict(BASE, done_lessons=done, told_done=list(range(1, 14))))
        self.assertIn("tiến độ", subject)
        self.assertNotIn("Mới xong", text)

    def test_an_unreadable_list_of_complete_lessons_is_not_counted_as_zero(self):
        _, text = compose(dict(BASE, done_lessons=None))
        self.assertIn("Bài hoàn chỉnh: chưa đọc được.", text)

    def test_the_list_of_complete_lessons_comes_from_its_own_file_and_what_was_mailed_before(self):
        one = {"n": 1, "id": "a", "title": "Lesson 1 · A"}
        with tempfile.TemporaryDirectory() as root:
            auto, media = os.path.join(root, "auto"), os.path.join(root, "media")
            os.makedirs(auto), os.makedirs(media)
            put = lambda name, text: open(os.path.join(auto, name), "w", encoding="utf-8").write(text)
            stats = collect(auto, media, pull=lambda _stream: None)
            self.assertEqual((stats["done_lessons"], stats["told_done"]), ([], []))
            put("bai-hoan-chinh.json", json.dumps([one]))
            put("report-last.json", json.dumps({"told": [52], "told_done": [1]}))
            stats = collect(auto, media, pull=lambda _stream: None)
            self.assertEqual((stats["done_lessons"], stats["told_done"]), ([one], [1]))
            put("bai-hoan-chinh.json", "[{")
            self.assertIsNone(collect(auto, media, pull=lambda _stream: None)["done_lessons"])


if __name__ == "__main__":
    unittest.main()
