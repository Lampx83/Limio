"""Kiểm bộ sinh khoá Vietnamese Idioms: python3 -m unittest test_build.py (chạy trong thư mục này)."""
import copy
import unittest

import build


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.book, self.lessons = build.load_all()

    def test_du_lieu_that_hop_le(self):
        errs, _ = build.check(self.book, self.lessons)
        self.assertEqual(errs, [])

    def test_ban_dung_khoa(self):
        manifest, ns = build.build()
        self.assertEqual(manifest["course"]["slug"], "vietnamese-idioms")
        lessons = manifest["modules"][0]["lessons"]
        self.assertEqual(len(lessons), len(ns) + 1 + (1 if ns == [1, 2, 3, 4, 5] else 0))
        for les in lessons[1:]:
            if "flashcards" in les:  # bài chủ đề (6 thành ngữ, 19 câu); bài ôn tập có bộ câu riêng
                self.assertEqual(len(les["flashcards"]["items"]), 6)
                self.assertEqual(len(les["quiz"]["questions"]), 19)
        # mã lỗi tư duy riêng, không đè mã của khoá English
        self.assertTrue(all(m["code"].startswith("vi-") for m in manifest["misconceptions"]))

    def test_dap_an_dung_chi_mot(self):
        manifest, _ = build.build()
        for les in manifest["modules"][0]["lessons"]:
            for q in les.get("quiz", {}).get("questions", []):
                if q["type"] in ("mcq", "true_false"):
                    self.assertEqual(sum(o["isCorrect"] for o in q["options"]), 1, q["key"])

    def test_tinh_huong_lo_dap_an_bi_bat(self):
        les = copy.deepcopy(self.lessons[1])
        les["idioms"][0]["c"] = "Hãy nhớ: có công mài sắt thì sẽ giỏi."
        errs, _ = build.check(self.book, {1: les})
        self.assertTrue(any("lộ đáp án" in e for e in errs), errs)

    def test_ke_nguon_goc_bi_bat(self):
        les = copy.deepcopy(self.lessons[1])
        les["story"][0] += " Câu này xuất xứ từ một truyện cổ."
        errs, _ = build.check(self.book, {1: les})
        self.assertTrue(any("xuất xứ" in e for e in errs), errs)

    def test_tu_can_tranh_bi_bat(self):
        les = copy.deepcopy(self.lessons[1])
        les["discuss"] += " Chuyện về chiến tranh."
        errs, _ = build.check(self.book, {1: les})
        self.assertTrue(any("chiến tranh" in e for e in errs), errs)

    def test_cau_dien_phai_ghep_lai_dung(self):
        les = copy.deepcopy(self.lessons[1])
        les["idioms"][0]["g"] = ["Có công mài sắt, có ngày nên ____.", ["sai"]]
        errs, _ = build.check(self.book, {1: les})
        self.assertTrue(any("ghép lại" in e for e in errs), errs)


if __name__ == "__main__":
    unittest.main()
