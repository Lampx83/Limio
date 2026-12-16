"""python3 -m unittest test_book1 (trong thư mục film). Book 1 (khoá đã xếp bài dễ lên trước): Lesson n mang mã bai{600+n}, phim a–f."""
import unittest

import soat
from lessons import FRAMES, LESSON_FILMS, keys
from series_cast import SERIES

# (thành ngữ đúng như tiêu đề mục trong bài, chữ lõi: cảnh 2 nói nghĩa bằng lời thường nên không được có; cảnh 3, 4 phải dùng lại)
BOOK = {
    601: [("practice makes perfect", "practice"), ("lend a hand", "hand"), ("couch potato", "potato"), ("take it easy", "easy"),
          ("a piece of cake", "piece of cake"), ("get a move on", "move on")],
    602: [("easier said than done", "said"), ("hit the nail on the head", "nail"), ("get the picture", "picture"),
          ("don't judge a book by its cover", "cover"), ("miss the point", "point"), ("learn by heart", "heart")],
    603: [("love at first sight", "first sight"), ("break the ice", " ice"), ("break someone's heart", "heart"),
          ("long time no see", "long time no see"), ("fall in love", "love"), ("none of someone's business", "business")],
    604: [("don't get your hopes up", "hopes"), ("wait and see", "wait and see"), ("sleep on it", "sleep on"),
          ("cross that bridge when one comes to it", "cross that bridge"), ("go with the flow", "flow"), ("make up one's mind", "mind")],
    605: [("scared to death", "scared to death"), ("green with envy", "envy"), ("peace of mind", "peace of mind"),
          ("the last straw", "last straw"), ("don't cry over spilled milk", "spilled milk"), ("lose one's temper", "temper")],
}
REUSED = "bai601c"      # couch potato: dùng lại nguyên phim đã duyệt bai001d


def films(code):
    return [f for f in LESSON_FILMS if f.startswith(f"bai{code}")]


class BookOneTest(unittest.TestCase):
    def test_six_films_per_lesson_in_the_order_of_the_lesson(self):
        for code, wanted in BOOK.items():
            self.assertEqual(films(code), [f"bai{code}{c}" for c in "abcdef"], code)
            self.assertEqual([LESSON_FILMS[f]["idiom"] for f in films(code)], [w[0] for w in wanted], code)

    def test_each_film_opens_with_the_idiom_explains_it_plainly_then_uses_it_again(self):
        for code, wanted in BOOK.items():
            for film, (_, core) in zip(films(code), wanted):
                lines = [s["en"] for s in LESSON_FILMS[film]["shots"]]
                self.assertEqual(len(lines), 4, film)
                self.assertIn(LESSON_FILMS[film]["hl"], lines[0], film)
                self.assertNotIn(core, " " + lines[1].lower(), film)
                for line in lines[2:]:
                    self.assertIn(core, " " + line.lower(), film)
                for line in lines:
                    self.assertLessEqual(len(line.split()), 12, f"{film}: «{line}» không kịp nói trong clip 8 giây")
                self.assertTrue(LESSON_FILMS[film]["sense_en"] and LESSON_FILMS[film]["ask_en"], film)

    def test_cast_comes_from_the_series_and_frames_say_how_many_are_in_them(self):
        known = {c["id"] for c in SERIES}
        for code in BOOK:
            for film in films(code):
                if film == REUSED: continue
                for part, shot in zip(FRAMES, LESSON_FILMS[film]["shots"]):
                    self.assertEqual(set(shot["who"]) - known, set(), f"{film}-{part}")
                    self.assertLessEqual(len(shot["who"]) + bool(shot["ref"]), 3, f"{film}-{part}")
                    self.assertTrue(shot["who"] or shot["ref"], f"{film}-{part}")
                    self.assertRegex(shot["img"], r"exactly (one|two|three) ", f"{film}-{part}")

    def test_couch_potato_reuses_the_approved_film(self):
        self.assertEqual(LESSON_FILMS[REUSED]["shots"], LESSON_FILMS["bai001d"]["shots"])

    def test_every_frame_has_an_expected_headcount_and_is_checked(self):
        for code in BOOK:
            wanted = {f"{film}-{part}" for film in films(code) for part in FRAMES}
            self.assertEqual(wanted - set(soat.EXPECT), set())
            self.assertEqual(len(soat.lesson_keys(code)), 48)
            self.assertEqual(sorted(soat.lesson_keys(code)), sorted(keys(f"bai{code}") + keys(f"bai{code}", clips=True)))


