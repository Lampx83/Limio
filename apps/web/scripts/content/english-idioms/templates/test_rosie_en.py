"""Chạy: python3 -m unittest test_rosie_en (trong thư mục templates). Bản tiếng Anh 100% của Video nhà Rosie."""
import json, os, re, tempfile, unittest

import rosie

VIET = re.compile("[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]", re.I)


def plan(prefix, *lang):
    with tempfile.TemporaryDirectory() as d:
        names = os.path.join(d, "names")
        os.makedirs(names)
        for k in range(1, 5):
            open(os.path.join(names, f"{k}.wav"), "wb").close()
        rosie.plan(prefix, os.path.join(d, "out"), names, *lang)
        with open(os.path.join(d, "out", "phim.json"), encoding="utf-8") as f:
            return json.load(f)["films"]


class EnglishPlanTest(unittest.TestCase):
    def test_english_films_carry_no_vietnamese(self):
        films = plan("bai001", "en")
        self.assertEqual(len(films), 4)
        self.assertIsNone(VIET.search(json.dumps(films, ensure_ascii=False)))
        first = films[0]
        self.assertEqual(first["D"]["vi"], "A clever person")
        self.assertEqual(first["D"]["literalVi"], "A cookie that can think")
        self.assertEqual(first["D"]["guess"], "Guess the meaning before you go on")
        self.assertEqual([line["vi"] for line in first["LINES"]], ["", "", "", ""])

    def test_default_stays_vietnamese(self):
        first = plan("bai001")[0]
        self.assertEqual(first["D"]["vi"], "Người lanh lợi")
        self.assertNotIn("guess", first["D"])

    def test_lessons_2_and_3_have_english_wording(self):
        for lesson in ("bai002", "bai003"):
            films = plan(lesson, "en")
            self.assertEqual(len(films), 4)
            self.assertIsNone(VIET.search(json.dumps(films, ensure_ascii=False)))
            self.assertTrue(all(f["D"]["vi"] and f["D"]["literalVi"] and not f["D"]["literalVi"].endswith("?") for f in films))

    def test_lesson_without_english_wording_stops(self):
        from lessons import LESSON_FILMS
        wording = LESSON_FILMS["bai002a"].pop("sense_en")
        try:
            with self.assertRaises(SystemExit):
                plan("bai002", "en")
        finally:
            LESSON_FILMS["bai002a"]["sense_en"] = wording


class FrameCuesTest(unittest.TestCase):
    def test_carries_the_on_screen_lines_that_a_picture_frame_crops_off(self):
        film = {"D": {"idiom": "big cheese", "vi": "The boss", "literalVi": "A giant cheese", "guess": "Guess the meaning before you go on"},
                "LINES": [{"en": f"line {n}"} for n in range(4)]}
        F = {"scenes": [{"at": at, "before": 2.0, "s0": 1.0, "s1": 3.0} for at in (0.0, 10.0, 15.0, 20.0)],
             "idiom": 5.35, "c3": 7.0, "reveal": 10.0, "say": 25.5, "end": 28.0}
        cues = rosie.frame_cues(film, F)
        self.assertEqual([c[2] for c in cues], ["A giant cheese?", "line 0", "Guess the meaning before you go on", "line 1", "line 2", "line 3"])
        for got, want in zip(cues[0][:2] + cues[2][:2], (0.4, 1.85, 5.65, 10.0)):
            self.assertAlmostEqual(got, want)


if __name__ == "__main__":
    unittest.main()
