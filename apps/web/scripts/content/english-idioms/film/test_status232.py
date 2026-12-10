"""python3 -m unittest test_status232 (trong thư mục film)"""
import unittest

import status232 as s

KEYS = ["bai601a-den", "bai601a-F", "bai601a-c1", "bai601a-c2", "bai601b-den", "bai601b-c1"]
LOG = "xong bai601a-den 90s\nxong bai601a-F 80s\nxong bai601a-c1 160s\nxong bai601a-c2 170s\nchưa có việc: turn\nxong bai601b-den 90s\n"


class StatusTest(unittest.TestCase):
    def test_counts_split_frames_from_clips(self):
        self.assertEqual(s.film_counts(KEYS, LOG), {"khung": (3, 3), "clip": (2, 3)})

    def test_existing_files_count_even_without_a_log_line(self):
        self.assertEqual(s.film_counts(KEYS, LOG, exists=lambda k: k == "bai601b-c1")["clip"], (3, 3))
        self.assertEqual(s.films_ready(KEYS, LOG, exists=lambda k: k == "bai601b-c1"), (2, 2))

    def test_a_film_is_ready_only_when_every_key_is_done(self):
        self.assertEqual(s.films_ready(KEYS, LOG), (1, 2))

    def test_stages_report_unreadable_3d_as_unknown_not_zero(self):
        by = {st["name"]: st for st in s.stages(KEYS, LOG, {"potato": 12})}
        self.assertEqual(by["Mô hình 3D củ khoai: khung xoay 360°"]["done"], 12)
        self.assertIsNone(by["Mô hình 3D người phụ nữ: khung xoay 360°"]["done"])
        song = [st for st in s.stages(KEYS, LOG, {}) if "Bài hát" in st["name"]][0]
        self.assertIsNone(song["done"])
        self.assertIn("nhạc do AI tạo", song["name"])

    def test_blockers_name_what_is_stopped(self):
        self.assertEqual(s.blockers(True, True, 100, {}), [])
        got = s.blockers(False, False, 5, {})
        self.assertEqual(len(got), 3)
        self.assertTrue(any("ComfyUI" in b for b in got))

    def test_clips_that_keep_failing_are_named_and_said_to_be_retried(self):
        verdicts = {"bai601f-c3": {"review": True, "problems": ["có chữ vẽ vào hình"]}, "bai601a-c1": {"ok": True}}
        got = s.blockers(True, True, 100, {}, review=s.needs_review(verdicts))
        self.assertEqual(len(got), 1)
        self.assertIn("bai601f-c3", got[0])
        self.assertIn("có chữ vẽ vào hình", got[0])
        self.assertIn("tự làm lại", got[0])

    def test_items_that_gave_up_on_machine_errors_are_named_too(self):
        st = {"bai601a-c3": {"tries": 3, "err": "Quá 2400 giây", "rounds": 3}, "bai601b-c1": {"tries": 3, "err": "x", "rounds": 1}}
        self.assertEqual(s.needs_review({}, st), {"bai601a-c3": "máy sinh lỗi 3 vòng: Quá 2400 giây"})

    def test_a_silent_stall_is_a_blocker(self):
        self.assertEqual(s.blockers(True, True, 100, {}, idle_minutes=30), [])
        got = s.blockers(True, True, 100, {}, idle_minutes=200, unfinished=5)
        self.assertEqual(len(got), 1)
        self.assertIn("200", got[0])
        self.assertEqual(s.blockers(True, True, 100, {}, idle_minutes=200, unfinished=0), [])


if __name__ == "__main__":
    unittest.main()
