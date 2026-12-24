"""Lời tả mở cảnh không được bảo nhân vật nín thở hay lặng lẽ khi câu thoại phải vang lên ngay (24/12/2026).

bai617b-c4: «holds a breath and looks worried» trượt 43 lần vì im lặng đầu clip; đổi lời tả thì đạt ngay lần đầu.
Chạy: python3 -m unittest test_books_shots"""
import unittest
import books


def opening(before):
    shot = {"who": [], "ref": "F", "img": "the girl holds her breath under water", "before": before, "voice": "a girl", "en": "Hi.", "after": "she smiles silently"}
    return books.shots_of({"shots": [shot]})[0]


class ReadyToSpeak(unittest.TestCase):
    def test_a_held_or_deep_breath_becomes_a_look(self):
        for before, want in (("the girl holds a breath and looks worried", "the girl looks on closely and looks worried"),
                             ("the farmer takes a deep breath and his shirt flutters", "the farmer looks on closely and his shirt flutters"),
                             ("They both take a deep breath and prepare to jump.", "They both look on closely and prepare to jump."),
                             ("as the boy holds his breath.", "as the boy looks on closely."),
                             ("the girl pauses to take a deep breath before reaching up", "the girl pauses to look on closely before reaching up"),
                             ("the girl holds breath ready to blow", "the girl looks on closely ready to blow")):
            self.assertEqual(opening(before)["before"], want)

    def test_silently_is_dropped(self):
        self.assertEqual(opening("the grandfather silently rubs his tummy.")["before"], "the grandfather rubs his tummy.")
        self.assertEqual(opening("the girl looks down at the car silently")["before"], "the girl looks down at the car")

    def test_other_openings_the_picture_and_the_ending_stay_as_written(self):
        shot = opening("the girl looks at a breathtaking view")
        self.assertEqual(shot["before"], "the girl looks at a breathtaking view")
        self.assertEqual((shot["img"], shot["after"]), ("the girl holds her breath under water", "she smiles silently"))


if __name__ == "__main__":
    unittest.main()
