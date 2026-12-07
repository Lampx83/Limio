import datetime, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tien_do_224 import project  # noqa: E402

NOW = datetime.datetime(2026, 12, 7, 15, 0, tzinfo=datetime.timezone.utc)
STATUS = {
    "updatedAt": "2026-12-07T20:55+07:00",
    "stages": [
        {"name": "Phim: khung hình 30×4", "done": 4, "total": 120, "note": "FIT1"},
        {"name": "Phim dựng bằng CPU", "done": 1, "total": 30},
        {"name": "Cả khoá: số Book đã có nội dung (mục tiêu 12)", "done": 1, "total": 12},
        {"name": "Thiếu số", "done": None, "total": 3},
    ],
    "blockers": ["chờ hàng FIT1"],
    "now": "đang sinh ảnh",
}


class ProjectTest(unittest.TestCase):
    def test_stages_become_progress(self):
        p = project(STATUS, NOW)
        self.assertEqual(p["id"], "vietnamese-idioms")
        self.assertEqual(p["title"], "Vietnamese Idioms · Book 1")
        self.assertEqual([i["label"] for i in p["progress"]], ["Phim: khung hình 30×4", "Phim dựng bằng CPU"])
        self.assertEqual(p["progress"][0], {"label": "Phim: khung hình 30×4", "done": 4, "total": 120, "note": "FIT1"})
        self.assertEqual(p["stats"][0]["value"], "1/12")
        self.assertEqual(p["updatedAt"], "2026-12-07T13:55:00+00:00")
        self.assertEqual(p["notes"], ["Đang chờ: chờ hàng FIT1"])
        self.assertEqual(p["pipelines"][0]["note"], "đang sinh ảnh")

    def test_stale_status_is_flagged(self):
        p = project(STATUS, NOW + datetime.timedelta(hours=8))
        self.assertIn("có thể đang dừng", p["notes"][0])


if __name__ == "__main__":
    unittest.main()
