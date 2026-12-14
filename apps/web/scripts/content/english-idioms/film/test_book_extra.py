"""Book 36 «Extra» chỉ có hai bài (5 và 4 cụm): python3 -m unittest test_book_extra"""
import unittest

import book_gen
import book_plan
import book_rules


class TheExtraBook(unittest.TestCase):
    def test_only_the_lessons_that_exist(self):
        lessons = book_gen.lessons_of(36)
        self.assertEqual([(l["n"], len(l["idioms"])) for l in lessons], [(176, 5), (177, 4)])
        self.assertEqual(book_gen.film_code(176, 0), "bai776a")

    def test_an_ordinary_book_still_has_five(self):
        self.assertEqual([l["n"] for l in book_gen.lessons_of(35)], [171, 172, 173, 174, 175])

    def test_it_has_a_cast_and_a_slot_for_every_film(self):
        cast = book_plan.cast_for(36)
        plan = book_plan.plan_for(36, cast)
        slots = [li * 6 + i for li, l in enumerate(book_gen.lessons_of(36)) for i in range(len(l["idioms"]))]
        self.assertTrue(cast)
        self.assertLess(max(slots), len(plan))

    def test_no_film_is_made_about_pregnancy_or_being_drunk(self):
        # 15/12: kịch bản Qwen cho «have a bun in the oven» để một người đàn ông nói câu đó với bé gái
        self.assertLessEqual({"have a bun in the oven", "one over the eight"}, book_rules.ADULT)


if __name__ == "__main__":
    unittest.main()
