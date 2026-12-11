import unittest

from mat_nhan_vat import companion, head_box, parse_box


def film(*who):
    return {"shots": [{"who": list(w)} for w in who]}


class Companion(unittest.TestCase):
    def test_the_other_person_in_the_scene_with_rosie(self):
        self.assertEqual(companion(film(["ben", "rosie"], ["ben", "rosie"], [], ["ben", "rosie"])), "ben")

    def test_the_one_in_most_shots_wins_then_the_first_to_appear(self):
        self.assertEqual(companion(film(["rosie", "leo"], ["rosie", "joe"], ["rosie", "joe"])), "joe")
        self.assertEqual(companion(film(["claire"], ["claire", "ben"], [], ["ben", "biscuit"])), "claire")

    def test_a_person_comes_before_a_pet_even_with_fewer_shots(self):
        self.assertEqual(companion(film(["alfie", "marmalade"], ["alfie", "marmalade", "claire"])), "alfie")
        self.assertEqual(companion(film(["rosie", "biscuit"], ["rosie", "biscuit"], ["rosie", "june"])), "june")

    def test_a_pet_is_used_when_it_is_the_only_companion(self):
        self.assertEqual(companion(film(["rosie", "biscuit"], ["rosie", "biscuit"])), "biscuit")

    def test_the_outfit_suffix_of_the_book_is_kept(self):
        self.assertEqual(companion(film(["maya_b2", "rosie_b2"], [], ["maya_b2", "rosie_b2"])), "maya_b2")

    def test_rosie_alone_shows_rosie_and_an_empty_story_shows_nobody(self):
        self.assertEqual(companion(film(["rosie_b4"], ["rosie_b4"])), "rosie_b4")
        self.assertIsNone(companion(film([], [])))


class ParseBox(unittest.TestCase):
    def test_reads_the_forms_the_model_answers_in(self):
        self.assertEqual(parse_box('```json {"box": [399, 36, 602, 484]} ```'), [399, 36, 602, 484])
        self.assertEqual(parse_box('[ {"bbox_2d": [458, 33, 551, 258], "label": "head"} ]'), [458, 33, 551, 258])

    def test_refuses_an_answer_that_is_not_a_head(self):
        self.assertIsNone(parse_box("I cannot see a head."))
        self.assertIsNone(parse_box('{"box": [600, 36, 400, 484]}'))        # ngược trái phải
        self.assertIsNone(parse_box('{"box": [400, 36, 1400, 484]}'))       # ra ngoài ảnh
        self.assertIsNone(parse_box('{"box": [400, 36, 410, 60]}'))         # bé tí: không phải đầu


class HeadBox(unittest.TestCase):
    def test_a_square_around_the_whole_head_with_a_little_air(self):
        x, y, side = head_box([400, 100, 600, 500], (2000, 1000))
        self.assertEqual(side, 472)                                         # đầu cao 400 điểm ảnh, thêm 18%
        self.assertEqual((x + side // 2, y + side // 2), (1000, 300))

    def test_the_square_stays_inside_the_picture(self):
        for box in ([0, 0, 120, 200], [880, 700, 1000, 1000], [0, 0, 1000, 1000]):
            x, y, side = head_box(box, (1920, 1080))
            self.assertGreaterEqual(x, 0)
            self.assertGreaterEqual(y, 0)
            self.assertLessEqual(x + side, 1920)
            self.assertLessEqual(y + side, 1080)


if __name__ == "__main__":
    unittest.main()
