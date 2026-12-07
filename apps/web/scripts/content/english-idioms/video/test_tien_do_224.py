"""Chạy: python3 -m unittest test_tien_do_224 (trong thư mục video). Ghép cột web/sách vào bảng tiến độ; không gọi mạng."""
import base64
import datetime
import gzip
import json
import unittest

import tien_do_224 as t

def z(project):
    return {"z": base64.b64encode(gzip.compress(json.dumps(project).encode())).decode()}


NOW = datetime.datetime(2026, 12, 7, 9, 0, tzinfo=datetime.timezone.utc)


def row(lesson, fp=None):
    return {"label": f"Lesson {lesson - 600}", "sub": f"bài {lesson}, 6 phim", "lesson": lesson, "fp": fp,
            "cells": {k: {"state": "todo"} for k in ("khung", "clip", "rap", "web", "sach")}}


def project(*rows, at="2026-12-07T08:55:00+00:00"):
    return {"id": "english-idioms", "updatedAt": at, "stats": [{"label": "x", "value": "1"}], "groups": [{"id": "bai", "columns": [], "rows": list(rows)}]}


class MergeTest(unittest.TestCase):
    def test_web_and_book_cells_follow_what_224_applied(self):
        p = t.merge(project(row(602, "aa"), row(603, "bb"), row(601)), {"602": "aa", "603": "old", "601": "x"}, {"lessons": [602], "sig": {"602": "aa"}}, NOW)
        rows = {r["label"]: r["cells"] for r in p["groups"][0]["rows"]}
        self.assertEqual(rows["Lesson 2"]["web"]["state"], "done")
        self.assertEqual(rows["Lesson 2"]["sach"]["state"], "done")
        self.assertEqual(rows["Lesson 3"]["web"]["detail"], "web đang dùng bản cũ; bản mới sắp thay")
        self.assertEqual(rows["Lesson 3"]["sach"]["state"], "todo")
        self.assertEqual(rows["Lesson 1"]["web"]["detail"], "web đang dùng bản cũ; bản mới chưa xong")

    def test_internal_fields_do_not_reach_the_page(self):
        p = t.merge(project(row(602, "aa")), {}, {}, NOW)
        self.assertNotIn("fp", p["groups"][0]["rows"][0])
        self.assertNotIn("lesson", p["groups"][0]["rows"][0])

    def test_book_percent_is_the_share_of_finished_lesson_steps(self):
        r = row(602, "aa")
        for k in ("khung", "clip", "rap"): r["cells"][k] = {"state": "done"}
        p = t.merge(project(r, row(603)), {"602": "aa"}, {"lessons": [602], "sig": {"602": "aa"}}, NOW)
        self.assertEqual(p["stats"][0], {"label": "Book 1 hoàn thành", "value": "50%", "hint": "5/10 công đoạn xong (5 bài × 5 công đoạn)"})
        self.assertEqual(p["stats"][1]["label"], "x")
        self.assertTrue(p["link"]["href"].startswith("/instructor/courses/"))

    def test_old_table_is_flagged_not_guessed(self):
        p = t.merge(project(row(602), at="2026-12-07T04:00:00+00:00"), {}, {}, NOW)
        self.assertIn("quá 3 giờ", p["notes"][0])

    def test_latest_table_wins(self):
        jobs = [{"params": z(project(at="2026-12-07T08:00:00+00:00"))}, {"params": z(project(at="2026-12-07T08:50:00+00:00"))},
                {"params": {"z": "hỏng"}}, {"params": {}}]
        self.assertEqual(t.latest(jobs)["updatedAt"], "2026-12-07T08:50:00+00:00")
        self.assertIsNone(t.latest([]))


if __name__ == "__main__":
    unittest.main()
