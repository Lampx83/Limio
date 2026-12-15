import unittest
import tranh_lib as t

HIST = {"kind": "history", "title": "A 1914 origin", "paragraphs": ["The phrase comes from the term Dutch courage."], "sources": []}


class Slug(unittest.TestCase):
    def test_slug_is_the_lesson_number_and_the_idiom_without_punctuation(self):
        self.assertEqual(t.slug(6, "Don't judge a book"), "006-dont-judge-a-book")

    def test_slug_is_stable_for_curly_quotes(self):
        self.assertEqual(t.slug(12, "one’s own"), t.slug(12, "one's own"))


class SceneChecks(unittest.TestCase):
    def test_a_clean_scene_has_no_problems(self):
        self.assertEqual(t.scene_problems("A man pays a restaurant bill at a wooden counter, warm lamp light, a coin purse in his hand."), [])

    def test_text_in_the_picture_is_refused(self):
        self.assertTrue(t.scene_problems("A shop front with a sign that says OPEN and the word SALE in big letters."))

    def test_too_long_and_too_short_are_refused(self):
        self.assertTrue(t.scene_problems("A dog."))
        self.assertTrue(t.scene_problems("word " * 80))

    def test_a_child_near_danger_is_refused(self):
        self.assertTrue(t.scene_problems("A small boy climbs a tall tree beside a river, reaching for an apple on a high branch."))
        self.assertTrue(t.scene_problems("A girl stands next to a hot oven holding a tray of cookies in her hands."))

    def test_a_child_in_a_safe_scene_is_fine(self):
        self.assertEqual(t.scene_problems("A girl reads a picture book on a sofa, a cat asleep beside her, soft afternoon light."), [])

    def test_a_broken_answer_is_refused(self):
        self.assertTrue(t.scene_problems(""))
        self.assertTrue(t.scene_problems("{\"scene\": \"x\"}"))


class Clean(unittest.TestCase):
    def test_style_words_are_dropped_from_the_start_because_the_style_is_added_later(self):
        self.assertEqual(t.clean_scene("A hand-drawn ink and watercolour illustration of a man paying at a counter."), "A man paying at a counter.")
        self.assertEqual(t.clean_scene("Ink and watercolor scene: an old woman on a cart."), "An old woman on a cart.")

    def test_a_plain_scene_is_unchanged(self):
        self.assertEqual(t.clean_scene("A man pays at a counter."), "A man pays at a counter.")

    def test_documents_are_refused_because_they_come_out_with_garbled_writing(self):
        self.assertTrue(t.scene_problems("A man holds a paper receipt and a pen at a wooden counter, calm warm light, a small coin purse beside him."))
        self.assertTrue(t.scene_problems("A woman reads a handwritten letter at a kitchen table with a cup of tea and a candle burning nearby."))


class Prompt(unittest.TestCase):
    def test_a_history_prompt_tells_qwen_to_show_only_what_the_text_states(self):
        p = t.scene_prompt("Dutch courage", "courage from drinking", HIST)
        self.assertIn("ONLY what the text says", p)
        self.assertIn("Dutch courage", p)

    def test_a_words_prompt_asks_for_the_picture_in_the_words(self):
        p = t.scene_prompt("foot the bill", "pay", {**HIST, "kind": "words"})
        self.assertIn("picture the words make", p)

    def test_previous_faults_are_repeated_so_qwen_changes_the_scene(self):
        p = t.scene_prompt("x", "y", HIST, faults=["extra hand", "text in the sky"])
        self.assertIn("extra hand", p)
        self.assertIn("text in the sky", p)


class Fatal(unittest.TestCase):
    def test_only_wrong_anatomy_and_drawn_text_reject_a_picture_above_a_box(self):
        faults = [{"type": "body", "what": "extra hand"}, {"type": "logic", "what": "unclear idiom"}, {"type": "objects", "what": "x"}, {"type": "fantasy", "what": "y"}, {"type": "text", "what": "letters"}]
        self.assertEqual([f["type"] for f in t.fatal(faults)], ["body", "text"])

    def test_a_picture_with_only_logic_or_fantasy_remarks_is_accepted(self):
        self.assertEqual(t.fatal([{"type": "logic", "what": "a"}, {"type": "fantasy", "what": "b"}]), [])
        self.assertEqual(t.fatal([]), [])


class Items(unittest.TestCase):
    def test_only_lessons_from_six_with_an_origin_page_are_drawn(self):
        data = {"a": {"origin": HIST}, "b": {"more": {}}, "c": {"origin": HIST}}
        got = t.items([(5, "a", "m"), (6, "b", "m"), (7, "c", "m"), (8, "missing", "m")], data)
        self.assertEqual([i["idiom"] for i in got], ["c"])
        self.assertEqual(got[0]["slug"], "007-c")
        self.assertEqual(got[0]["origin"], HIST)


if __name__ == "__main__":
    unittest.main()
