"""Ghép đề cương 6 cụm thành chặng, bài và câu hỏi: python3 -m unittest test_compose"""
import re
import unittest

from compose import compose, intro, new_block, reviewed, reviewed_lessons, reword


def block(i):
    name = f"idiom {i}"
    return {"name": name, "meaning": f"meaning {i}",
            "html": f'<figure><img src="/img/{i}.webp"></figure><p><strong>{name}</strong> — meaning {i}.</p><ul style="x"><li style="y">Example of {name}.</li><li>Two {i}.</li></ul>',
            "situation": {"key": "l01-s1", "type": "mcq", "prompt": f"Situation {i}", "explanation": f"Answer: “{name}” — meaning {i}.",
                          "options": [{"label": name, "isCorrect": True}, {"label": "old a", "isCorrect": False, "misconception": "confusable-idiom"}]},
            "check": {"key": "l01-t1", "type": "true_false", "prompt": f"Does it use {name}?", "explanation": "No.",
                      "options": [{"label": "True", "isCorrect": False, "misconception": "idiom-misuse"}, {"label": "False", "isCorrect": True}]},
            "gap": {"key": "l01-g1", "type": "fill_in", "prompt": "idiom ____", "explanation": "x", "answers": [str(i)]}}


def course(n=11):
    lessons, blocks, text = [], {}, {"lessons": {}, "modules": {}, "idioms": {}}
    for k in range(1, n + 1):
        ids = [f"l{k}-{j}" for j in range(1, 7)]
        for j, i in enumerate(ids):
            blocks[i] = block(k * 10 + j)
        lessons.append({"n": k, "title": f"Title {k}", "idioms": [{"id": i, "i": blocks[i]["name"]} for i in ids]})
        text["lessons"][str(k)] = {"description": f"About {k}", "summary": ["first point", "second point"], "speak": "Say it.", "sample": "I say it."}
    text["modules"] = {str(c): f"Part Name {c}" for c in range(1, n // 5 + 2)}
    return lessons, blocks, text


class ComposeTest(unittest.TestCase):
    def setUp(self):
        self.lessons, self.blocks, self.text = course()
        self.out = compose(self.lessons, self.blocks, self.text)
        self.first = self.out["modules"][0]["lessons"][0]

    def test_parts_of_five_lessons_each_with_a_review_and_the_last_takes_the_leftover(self):
        titles = [[l["title"] for l in m["lessons"]] for m in self.out["modules"]]
        self.assertEqual(len(titles), 2)
        self.assertEqual(titles[0], [f"Lesson {k} · Title {k}" for k in range(1, 6)] + ["Review 1"])
        self.assertEqual(titles[1], [f"Lesson {k} · Title {k}" for k in range(6, 12)] + ["Review 2", "Mastery test · Lessons 1–11"])
        self.assertEqual(self.out["modules"][0]["title"], "Part Name 1")
        self.assertEqual(self.out["modules"][0]["description"], "Lessons 1–5 · 30 idioms.")

    def test_a_lesson_has_six_numbered_sections_guess_first_then_flashcards_and_speaking(self):
        goals, body, cards, speak, summary = self.first["contents"]
        self.assertEqual(re.findall(r'<h3 id="muc-(\d)-[^"]*"[^>]*>(\d)\. ', body), [(str(k), str(k)) for k in range(1, 7)])
        self.assertIn('<h3 id="muc-1-idiom-10"', body)
        self.assertEqual(len(re.findall(r'data-key="m\d"', body)), 12)
        self.assertRegex(body, r'<h2 id="muc-on-nhanh".*</h2>$')
        self.assertEqual(cards["type"], "vocab_list")
        self.assertIn('id="muc-noi-thu-viet-thu"', speak)
        self.assertIn("Say it.", speak)
        self.assertIn("second point", summary)
        self.assertNotRegex(" ".join(c for c in self.first["contents"] if isinstance(c, str)), r"(?i)\bfour\b")

    def test_flashcards_carry_the_six_idioms_with_example_audio_and_a_stable_id(self):
        self.blocks["l1-1"]["html"] = '<p><audio controls preload="none" src="/api/lesson-media/videos/a.mp4">x</audio></p>' + self.blocks["l1-1"]["html"]
        cards = lambda: compose(self.lessons, self.blocks, self.text)["modules"][0]["lessons"][0]["contents"][2]["payload"]
        first, second = cards()["items"][:2]
        self.assertEqual(len(cards()["items"]), 6)
        self.assertEqual((first["term"], first["meaning"], first["example"], first["audioUrl"]), ("idiom 10", "meaning 10", "Example of idiom 10.", "/api/lesson-media/videos/a.mp4"))
        self.assertNotIn("audioUrl", second)
        self.assertRegex(first["id"], r"^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$")
        self.assertEqual(cards()["items"][0]["id"], first["id"])
        self.assertEqual(len({i["id"] for m in self.out["modules"] for l in m["lessons"] for c in l["contents"] if isinstance(c, dict) for i in c["payload"]["items"]}), 66)

    def test_guess_choices_are_shuffled(self):
        choices = self.first["contents"][1].split('data-match-choices="1"')[1].split("</ol>")[0]
        self.assertNotEqual(re.findall(r'data-key="(m\d)"', choices), [f"m{k}" for k in range(1, 7)])

    def test_the_quiz_has_a_six_pair_match_and_three_questions_per_idiom_with_options_from_this_lesson(self):
        qs = self.first["quiz"]["questions"]
        self.assertEqual(len(qs), 19)
        self.assertEqual(len(qs[0]["pairs"]), 6)
        self.assertEqual([q["key"] for q in qs[1:4]], ["n001-s1", "n001-s2", "n001-s3"])
        names = {self.blocks[f"l1-{j}"]["name"] for j in range(1, 7)}
        for j, q in enumerate(qs[1:7], 1):
            labels = [o["label"] for o in q["options"]]
            self.assertEqual(len(set(labels)), 4)
            self.assertLessEqual(set(labels), names)
            self.assertEqual([o["label"] for o in q["options"] if o["isCorrect"]], [self.blocks[f"l1-{j}"]["name"]])
        self.assertEqual({q["key"][:6] for q in qs[7:13]}, {"n001-t"})
        self.assertEqual(len({q["key"] for q in qs}), 19)

    def test_a_picture_question_keeps_its_picture_and_takes_this_lessons_names(self):
        self.blocks["l1-2"]["check"] = {"key": "l01-p2", "type": "mcq", "prompt": '<p>Look</p><img src="/p.webp">', "explanation": "e",
                                        "options": [{"label": self.blocks["l1-2"]["name"], "isCorrect": True}, {"label": "gone", "isCorrect": False}]}
        qs = compose(self.lessons, self.blocks, self.text)["modules"][0]["lessons"][0]["quiz"]["questions"]
        picture = next(q for q in qs if q["key"] == "n001-p2")
        self.assertIn("/p.webp", picture["prompt"])
        self.assertNotIn("gone", [o["label"] for o in picture["options"]])
        self.assertEqual(len(picture["options"]), 4)

    def test_review_and_mastery_quizzes_ask_meanings_and_keep_keys_unique(self):
        review, exam = self.out["modules"][1]["lessons"][-2:]
        self.assertEqual(review["quiz"]["passThresholdPct"], 80)
        self.assertTrue(review["quiz"]["requireConfidence"])
        kinds = [q["key"].split("-")[1][0] for q in review["quiz"]["questions"]]
        self.assertEqual((kinds.count("m"), kinds.count("b"), kinds.count("x"), kinds.count("g")), (1, 12, 5, 6))
        self.assertEqual(len([q for q in exam["quiz"]["questions"] if "-m" in q["key"]]), 11)
        keys = [q["key"] for m in self.out["modules"] for l in m["lessons"] for q in l["quiz"]["questions"]]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertIn("idiom 60", review["contents"][1])


class ExplanationTest(unittest.TestCase):
    def test_an_explanation_never_defines_an_idiom_by_its_own_name(self):
        lessons, blocks, text = course()
        blocks["l1-1"]["check"]["explanation"] = "Incorrect: nothing spread. 'idiom 10' means: idiom 10."
        blocks["l1-2"]["check"]["explanation"] = "Correct: yes. “idiom 11” means: idiom 11."
        qs = compose(lessons, blocks, text)["modules"][0]["lessons"][0]["quiz"]["questions"]
        got = {q["key"]: q["explanation"] for q in qs}
        self.assertEqual(got["n001-t1"], "Incorrect: nothing spread. 'idiom 10' means: meaning 10.")
        self.assertEqual(got["n001-t2"], "Correct: yes. “idiom 11” means: meaning 11.")


class RewordTest(unittest.TestCase):
    def test_a_rewritten_meaning_replaces_the_old_one_everywhere(self):
        new = reword(block(7), "a fresh wording of it")
        self.assertEqual(new["meaning"], "a fresh wording of it")
        self.assertNotIn("meaning 7", new["html"] + new["situation"]["explanation"])
        self.assertIn("a fresh wording of it", new["html"])

    def test_a_section_that_does_not_show_the_old_meaning_stops_the_run(self):
        broken = block(7)
        broken["html"] = "<p>something else</p>"
        with self.assertRaises(ValueError):
            reword(broken, "new")


class NewBlockTest(unittest.TestCase):
    def test_an_idiom_without_a_live_block_is_built_from_the_new_text_without_pictures(self):
        text = {"register": "informal · noun", "examples": ["He is a tough cookie.", "A tough cookie wins."], "tipKind": "trap", "tip": "Keep it singular.",
                "situation": "She rebuilt the shop.", "sentence": "A tough cookie cried at once.", "isCorrect": False, "why": "Crying is not strength.",
                "gap": "tough ____", "gapAnswers": ["cookie"]}
        b = new_block("tough cookie", "a strong person", text)
        self.assertNotIn("<img", b["html"])
        self.assertIn("a strong person.", b["html"])
        self.assertIn("Common trap", b["html"])
        self.assertEqual([o["isCorrect"] for o in b["check"]["options"]], [False, True])
        self.assertEqual(b["gap"]["answers"], ["cookie"])


class ReviewedTest(unittest.TestCase):
    def test_hand_corrections_win_and_a_text_still_breaking_a_rule_stops_the_run(self):
        good = {"register": "informal · noun phrase", "examples": ["He is a tough cookie.", "A tough cookie wins."], "tipKind": "tip", "tip": "Picture a biscuit that will not break however hard you press.",
                "situation": "She rebuilt the shop after the flood and opened it again the following month.", "sentence": "A tough cookie cried at once.", "isCorrect": False, "why": "No.",
                "gap": "tough ____s", "gapAnswers": ["cookie"]}
        items = [{"id": "moi-1", "i": "tough cookie"}]
        with self.assertRaisesRegex(ValueError, "moi-1"):
            reviewed({"moi-1": good}, {}, items, ["moi-1"])
        self.assertEqual(reviewed({"moi-1": good}, {"moi-1": {"gap": "tough ____"}}, items, ["moi-1"])["moi-1"]["gap"], "tough ____")


class RewordDefinitionLineTest(unittest.TestCase):
    def test_a_definition_line_worded_differently_from_the_quiz_meaning_is_still_replaced(self):
        b = block(7)
        b["html"] = '<p><strong>idiom 7</strong> — a fuller wording than the quiz uses.</p><p>keep me.</p>'
        self.assertEqual(reword(b, "new sense.")["html"], '<p><strong>idiom 7</strong> — new sense.</p><p>keep me.</p>')
        b["html"] = "<p>no definition line at all</p>"
        with self.assertRaises(ValueError):
            reword(b, "new sense")


class OldPhrasingTest(unittest.TestCase):
    def test_older_wordings_left_in_quiz_explanations_are_replaced_as_well(self):
        b = block(3)
        b["check"]["explanation"] = "Incorrect: it means an older wording, so no."
        self.assertEqual(reword(b, "new sense", ["an older wording"])["check"]["explanation"], "Incorrect: it means new sense, so no.")


class ReviewedLessonsTest(unittest.TestCase):
    def test_hand_corrections_replace_whole_fields_and_a_lesson_still_breaking_a_rule_stops_the_run(self):
        good = {"description": "These idioms help you talk about news that travels fast at school.", "summary": ["Rumours spread like wildfire in small towns.", "Some people prefer to beat around the bush."],
                "speak": "Describe a time gossip spread fast in your life.", "sample": "The news spread like wildfire at school yesterday afternoon."}
        fixed = reviewed_lessons({"1": good}, {"1": {"sample": "I heard it through the grapevine before the bell even rang."}})
        self.assertEqual(fixed["1"]["sample"], "I heard it through the grapevine before the bell even rang.")
        self.assertEqual(fixed["1"]["speak"], good["speak"])
        with self.assertRaisesRegex(ValueError, "bài 1"):
            reviewed_lessons({"1": good}, {"1": {"summary": ["one"]}})
        with self.assertRaisesRegex(ValueError, "bài 2"):
            reviewed_lessons({"1": good}, {"2": {"sample": "x"}})


class IntroTest(unittest.TestCase):
    def test_the_introduction_is_updated_and_a_missing_passage_stops_the_run(self):
        with self.assertRaises(ValueError):
            intro("<p>nothing to change</p>")


if __name__ == "__main__":
    unittest.main()
