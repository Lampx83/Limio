import unittest

from soat_tranh import parse, verdict


class Parse(unittest.TestCase):
    def test_reads_the_faults_out_of_a_fenced_answer(self):
        answer = '```json\n{"seen": "a man with two cups", "faults": [{"type": "objects", "what": "two cups in one scene"}]}\n```'
        self.assertEqual(parse(answer), [{"type": "objects", "what": "two cups in one scene"}])

    def test_a_clean_picture_has_no_faults(self):
        self.assertEqual(parse('{"seen": "a fox", "faults": []}'), [])

    def test_an_unreadable_answer_is_not_the_same_as_clean(self):
        self.assertIsNone(parse("I think it looks fine."))
        self.assertIsNone(parse('{"seen": "cut off'))

    def test_unknown_kinds_of_fault_are_ignored(self):
        self.assertEqual(parse('{"faults": [{"type": "style", "what": "brown"}, {"type": "body", "what": "three feet"}]}'),
                         [{"type": "body", "what": "three feet"}])


class Verdict(unittest.TestCase):
    def test_broken_anatomy_objects_logic_or_lettering_means_redraw(self):
        for kind in ("body", "objects", "logic", "text"):
            self.assertEqual(verdict([{"type": kind, "what": "x"}]), "hong")

    def test_a_deliberately_impossible_scene_is_listed_apart(self):
        self.assertEqual(verdict([{"type": "fantasy", "what": "metal balloon"}]), "phi-thuc-te")
        self.assertEqual(verdict([{"type": "fantasy", "what": "x"}, {"type": "body", "what": "y"}]), "hong")

    def test_no_faults_passes(self):
        self.assertEqual(verdict([]), "dat")


if __name__ == "__main__":
    unittest.main()
