"""Đổi tên cụm bỏ đi: python3 -m unittest test_thay_cum"""
import unittest

from thay_cum import find_section, fix_match, fix_question, fix_speak, is_about, new_section, rename_html

SWAP = ("in a hurry", "in the blink of an eye", "needing to do something quickly", "extremely quickly")


class RenameTest(unittest.TestCase):
    def test_a_cell_or_heading_that_is_just_the_idiom_is_renamed(self):
        body = '<h3 id="muc-4-in-a-hurry" a="1">4. in a hurry</h3><td>in a hurry</td><td>needing to do something quickly.</td><li><strong>In a hurry</strong></li>'
        out = rename_html(body, SWAP)
        self.assertEqual(out, '<h3 id="muc-4-in-the-blink-of-an-eye" a="1">4. in the blink of an eye</h3><td>in the blink of an eye</td>'
                              '<td>extremely quickly.</td><li><strong>In the blink of an eye</strong></li>')

    def test_ordinary_sentences_keep_the_words(self):
        body = "<li>She left in a hurry and forgot her bag.</li>"
        self.assertEqual(rename_html(body, SWAP), body)

    def test_a_longer_idiom_containing_the_old_one_is_untouched(self):
        swap = ("draw a line", "draw the line", "to set a limit", "to set a limit on what you will do")
        body = '<td>draw a line in the sand</td><li>Explain "draw a line in the sand".</li>'
        self.assertEqual(rename_html(body, swap), body)

    def test_quoted_mentions_are_renamed(self):
        self.assertEqual(rename_html("<p>The idiom “in a hurry” is common.</p>", SWAP), "<p>The idiom “in the blink of an eye” is common.</p>")

    def test_the_goal_list_is_renamed_item_by_item(self):
        body = "<li>Explain the meaning of the six idioms: wait and see, in a hurry, go with the flow.</li>"
        self.assertEqual(rename_html(body, SWAP), "<li>Explain the meaning of the six idioms: wait and see, in the blink of an eye, go with the flow.</li>")

    def test_same_wording_only_changes_the_meaning(self):
        swap = ("loaded for bear", "loaded for bear", "having plenty of money", "ready for a fight")
        self.assertEqual(rename_html("<td>loaded for bear</td><td>having plenty of money</td>", swap), "<td>loaded for bear</td><td>ready for a fight</td>")


class QuestionTest(unittest.TestCase):
    def test_another_lessons_question_keeps_its_ordinary_words(self):
        q = {"id": "q", "type": "mcq", "prompt": "Situation: 'He was in a hurry to catch the bus.' — Which idiom describes this best?", "explanation": None,
             "options": [{"id": "a", "label": "miss the boat", "isCorrect": True, "misconceptionId": None}]}
        self.assertIsNone(fix_question(q, [({"i": "in the blink of an eye"}, SWAP)]))

    def test_a_wrong_choice_naming_the_old_idiom_is_renamed(self):
        q = {"id": "q", "type": "mcq", "prompt": "Which idiom means waiting?", "explanation": None,
             "options": [{"id": "a", "label": "wait and see", "isCorrect": True, "misconceptionId": None},
                         {"id": "b", "label": "in a hurry", "isCorrect": False, "misconceptionId": "m"}]}
        got = fix_question(q, [({"i": "in the blink of an eye"}, SWAP)])
        self.assertEqual([o["label"] for o in got["options"]], ["wait and see", "in the blink of an eye"])


    def test_a_matching_pair_shows_the_new_meaning_even_if_the_old_one_was_worded_differently(self):
        side = lambda i, label, side_, key: {"id": i, "label": label, "isCorrect": False, "misconceptionId": None, "extra": {"side": side_, "pairKey": key}}
        q = {"id": "q", "type": "matching", "prompt": "Match each idiom with its meaning.", "explanation": None,
             "options": [side("a", "in a hurry", "left", "p1"), side("b", "wait and see", "left", "p2"), side("c", "to wait", "right", "p2"), side("d", "very sharp", "right", "p1")]}
        got = fix_question(q, [({"i": "in the blink of an eye", "m": "extremely quickly"}, SWAP)])
        self.assertEqual([o["label"] for o in got["options"]], ["in the blink of an eye", "wait and see", "to wait", "extremely quickly"])


class AboutTest(unittest.TestCase):
    def check(self, prompt, explanation, name):
        return is_about({"type": "true_false", "prompt": prompt, "explanation": explanation, "options": []}, name)

    def test_a_true_false_question_naming_the_idiom_without_quotes_is_about_it(self):
        self.assertTrue(self.check("Is the following sentence using the idiom take a seat correctly?\nShe took a seat.",
                                   "Correct: a polite order. take a seat means: please sit down.", "take a seat"))

    def test_ordinary_words_in_another_idioms_explanation_do_not_count(self):
        self.assertFalse(self.check("Is the following sentence using the idiom 'drop the ball' correctly?",
                                    "'drop the ball' means: to make a mistake or fail to do something.", "make a mistake"))

    def test_a_longer_idiom_does_not_count(self):
        self.assertFalse(self.check("Is the following sentence using the idiom draw a line in the sand correctly?",
                                    "draw a line in the sand means: setting a limit.", "draw a line"))


