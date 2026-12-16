import unittest

import auto_shorts as s

LINE = "Get a move on, Grandpa! It's coming!"
HEARD = [["Get", 1.66, 1.9], ["a", 2.24, 2.3], ["move", 2.44, 2.6], ["on,", 2.66, 2.9], ["Grandpa!", 3.0, 3.5], ["It's", 3.72, 4.0], ["coming!", 4.16, 4.6]]


class Align(unittest.TestCase):
    def test_one_time_per_word_of_the_script(self):
        found = s.align(LINE, HEARD)
        self.assertEqual(found["words"], [1.66, 2.24, 2.44, 2.66, 3.0, 3.72, 4.16])
        self.assertEqual((found["end"], found["before"], found["after"]), (4.6, None, None))

    def test_a_misheard_word_gets_a_time_between_its_neighbours(self):
        heard = [w if w[0] != "move" else ["moo", 2.44, 2.6] for w in HEARD]
        times = s.align(LINE, heard)["words"]
        self.assertTrue(times[1] < times[2] < times[3], times)

    def test_extra_speech_is_reported(self):
        found = s.align(LINE, [["Okay.", 0.2, 0.5], *HEARD, ["Clear.", 5.0, 5.4]])
        self.assertEqual((found["before"], found["after"]), (0.5, 5.0))

    def test_a_different_sentence_is_refused(self):
        self.assertIsNone(s.align(LINE, [["Thank", 0.1, 0.3], ["you.", 0.4, 0.6]]))
        self.assertIsNone(s.align(LINE, HEARD[:-1]))          # mất chữ cuối: không biết câu dứt chỗ nào


class Cut(unittest.TestCase):
    def test_keeps_a_little_air_around_the_line(self):
        self.assertEqual(s.cut(s.align(LINE, HEARD), 8.0), (0.26, 6.0, 0.3))

    def test_stops_before_extra_speech_and_holds_the_picture_longer(self):
        a, b, hold = s.cut(s.align(LINE, [*HEARD, ["Clear.", 4.9, 5.4]]), 8.0)
        self.assertEqual(b, 4.82)
        self.assertGreater(hold, 0.9)

    def test_never_runs_past_the_clip(self):
        self.assertEqual(s.cut(s.align(LINE, HEARD), 5.0)[1], 5.0)


class Others(unittest.TestCase):
    def test_art_and_names(self):
        self.assertEqual(s.art_name("601f"), "1-6.webp")
        self.assertEqual(s.art_name("605a"), "5-1.webp")
        self.assertEqual(s.slug("get a move on"), "get-a-move-on")
        self.assertEqual(s.slug("the cat's pyjamas"), "the-cats-pyjamas")

    def test_speaker_position(self):
        self.assertEqual(s.centre_x([250, 0, 750, 1000]), 960)
        for bad in (None, [1, 2], [900, 0, 100, 10], "x"):
            self.assertIsNone(s.centre_x(bad))

    def test_quiz_is_checked_and_arranged_the_same_way_every_time(self):
        check = s.quiz_problems("get a move on")
        good = {"right": "to hurry up", "wrong": ["to move house", "to take a rest"]}
        self.assertEqual(check(good), [])
        self.assertTrue(check({"right": "to get a move on now", "wrong": good["wrong"]}))
        self.assertTrue(check({"right": "to hurry up", "wrong": ["to hurry up", "to take a rest"]}))
        self.assertTrue(check({"right": "to start moving or doing something very quickly", "wrong": good["wrong"]}))
        choices, answer = s.arrange("601f", good)
        self.assertEqual(choices[answer], "to hurry up")
        self.assertEqual(s.arrange("601f", good), (choices, answer))

    def test_a_wrong_answer_that_is_nearly_right_is_sent_back(self):
        quiz = {"right": "to give help", "wrong": ["to offer a hand", "to shake hands"]}
        self.assertEqual(len(s.too_close({"acceptable": [True, True, False]}, quiz)), 1)
        self.assertEqual(s.too_close({"acceptable": [True, False, False]}, quiz), [])
        self.assertTrue(s.too_close({}, quiz))

    def test_reading_times_follow_the_sentence_lengths(self):
        t = s.reading_times(1.0, 3.0, 2.0, 2.5)
        self.assertEqual(t["example_at"][:2], [2.2, 5.7])
        self.assertEqual(t["third_at"], 8.1)
        self.assertEqual(t["end_seconds"], 11.8)

    def test_four_rows_for_one_idiom(self):
        rows = s.entries({"name": "get a move on", "meaning": "to hurry", "code": "601f"}, "abc12345")
        self.assertEqual([r["id"] for r in rows], [f"get-a-move-on-{n}" for n in (1, 2, 3, 4)])
        self.assertEqual(rows[0]["video"], "get-a-move-on-1-abc12345.mp4")
        self.assertEqual({r["channel"] for r in rows}, {"english-idioms"})


class Due(unittest.TestCase):
    """Không bao giờ bỏ hẳn một thành ngữ."""

    def test_moi_thi_lam_gui_roi_thi_thoi(self):
        self.assertTrue(s.due({}, 1000))
        self.assertFalse(s.due({"sent": True}, 1000))

    def test_hong_nhieu_lan_thi_gian_ra_chu_khong_bo(self):
        entry = {"tries": s.TRIES + 5, "failed_at": 1000}
        self.assertFalse(s.due(entry, 1000 + 60))
        self.assertTrue(s.due(entry, 1000 + s.LATER))

    def test_bo_qua_vi_du_lieu_cung_duoc_thu_lai(self):
        self.assertFalse(s.due({"skip": "x", "failed_at": 1000}, 1001))
        self.assertTrue(s.due({"skip": "x", "failed_at": 1000}, 1000 + s.LATER))


if __name__ == "__main__":
    unittest.main()
