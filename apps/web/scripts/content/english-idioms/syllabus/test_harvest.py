"""Tách khối theo thành ngữ từ bản xuất khoá: python3 -m unittest test_harvest"""
import unittest

from harvest import harvest

NAMES = ["keep up with the Joneses", "keep up appearances", "live beyond one's means", "live from hand to mouth"]


def h3(k, name):
    return f'<h3 id="muc-{k}-x" style="a">{k}. {name.replace(chr(39), "&#39;")}</h3>'


def question(key, kind, labels, correct, prompt="P"):
    return {"type": kind, "prompt": prompt, "explanation": "E " + key, "extra": {"manifestKey": key},
            "options": [{"label": l, "isCorrect": l == correct, "misconceptionId": None if l == correct else "m1", "orderIndex": n, "extra": None} for n, l in enumerate(labels)]}


def dump():
    body = '<nav>toc</nav><h2 id="muc-bon-thanh-ngu">Four idioms</h2>' + "".join(h3(k, n) + f"<p>section {k}</p>" for k, n in enumerate(NAMES, 1)) + '<h2 id="muc-on-nhanh">Quick review</h2><p>tail</p>'
    pairs = []
    for k, n in enumerate(NAMES, 1):
        pairs += [{"label": n, "isCorrect": False, "orderIndex": 2 * k, "extra": {"side": "left", "pairKey": f"p{k}"}},
                  {"label": f"meaning {k}", "isCorrect": False, "orderIndex": 2 * k + 1, "extra": {"side": "right", "pairKey": f"p{k}"}}]
    qs = [{"type": "matching", "prompt": "Match", "explanation": "x", "extra": {"manifestKey": "l05-match"}, "options": pairs}]
    for k, n in enumerate(NAMES, 1):
        qs.append(question(f"l05-s{k}", "mcq", NAMES, n, "Situation"))
        qs.append(question(f"l05-p{k}", "mcq", NAMES, n, "<p>Look at the picture</p>") if k == 1 else question(f"l05-t{k}", "true_false", ["True", "False"], "False"))
        qs.append(question(f"l05-g{k}", "fill_in", ["joneses"], "joneses"))
    return {"misconceptions": [{"id": "m1", "code": "confusable-idiom"}],
            "lessons": [{"id": "L5", "title": "Lesson 5 · Lifestyle", "isHidden": False,
                         "contentItems": [{"type": "richtext", "isHidden": False, "payload": {"html": body}}]}],
            "quizzes": [{"lessonId": "L5", "isHidden": True, "questions": []}, {"lessonId": "L5", "isHidden": False, "questions": qs}]}


def pool():
    return [{"id": f"l5-{k}", "i": n} for k, n in enumerate(NAMES, 1)]


class HarvestTest(unittest.TestCase):
    def test_each_idiom_gets_its_own_section_meaning_and_questions(self):
        blocks, missing = harvest(dump(), pool())
        self.assertEqual(missing, [])
        two = blocks["l5-2"]
        self.assertEqual(two["name"], "keep up appearances")
        self.assertEqual(two["html"], "<p>section 2</p>")
        self.assertEqual(two["meaning"], "meaning 2")
        self.assertEqual(two["situation"]["key"], "l05-s2")
        self.assertEqual(two["check"]["type"], "true_false")
        self.assertEqual(two["gap"]["answers"], ["joneses"])
        self.assertEqual(blocks["l5-4"]["html"], "<p>section 4</p>")

    def test_the_picture_question_is_taken_when_the_lesson_has_one(self):
        blocks, _ = harvest(dump(), pool())
        self.assertEqual(blocks["l5-1"]["check"]["key"], "l05-p1")
        self.assertEqual([o["misconception"] for o in blocks["l5-1"]["check"]["options"] if not o["isCorrect"]], ["confusable-idiom"] * 3)

    def test_an_idiom_without_a_live_lesson_is_reported_not_guessed(self):
        blocks, missing = harvest(dump(), pool() + [{"id": "moi-1", "i": "tough cookie"}])
        self.assertEqual(missing, ["moi-1"])
        self.assertNotIn("moi-1", blocks)

    def test_a_section_whose_heading_names_another_idiom_stops_the_run(self):
        wrong = pool()
        wrong[1]["i"] = "keep a low profile"
        with self.assertRaisesRegex(ValueError, "l5-2"):
            harvest(dump(), wrong)

    def test_curly_and_straight_apostrophes_are_the_same_name(self):
        curly = pool()
        curly[2]["i"] = "live beyond one’s means"
        self.assertIn("l5-3", harvest(dump(), curly)[0])


class PositionTest(unittest.TestCase):
    def test_a_live_six_idiom_course_is_read_by_the_positions_of_the_current_syllabus(self):
        d = dump()
        for q in d["quizzes"][1]["questions"]:
            q["extra"]["manifestKey"] = q["extra"]["manifestKey"].replace("l05-", "n005-")
        ids = ["moi-1", "l9-2", "l40-4", "l7-1"]
        items = [{"id": i, "i": n} for i, n in zip(ids, NAMES)]
        blocks, missing = harvest(d, items, where={i: (5, k) for k, i in enumerate(ids, 1)})
        self.assertEqual(missing, [])
        self.assertEqual(blocks["moi-1"]["html"], "<p>section 1</p>")
        self.assertEqual(blocks["l7-1"]["gap"]["key"], "n005-g4")


if __name__ == "__main__":
    unittest.main()
