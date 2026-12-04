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

    def test_lesson_without_english_wording_stops(self):
        with self.assertRaises(SystemExit):
            plan("bai002", "en")


if __name__ == "__main__":
    unittest.main()