class OneCastTest(unittest.TestCase):
    """07/12: thầy chốt «một thành ngữ = cảnh đầu dùng nhân vật nào thì ba cảnh sau dùng nhân vật đó, cần thì thêm nhân vật thứ 3 hoặc 4»."""

    def test_scenes_two_to_four_use_the_cast_of_scene_one(self):
        for code in BOOK:
            for film in films(code):
                if film == REUSED: continue
                shots = LESSON_FILMS[film]["shots"]
                cast = set(shots[0]["who"])
                for part, shot in zip(FRAMES[1:], shots[1:]):
                    if shot["ref"]: continue                          # khung sửa từ khung trước nên giữ đúng người đó
                    self.assertTrue(cast <= set(shot["who"]), f"{film}-{part}: thiếu {cast - set(shot['who'])}")
                    self.assertLessEqual(len(set(shot["who"]) - cast), 1, f"{film}-{part}: thêm quá nhiều nhân vật")

    def test_the_speaker_of_each_line_is_in_the_cast(self):
        from series_cast import BY_KEY
        import voices as V
        voices = {c["voice"]: c["id"] for c in BY_KEY.values() if "_b" not in c["id"]}       # bản trang phục của một Book dùng chung giọng
        voices.update({v: k for k, v in __import__("onecast").VOICES.items()})
        for code in BOOK:
            for film in films(code):
                if film == REUSED: continue
                shots = LESSON_FILMS[film]["shots"]
                cast = set(shots[0]["who"]) | {w for s in shots[1:] for w in s["who"]}
                for part, shot in zip(FRAMES[1:], shots[1:]):
                    self.assertIn(voices[shot["voice"]], cast, f"{film}-{part}")

    def test_lines_are_short_enough_to_be_spoken_in_one_clip(self):
        for code in BOOK:
            for film in films(code):
                if film == REUSED: continue
                limit = max(8, len(LESSON_FILMS[film]["idiom"].split()) + 3)       # thành ngữ dài thì được thêm chỗ cho chính nó
                for part, shot in zip(FRAMES[1:], LESSON_FILMS[film]["shots"][1:]):
                    self.assertLessEqual(len(shot["en"].split()), limit, f"{film}-{part}: «{shot['en']}»")

    def test_scene_one_is_untouched(self):
        import onecast
        self.assertEqual(len(onecast.NEW), 29)
        self.assertNotIn(REUSED, onecast.NEW)

    def test_retake_covers_scenes_two_to_four_only_and_resets_the_verdicts(self):
        import onecast
        seeds, verdicts = {"bai602d-F": 31}, {"bai602d-F": {"ok": True}, "bai602d-den": {"ok": True}, "bai602d-c1": {"ok": True}}
        keys = onecast.retake(seeds, verdicts)
        self.assertEqual(len(keys), 29 * 6)
        self.assertEqual(seeds["bai602d-F"], 41)
        self.assertEqual(seeds["bai602d-c2"], 21)
        self.assertNotIn("bai602d-F", verdicts)
        self.assertEqual(set(verdicts), {"bai602d-den", "bai602d-c1"})
        self.assertNotIn("bai601c-F", keys)
        self.assertNotIn("bai602d-den", seeds)


if __name__ == "__main__":
    unittest.main()