class MatchTest(unittest.TestCase):
    def test_the_choice_paired_with_a_new_idiom_shows_its_meaning(self):
        body = ('<ol data-match-items="1"><li data-key="m1" a="1"><strong>wait and see</strong></li><li data-key="m2"><strong>foot the bill</strong></li></ol>'
                '<ol data-match-choices="1"><li data-key="m2" b="2">sharp as a blade</li><li data-key="m1">to wait</li></ol>')
        out = fix_match(body, [ENTRY])
        self.assertIn('<li data-key="m2" b="2">pay the cost of something</li><li data-key="m1">to wait</li>', out)
        self.assertIn('<strong>foot the bill</strong>', out)

    def test_two_blocks_keep_their_own_keys(self):
        one = '<ol data-match-items="1"><li data-key="m1"><strong>foot the bill</strong></li></ol><ol data-match-choices="1"><li data-key="m1">old</li></ol>'
        two = '<ol data-match-items="1"><li data-key="m1"><strong>wait and see</strong></li></ol><ol data-match-choices="1"><li data-key="m1">to wait</li></ol>'
        self.assertEqual(fix_match(one + two, [ENTRY]), one.replace(">old<", ">pay the cost of something<") + two)


    def test_the_meaning_cell_after_a_new_idiom_in_a_table_is_updated(self):
        body = '<tr><td>156</td><td a="1">foot the bill</td><td b="2">sharp as a blade</td></tr><tr><td>wait and see</td><td>to wait</td></tr>'
        self.assertEqual(fix_match(body, [ENTRY]), body.replace(">sharp as a blade<", ">pay the cost of something<"))

    def test_a_cell_that_already_says_the_new_meaning_is_left_alone(self):
        body = "<tr><td><strong>foot the bill</strong></td><td>Pay the cost of something.</td></tr>"
        self.assertEqual(fix_match(body, [ENTRY]), body)


class SpeakTest(unittest.TestCase):
    def test_the_task_and_sample_answer_are_replaced(self):
        body = '<div><strong>3-minute challenge:</strong> Old task?</div></aside><p>compare it with the suggestion: <em style="x">Old answer.</em></p>'
        self.assertEqual(fix_speak(body, "New task?", "New answer."),
                         '<div><strong>3-minute challenge:</strong> New task?</div></aside><p>compare it with the suggestion: <em style="x">New answer.</em></p>')


ENTRY = {"id": "tm-1", "i": "foot the bill", "m": "pay the cost of something", "register": "informal · verb phrase", "ipa": "/ˌfʊt ðə ˈbɪl/",
         "examples": ["Dad will foot the bill tonight.", "Who is going to foot the bill?"], "third": "The club will foot the bill for our shirts.",
         "tipKind": "memory", "tip": "The person at the foot of the bill signs and pays it.", "situation": "Mia pays for everyone's lunch after the game.",
         "sentence": "I will foot the bill, so you pay nothing.", "isCorrect": True, "why": "Paying so others pay nothing is footing the bill.",
         "gap": "My aunt offered to ____ the bill.", "gapAnswers": ["foot"]}
SOUND = '<p style="a"><audio controls src="/old.mp4">no audio</audio></p>'


class SectionTest(unittest.TestCase):
    def rebuilt(self, picture, ipa='<p data-ipa="1" lang="en-fonipa" style="i">/old/</p>'):
        body = f'<h3 id="muc-2-make-a-fortune" s="1">2. make a fortune</h3>{ipa}{picture}{SOUND}<p>old text</p><h2 id="next">Next</h2>'
        return new_section(body, *find_section(body, "make a fortune"), ENTRY)

    def test_the_picture_frame_is_kept_and_points_at_the_new_file(self):
        out = self.rebuilt('<figure style="f"><img src="/old.webp" alt="make a fortune" loading="lazy"></figure>')
        self.assertIn('<figure style="f"><img src="{{IMG:tm-1}}" alt="foot the bill" loading="lazy"></figure>', out)
        self.assertNotIn("/old", out)
        self.assertTrue(out.endswith('<h2 id="next">Next</h2>'))

    def test_the_pronunciation_line_sits_under_the_new_title(self):
        out = self.rebuilt('<figure><img src="/old.webp" alt="x"></figure>')
        self.assertRegex(out, r'2\. foot the bill</h3><p data-ipa="1" lang="en-fonipa" style="i">/ˌfʊt ðə ˈbɪl/</p><figure>')

    def test_a_word_history_box_goes_at_the_end_of_the_section(self):
        body = f'<h3 id="muc-2-make-a-fortune">2. make a fortune</h3>{SOUND}<h2 id="n">Next</h2>'
        out = new_section(body, *find_section(body, "make a fortune"), {**ENTRY, "history": '<aside data-nguon-goc="1">h</aside>'})
        self.assertTrue(out.endswith('<aside data-nguon-goc="1">h</aside><h2 id="n">Next</h2>'))

    def test_a_section_without_a_picture_gets_one(self):
        out = self.rebuilt("")
        self.assertIn('<img src="{{IMG:tm-1}}" alt="Illustration: foot the bill"', out)

    def test_a_film_of_the_old_idiom_is_replaced_by_the_new_picture(self):
        out = self.rebuilt('<figure style="f"><video poster="/p.jpg" data-watch-key="bai604d" data-picture="/d.webp" src="/v.mp4"></video></figure>')
        self.assertNotIn("<video", out)
        self.assertNotIn("bai604d", out)
        self.assertIn('<img src="{{IMG:tm-1}}"', out)


if __name__ == "__main__":
    unittest.main()
