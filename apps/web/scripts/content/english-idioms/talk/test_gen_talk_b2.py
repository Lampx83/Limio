import unittest

import gen_talk_b2 as g


class Targets(unittest.TestCase):
    def test_target_of(self):
        self.assertEqual(g.target_of("a piece of cake"), "piece of cake")
        self.assertEqual(g.target_of("lend a hand"), "lend a hand")
        self.assertEqual(g.target_of("pull one's weight"), "pull … weight")
        self.assertEqual(g.target_of("thorn in someone's side"), "thorn in … side")
        self.assertEqual(g.target_of("get something off one's chest"), "get … off … chest")
        self.assertEqual(g.target_of("bite off more than one can chew"), "bite off more than … can chew")
        self.assertEqual(g.target_of("put all your eggs in one basket"), "put all … eggs in one basket")

    def test_more_placeholders(self):
        self.assertEqual(g.target_of("sweep someone off their feet"), "sweep … off … feet")
        self.assertEqual(g.target_of("keep one's wits about one"), "keep … wits about")
        self.assertEqual(g.target_of("reap what one sows"), "reap what … sows")
        self.assertEqual(g.target_of("pull a fast one"), "pull a fast one")

    def test_collapsed_gaps(self):
        self.assertEqual(g.pattern_for("make it up as one goes along", "We make it up as we go along."), "make it up as … along")
        self.assertEqual(g.pattern_for("make it up as one goes along", "I make it up as he goes along."), "make it up as … goes along")

    def test_pattern_for(self):
        self.assertEqual(g.pattern_for("lend a hand", "I can lend you a hand."), "lend … a hand")
        self.assertEqual(g.pattern_for("lend a hand", "Let me lend a hand."), "lend a hand")
        self.assertEqual(g.pattern_for("a piece of cake", "It was a piece of cake!"), "piece of cake")
        self.assertEqual(g.pattern_for("keep one's cool", "Keep your cool, Rosie."), "keep … cool")
        self.assertEqual(g.pattern_for("give someone a hard time", "Don't give him a hard time."), "give … a hard time")
        self.assertIsNone(g.pattern_for("lend a hand", "I lent her a hand."))
        self.assertEqual(g.pattern_for("reap what one sows", "You will reap what you sow."), "reap what … sow")
        self.assertEqual(g.pattern_for("fire in the belly", "Keep that fire in your belly."), "fire in … belly")
        self.assertIsNone(g.pattern_for("tighten one's belt", "We tighten our belts."))

    def test_shown_phrase(self):
        self.assertEqual(g.shown_phrase("thorn in someone's side"), "thorn in someone's side")
        self.assertEqual(g.shown_phrase("hold one's nose"), "hold your nose")
        self.assertIsNone(g.shown_phrase("grass is always greener on the other side"))

    def test_phrase_used_like_the_web(self):
        self.assertTrue(g.phrase_used("lend … a hand", "I can lend you a hand on Sunday."))
        self.assertTrue(g.phrase_used("dont judge a book by its cover", "Don’t judge a book by its cover!"))
        self.assertFalse(g.phrase_used("lend … a hand", "I lent her a hand."))
        self.assertFalse(g.phrase_used("…", "anything"))


GOOD = {
    "scenario": "It is Saturday afternoon in Rosie's garden. She is baking cookies for the school sale, but the first batch burned and her little brother keeps asking for one.",
    "opening": "Hi, neighbor! My cookies are all black and the sale is tomorrow. Do you have any advice for me?",
    "ideas": ["Tell Rosie not to worry", "Offer a hand", "Say what the sale needs", "Ask about the recipe"],
    "said": ["I can lend you a hand with the oven.", "The next batch will be a piece of cake.", "Practice makes perfect, Rosie.", "Take it easy, sweetie."],
}
IDIOMS = ["lend a hand", "a piece of cake", "practice makes perfect", "take it easy"]


class Checks(unittest.TestCase):
    def test_good_passes(self):
        self.assertEqual(g.problems_of(GOOD, IDIOMS), [])

    def test_idiom_in_opening_is_a_problem(self):
        bad = {**GOOD, "opening": "Hi! Baking is a piece of cake, right? Can you help me today?"}
        self.assertTrue(any("must NOT already say" in p for p in g.problems_of(bad, IDIOMS)))

    def test_unsafe_word(self):
        bad = {**GOOD, "scenario": GOOD["scenario"] + " A scary ghost lives in the oven."}
        self.assertTrue(any("nine-year-old" in p for p in g.problems_of(bad, IDIOMS)))

    def test_said_must_match_idiom_form(self):
        bad = {**GOOD, "said": ["I lent you a hand.", *GOOD["said"][1:]]}
        self.assertTrue(any(p.startswith("said[0]") for p in g.problems_of(bad, IDIOMS)))

    def test_targets_are_derived_from_said(self):
        obj = dict(GOOD)
        self.assertEqual(g.problems_of(obj, IDIOMS), [])
        self.assertEqual(obj["targets"], ["lend … a hand", "piece of cake", "practice makes perfect", "take it easy"])

    def test_frame_must_not_contain_another_idiom(self):
        said = ["Dad can be a big cheese, but don't let him cut you down to size.", "Mum's the word, okay?", "He is the big cheese.", "Take it easy."]
        fr = g.frames_from(said, ["cut … down to size", "mums the word", "big cheese", "take it easy"], want=4)
        self.assertEqual([f["en"] for f in fr], ["Mum's the ___, okay?", "He is the big ___.", "Take it ___."])

    def test_frames_from_said(self):
        g.problems_of(GOOD, IDIOMS)
        fr = g.frames_from(GOOD["said"], GOOD["targets"])
        self.assertEqual(len(fr), 4)
        self.assertEqual(fr[0]["en"], "I can lend you a ___ with the oven.")
        for f, t in zip(fr, GOOD["targets"]):
            self.assertEqual(f["en"].count("___"), 1)
            self.assertFalse(g.phrase_used(t, f["en"]))

    def test_deadly_idioms_are_not_frames_and_do_not_fail_the_check(self):
        idioms = ["kill two birds with one stone", "take it easy", "piece of cake"]
        obj = {**GOOD, "said": ["We can kill two birds with one stone today.", "Take it easy, sweetie.", "The cookies are a piece of cake."], "targets": None}
        self.assertEqual(g.problems_of({**obj, "ideas": GOOD["ideas"]}, idioms, ["to get two things done", "relax", "very easy"]), [])
        fr = g.frames_from(obj["said"], ["kill two birds with one stone", "take it easy", "piece of cake"], idioms=idioms, meanings=["x", "y", "z"])
        self.assertEqual(len(fr), 2)
        self.assertFalse(any("kill" in f["en"] for f in fr))

    def test_said_must_not_say_someone(self):
        bad = {**GOOD, "said": ["I can lend someone a hand with the oven.", *GOOD["said"][1:]]}
        self.assertTrue(any("someone" in p for p in g.problems_of(bad, IDIOMS)))

    def test_vietnamese_rejected(self):
        bad = {**GOOD, "ideas": ["Tell Rosie không sao", *GOOD["ideas"][1:]]}
        self.assertTrue(any("English only" in p for p in g.problems_of(bad, IDIOMS)))


if __name__ == "__main__":
    unittest.main()
