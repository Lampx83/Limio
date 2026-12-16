"""Ghép đề cương 6 cụm thành chặng, bài và câu hỏi: python3 -m unittest test_compose"""
import json
import re
import unittest

from compose import books_intro, compose, intro, new_block, rebuild, reviewed, reviewed_lessons, reword, topic_lesson


def block(i):
    name = f"idiom {i}"
    return {"name": name, "meaning": f"meaning {i}",
            "html": f'<figure><img src="/img/{i}.webp"></figure><p><strong>{name}</strong> — meaning {i}.</p><p><strong>Example</strong></p><ul style="x"><li style="y">Example of {name}.</li><li>Two {i}.</li></ul>',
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
    text["modules"] = {str(c): f"Name {c}" for c in range(1, n // 5 + 2)}
    return lessons, blocks, text


class ShorterLessonsInTheExtraBook(unittest.TestCase):
    """Book 36 «Extra» (thầy 15/12): chín cụm còn thiếu so với QQEnglish, chia bài 5 và bài 4."""

    def lesson(self, n):
        lessons, blocks, text = course(1)
        lesson = {**lessons[0], "idioms": lessons[0]["idioms"][:n]}
        return topic_lesson(lesson, [blocks[i["id"]] for i in lesson["idioms"]], text["lessons"]["1"])

    def test_the_lesson_says_how_many_idioms_it_really_has(self):
        for n, word in ((4, "four"), (5, "five"), (6, "six")):
            html = json.dumps(self.lesson(n), ensure_ascii=False)
            self.assertIn(f"Explain the meaning of the {word} idioms", html)
            self.assertIn(f"{word.capitalize()} idioms", html)
            self.assertNotIn("Six idioms" if n != 6 else "Four idioms", html)

    def test_every_quiz_question_of_a_four_idiom_lesson_has_four_choices_from_it(self):
        quiz = self.lesson(4)["quiz"]
        named = [q for q in quiz["questions"] if q["type"] == "mcq"]
        self.assertTrue(named)
        for q in named:
            self.assertEqual(len({o["label"] for o in q["options"]}), 4)


class ComposeTest(unittest.TestCase):
    def setUp(self):
        self.lessons, self.blocks, self.text = course()
        self.out = compose(self.lessons, self.blocks, self.text)
        self.first = self.out["modules"][0]["lessons"][0]

    def test_books_of_five_lessons_each_with_a_review_and_the_last_takes_the_leftover(self):
        titles = [[l["title"] for l in m["lessons"]] for m in self.out["modules"]]
        self.assertEqual(len(titles), 2)
        self.assertEqual(titles[0], [f"Lesson {k} · Title {k}" for k in range(1, 6)] + ["Book 1 review"])
        self.assertEqual(titles[1], [f"Lesson {k} · Title {k}" for k in range(6, 12)] + ["Book 2 review", "Mastery test · Lessons 1–11"])
        self.assertEqual(self.out["modules"][0]["title"], "Book 1: Name 1")
        # «4 parts» trong mục tiêu bài là bốn phần của một bài, vẫn đúng; nhóm 5 bài thì phải gọi là book
        self.assertNotRegex(json.dumps([self.out["modules"], self.out["course"]]), r"(?i)\b(earlier|every|weakest|this|each) parts?\b|\bPart \d")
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

    def test_question_text_never_keeps_html_codes_from_the_old_course(self):
        self.blocks["l1-1"]["situation"]["prompt"] = "Situation: &quot;It rained.&quot; Which idiom fits best?"
        self.blocks["l1-2"]["check"]["explanation"] = "Incorrect: &quot;x&quot; &amp; y."
        qs = compose(self.lessons, self.blocks, self.text)["modules"][0]["lessons"][0]["quiz"]["questions"]
        self.assertEqual(qs[1]["prompt"], 'Situation: "It rained." Which idiom fits best?')
        self.assertIn('Incorrect: "x" & y.', [q["explanation"] for q in qs])

    def test_each_flashcard_carries_its_situation_without_the_asking_words(self):
        self.blocks["l1-1"]["situation"]["prompt"] = "Situation: “Your friend panics before a test.” — which idiom fits best?"
        self.blocks["l1-2"]["situation"]["prompt"] = "Situation: 'He paid a lot.' — Which idiom describes this best?"
        out = compose(self.lessons, self.blocks, self.text)["modules"][0]["lessons"][0]
        cards = next(c for c in out["contents"] if isinstance(c, dict) and c["type"] == "vocab_list")["payload"]["items"]
        by = {c["term"]: c.get("situation") for c in cards}
        self.assertEqual(by[self.blocks["l1-1"]["name"]], "Your friend panics before a test.")
        self.assertEqual(by[self.blocks["l1-2"]["name"]], "He paid a lot.")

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


def live(lessons, blocks, text):
    """Bản xuất giả của khoá đang chạy: dựng từ đề cương rồi đóng vai cơ sở dữ liệu."""
    out = compose(lessons, blocks, text)
    dump = {"misconceptions": [{"id": c, "code": c} for c in ("confusable-idiom", "idiom-misuse", "meaning-mixup")], "lessons": [], "quizzes": []}
    for m, module in enumerate(out["modules"]):
        for k, lesson in enumerate(module["lessons"]):
            lid = f"L{m}.{k}"
            items = [{"id": f"{lid}c{j}", "type": "richtext", "isHidden": False, "payload": {"html": h}} for j, h in enumerate(lesson["contents"]) if isinstance(h, str)]
            dump["lessons"].append({"id": lid, "title": lesson["title"], "isHidden": False, "contentItems": items})
            questions = []
            for q in lesson["quiz"]["questions"]:
                if q["type"] == "matching":
                    options = [{"label": p[side], "isCorrect": False, "orderIndex": 2 * n + i, "extra": {"side": side, "pairKey": f"p{n}"}}
                               for n, p in enumerate(q["pairs"]) for i, side in enumerate(("left", "right"))]
                elif q["type"] == "fill_in":
                    options = [{"label": a, "isCorrect": True, "orderIndex": n} for n, a in enumerate(q["answers"])]
                else:
                    options = [{"label": o["label"], "isCorrect": o["isCorrect"], "misconceptionId": o.get("misconception"), "orderIndex": n} for n, o in enumerate(q["options"])]
                questions.append({"type": q["type"], "prompt": q["prompt"], "explanation": q["explanation"], "extra": {"manifestKey": q["key"]}, "options": options})
            dump["quizzes"].append({"lessonId": lid, "isHidden": False, "questions": questions})
    dump["lessons"].insert(0, {"id": "S", "title": "Start here · Welcome", "isHidden": False, "description": "Hello.",
                               "contentItems": [{"id": "Sc", "type": "richtext", "isHidden": False, "payload": {"html": "<div><strong>About the sources</strong> x</div>" + BooksIntroTest.OLD}}]})
    return dump


class RebuildTest(unittest.TestCase):
    def setUp(self):
        self.lessons, self.blocks, self.text = course()
        for lesson in self.lessons:
            for i in lesson["idioms"]:
                i["m"] = self.blocks[i["id"]]["meaning"]
        self.dump = live(self.lessons, self.blocks, self.text)
        ids = [i for l in self.lessons for i in l["idioms"]]
        ids = ids[::-1]
        self.new = [{"n": k + 1, "title": f"New {k + 1}", "idioms": ids[6 * k:6 * k + 6]} for k in range(11)]
        self.pool = [{"id": i["id"], "i": i["i"], "m": i["m"]} for i in ids]
        self.out = rebuild(self.dump, self.pool, self.lessons, self.new, self.text, tag="e")

    def test_each_idiom_moves_with_its_pictures_into_the_new_lesson(self):
        first = self.out["modules"][0]["lessons"][0]
        self.assertEqual(first["title"], "Lesson 1 · New 1")
        for idiom in self.new[0]["idioms"]:
            self.assertIn(self.blocks[idiom["id"]]["html"].split("</figure>")[0], first["contents"][1])

    def test_question_keys_are_new_so_the_import_cannot_be_mistaken_for_the_old_one(self):
        keys = [q["key"] for m in self.out["modules"] for l in m["lessons"] for q in l["quiz"]["questions"]]
        old = {q["extra"]["manifestKey"] for quiz in self.dump["quizzes"] for q in quiz["questions"]}
        self.assertEqual(len(keys), len(set(keys)))
        self.assertFalse(set(keys) & old)
        self.assertEqual(keys[0], "e001-match")

    def test_the_introduction_keeps_its_text_and_speaks_of_books(self):
        self.assertEqual(self.out["intro"]["lessonId"], "S")
        self.assertEqual(self.out["intro"]["html"], books_intro(self.out["intro"]["from"]))
        self.assertEqual(self.out["intro"]["description"], "Hello.")

    def test_each_idiom_gains_its_third_example_in_the_lesson(self):
        third = {i["id"]: f"A third {i['i']} sentence." for i in self.pool}
        out = rebuild(self.dump, self.pool, self.lessons, self.new, self.text, tag="e", third=third)
        body = out["modules"][0]["lessons"][0]["contents"][1]
        for idiom in self.new[0]["idioms"]:
            self.assertIn(f"A third {idiom['i']} sentence.</li></ul>", body)

    def test_an_idiom_that_cannot_be_found_in_the_live_course_stops_the_run(self):
        with self.assertRaisesRegex(ValueError, "lạc"):
            rebuild(self.dump, self.pool + [{"id": "lạc", "i": "x", "m": "y"}], self.lessons, self.new, self.text, tag="e")


class BooksIntroTest(unittest.TestCase):
    OLD = "<td>Each part</td><td>after every 10 parts (50 lessons)</td> each block of 10 parts takes; Review lessons mix in idioms from earlier parts for spaced practice"

    def test_the_road_ahead_speaks_of_books_and_can_be_run_again(self):
        new = books_intro(self.OLD)
        self.assertNotRegex(new, r"\bparts?\b")
        for phrase in ("Each book", "every 10 books", "block of 10 books", "earlier books"):
            self.assertIn(phrase, new)
        self.assertEqual(books_intro(new), new)

    def test_an_introduction_that_lost_a_phrase_stops_the_rebuild(self):
        with self.assertRaisesRegex(ValueError, "Each part"):
            books_intro("<p>Something else.</p>")


if __name__ == "__main__":
    unittest.main()
