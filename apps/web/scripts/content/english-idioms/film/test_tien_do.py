"""Chạy: python3 -m unittest test_tien_do (trong thư mục film). Bảng tiến độ Book 1; không gọi mạng, không đọc tệp phim."""
import re
import os
import unittest

import tien_do
from lessons import FRAMES

KEYS = [f"{film}-{p}" for lesson in tien_do.LESSONS for film in tien_do.films(lesson) for p in FRAMES + tien_do.CLIPS]


def fp(lesson, md5):
    return f"fp{lesson}"


def project(passed=(), files=(), verdicts=None, build=None):
    """passed: khoá đã soát đạt với tệp hiện tại; files: khoá có tệp nhưng chưa đạt."""
    md5 = lambda k: "m" if k in passed or k in files else None
    state = {k: {"md5": "m", "ok": True} for k in passed}
    state.update(verdicts or {})
    return tien_do.build_project(state, md5, build or {}, fp, {"idiom-film": True}, now=0)


def lesson_row(p, lesson):
    return next(r for r in p["groups"][0]["rows"] if r["lesson"] == lesson)


class PieceTest(unittest.TestCase):
    def test_only_the_current_file_that_passed_counts(self):
        verdicts = {"k": {"md5": "old", "ok": True}}
        self.assertEqual(tien_do.piece("k", verdicts, lambda k: "new")["state"], "partial")
        self.assertEqual(tien_do.piece("k", {"k": {"md5": "new", "ok": True}}, lambda k: "new")["state"], "done")
        self.assertEqual(tien_do.piece("k", {}, lambda k: None)["state"], "todo")

    def test_failed_piece_says_why_and_that_it_is_being_redone(self):
        cell = tien_do.piece("k", {"k": {"md5": "m", "ok": False, "problems": ["có chữ vẽ vào hình"]}}, lambda k: "m")
        self.assertEqual(cell, {"state": "partial", "detail": "không đạt, đang sinh lại: có chữ vẽ vào hình"})

    def test_exhausted_piece_asks_for_a_person(self):
        cell = tien_do.piece("k", {"k": {"md5": "m", "ok": False, "review": True, "problems": ["thừa tay"]}}, lambda k: "m")
        self.assertTrue(cell["detail"].startswith("CẦN NGƯỜI XEM"))


class ProjectTest(unittest.TestCase):
    def test_book_1_has_five_lessons_of_six_films(self):
        p = project()
        self.assertEqual(len(KEYS), 240)
        self.assertEqual([r["label"].split(" · ")[0] for r in p["groups"][0]["rows"]], [f"Bài {n}" for n in range(1, 6)])
        self.assertEqual(len(p["groups"][1]["rows"]), 30)
        self.assertEqual(p["stats"][0]["value"], "0/240")

    def test_films_are_numbered_1_to_30_in_book_order(self):
        rows = project()["groups"][1]["rows"]
        self.assertEqual([int(r["label"].split(" · ")[0]) for r in rows], list(range(1, 31)))
        self.assertEqual(rows[0]["label"], "1 · practice makes perfect")
        self.assertEqual((rows[6]["sub"], rows[29]["sub"]), ("Book 1, bài 2", "Book 1, bài 5"))
        self.assertEqual(project()["groups"][0]["rows"][1]["sub"], "Book 1, phim 7–12")
        self.assertEqual(tien_do.place(606), (2, 1))

    def test_lesson_counts_pieces_that_passed(self):
        frames = [k for k in KEYS if k.startswith("bai602") and not k[-2:] in tien_do.CLIPS]
        clips = [k for k in KEYS if k.startswith("bai602") and k[-2:] in tien_do.CLIPS]
        p = project(passed=frames + clips[:6], files=clips[6:])
        row = lesson_row(p, 602)
        self.assertEqual(row["cells"]["khung"]["detail"], "24/24 đã soát đạt")
        self.assertEqual(row["cells"]["khung"]["state"], "done")
        self.assertEqual(row["cells"]["clip"]["state"], "partial")
        self.assertEqual(row["cells"]["rap"], {"state": "todo", "detail": "chờ đủ khung, clip"})
        self.assertIsNone(row["fp"])

    def test_lesson_is_assembled_only_when_the_current_build_was_shipped(self):
        lesson = [k for k in KEYS if k.startswith("bai603")]
        sent = {"603": {"fp": "fp603", "files": {"a.mp4": {"done": True}}}}
        row = lesson_row(project(passed=lesson, build=sent), 603)
        self.assertEqual(row["cells"]["rap"]["state"], "done")
        self.assertEqual(row["fp"], "fp603")
        old = {"603": {"fp": "cu", "files": {"a.mp4": {"done": True}}}}
        self.assertEqual(lesson_row(project(passed=lesson, build=old), 603)["cells"]["rap"]["detail"], "đang ráp")
        self.assertEqual(lesson_row(project(passed=lesson[:5], build=old), 603)["cells"]["rap"]["state"], "partial")

    def test_redo_and_review_are_counted(self):
        bad = {"bai601a-c3": {"md5": "m", "ok": False, "problems": ["thừa tay"]}, "bai601a-c4": {"md5": "m", "ok": False, "review": True}}
        p = project(files=("bai601a-c3", "bai601a-c4"), verdicts=bad)
        self.assertEqual([s["value"] for s in p["stats"][1:]], ["1", "1"])

    def test_change_of_time_alone_does_not_count_as_a_new_table(self):
        a, b = project(), project()
        b["updatedAt"] = "2026-12-08T00:00:00+00:00"
        self.assertEqual(tien_do.digest(a), tien_do.digest(b))

    def test_packed_table_fits_vidgen_params_and_unpacks(self):
        import base64, gzip, json
        p = project(files=KEYS, verdicts={k: {"md5": "m", "ok": False, "problems": ["có chữ vẽ vào hình; thừa tay (một người có hơn hai bàn tay)"]} for k in KEYS})
        text = tien_do.pack(p)
        self.assertLessEqual(len(text), tien_do.PARAMS_MAX)
        back = json.loads(gzip.decompress(base64.b64decode(text)))
        self.assertEqual(back["groups"][0]["rows"][0]["cells"]["khung"], p["groups"][0]["rows"][0]["cells"]["khung"])

    def test_topics_match_the_build(self):
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "video", "build.py"), encoding="utf-8") as f:
            text = f.read()
        for lesson, topic in tien_do.TOPICS.items():
            self.assertRegex(text, rf'{lesson}: \("{re.escape(topic)}"')


class MonDangLam(unittest.TestCase):
    def test_mon_dang_lam_gui_rieng_khong_chen_vao_bang(self):
        project = {"updatedAt": "2026-12-11T00:00:00+00:00", "groups": [], "stats": [],
                   "workers": [{"name": "a", "state": "busy", "steps": {"frames": {"state": "run"}}}, {"name": "b", "state": "on"}]}
        sent = []
        tien_do.push(lambda method, path, body=None: sent.append((path, body)) or {}, project)
        jobs = sent[0][1]["jobs"]
        self.assertEqual([sorted(j["params"]) for j in jobs], [["z"], ["s"]])
        self.assertEqual({j["group"] for j in jobs}, {"idiom-progress-2026-12-11"})
        bare, steps = tien_do.split_steps(project)
        self.assertEqual(steps, {"a": {"frames": {"state": "run"}}})
        self.assertNotIn("steps", bare["workers"][0])


if __name__ == "__main__":
    unittest.main()
