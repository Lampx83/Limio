import unittest

import lyrics_lib as L

LESSON = {"n": 6, "title": "Fit and Ready", "idioms": [
    {"i": "out of shape", "m": "not fit"}, {"i": "take someone's breath away", "m": "amaze"},
    {"i": "a piece of cake", "m": "easy"}, {"i": "hit the road", "m": "leave"},
    {"i": "under the weather", "m": "sick"}, {"i": "break the ice", "m": "start talking"}]}
GOOD = """TITLE: Fit and Ready
SUNG: out of shape | take my breath away | a piece of cake | hit the road | under the weather | break the ice
[Verse 1]
Oscar runs and puffs, he is out of shape today,
Rosie laughs and cheers him on along the way.
The mountain view will take my breath away,
We climb up slowly, step by step we stay.

[Chorus]
Get up and move and sing along,
Every day we grow so strong.

[Verse 2]
The puzzle was a piece of cake for me,
Grandpa smiles and has some tea.
It is time to hit the road at last,
The summer days are going fast.

[Chorus]
Get up and move and sing along,
Every day we grow so strong.

[Verse 3]
Biscuit feels a bit under the weather,
We stay inside and rest together.
A little smile will break the ice,
Saying hello is always nice.

[Chorus]
Get up and move and sing along,
Every day we grow so strong.
"""


class Answer(unittest.TestCase):
    def test_parse(self):
        title, sung, lyrics = L.parse_answer(GOOD)
        self.assertEqual((title, len(sung)), ("Fit and Ready", 6))
        self.assertTrue(lyrics.startswith("[Verse 1]\n"))
        self.assertEqual(L.lyric_problems(LESSON, title, sung, lyrics), [])

    def test_unparseable(self):
        self.assertIsNone(L.parse_answer("Sure! Here is a song"))


class Problems(unittest.TestCase):
    def check(self, text):
        title, sung, lyrics = L.parse_answer(text)
        return L.lyric_problems(LESSON, title, sung, lyrics)

    def test_missing_idiom_in_its_verse(self):
        bad = GOOD.replace("a piece of cake", "very easy")
        self.assertTrue(any("piece of cake" in p for p in self.check(bad)))

    def test_changed_idiom_words(self):
        bad = GOOD.replace("SUNG: out of shape", "SUNG: out of good shape").replace("out of shape today", "out of good shape today")
        self.assertTrue(any("word for word" in p for p in self.check(bad)))

    def test_chorus_must_repeat(self):
        bad = GOOD.replace("Every day we grow so strong.", "Every day we grow so tall.", 1)
        self.assertTrue(any("choruses" in p for p in self.check(bad)))

    def test_idiom_in_chorus_refused(self):
        bad = GOOD.replace("Get up and move and sing along", "Get up and hit the road and sing")
        self.assertTrue(any("chorus must not contain" in p for p in self.check(bad)))

    def test_wrong_line_count(self):
        bad = GOOD.replace("Grandpa smiles and has some tea.\n", "")
        self.assertTrue(any("exactly 4 lines" in p for p in self.check(bad)))

    def test_digits_refused(self):
        bad = GOOD.replace("step by step we stay", "step 1 by step we stay")
        self.assertTrue(any("plain letters" in p for p in self.check(bad)))


class Rhyme(unittest.TestCase):
    def test_couplets(self):
        self.assertTrue(L.rhymes("a cup of joe", "take it slow"))
        self.assertTrue(L.rhymes("count your coins with care", "save your money everywhere"))
        self.assertFalse(L.rhymes("Please let me foot the bill", "You are out of shape today"))

    def test_spellings_that_sound_alike_rhyme(self):
        """18/12/2026: Qwen viết cặp vần đúng nhưng luật cũ chê vì khác chữ (tale/mail, smile/style, lie/high, time/rhyme)."""
        for a, b in (("a long tale", "send the mail"), ("with a smile", "in my style"), ("a little white lie", "flying so high"),
                     ("it is time", "sing a rhyme"), ("under the sky", "so high")):
            self.assertTrue(L.rhymes(a, b), (a, b))
        for a, b in (("take the road", "the news is old"), ("a cup of tea", "the winter cold")):
            self.assertFalse(L.rhymes(a, b), (a, b))

    def test_lyrics_without_rhymes_are_refused(self):
        bad = GOOD.replace("Grandpa smiles and has some tea.", "Grandpa smiles and has some soup.").replace("We climb up slowly, step by step we stay.", "We climb up slowly, step by step to the top.")
        bad = bad.replace("Rosie laughs and cheers him on along the way.", "Rosie laughs and cheers him on and on.").replace("The summer days are going fast.", "The summer days are very long.")
        title, sung, lyrics = L.parse_answer(bad)
        self.assertTrue(any("do not rhyme" in p for p in L.lyric_problems(LESSON, title, sung, lyrics)))


class Slots(unittest.TestCase):
    def test_slot_filled(self):
        self.assertTrue(L.matches_idiom("take someone's breath away", "take her breath away"))
        self.assertTrue(L.matches_idiom("lend a hand", "lend a hand"))
        self.assertFalse(L.matches_idiom("lend a hand", "lend a big hand"))


class Heard(unittest.TestCase):
    def test_missing(self):
        heard = "oscar runs he is out of shape today the puzzle was a piece of cake for me"
        self.assertEqual(L.missing(["out of shape", "a piece of cake", "hit the road"], heard), ["hit the road"])

    def test_plural_is_not_missing(self):
        self.assertEqual(L.missing(["lend a hand"], "we all lend a hands today"), [])


class Names(unittest.TestCase):
    def test_codes(self):
        self.assertEqual(L.film_code(6, 1), "bai606b")
        self.assertEqual(L.film_code(108, 2), "bai708c")
        self.assertEqual(L.book_of(6), (2, 1))
        self.assertEqual(L.song_id(175), "book35-l5")
        self.assertEqual(L.first_names([{"shots": [{"who": ["maya_b2", "rosie_b2"]}]}]), ["Rosie", "Maya"])

    def test_config(self):
        cfg = L.config(LESSON, 6, "Fit and Ready", ["out of shape"] * 6, [L.film_code(6, k) for k in range(6)])
        self.assertEqual(cfg["subtitle"], "English Idioms · Book 2 · Lesson 1")
        self.assertEqual(cfg["idioms"][1]["film"], "bai606b")


if __name__ == "__main__":
    unittest.main()
