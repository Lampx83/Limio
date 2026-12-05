"""Luật gom đề cương 6 cụm một bài: python3 -m unittest test_pack"""
import random
import unittest

from pack import SIZE, metrics, pack, pack_easy


def pool(old=50, others=796, families=12, seed=1):
    """Kho giả: `old` bài cũ gốc QQ mỗi bài 4 cụm, cộng các cụm Limio tự chọn."""
    rng = random.Random(seed)
    items = [{"id": f"q{n}.{k}", "qq": n, "family": f"f{rng.randrange(families)}", "level": rng.randint(1, 3)} for n in range(1, old + 1) for k in range(4)]
    items += [{"id": f"x{k}", "qq": None, "family": f"f{rng.randrange(families)}", "level": rng.randint(1, 3)} for k in range(others)]
    return items


class PackTest(unittest.TestCase):
    def setUp(self):
        self.items = pool()
        self.lessons = pack(self.items, seed=7)

    def test_every_idiom_lands_in_exactly_one_lesson_of_six(self):
        self.assertEqual(SIZE, 6)
        self.assertEqual({len(l["ids"]) for l in self.lessons}, {6})
        placed = [i for l in self.lessons for i in l["ids"]]
        self.assertEqual(sorted(placed), sorted(i["id"] for i in self.items))

    def test_no_lesson_keeps_two_idioms_of_one_old_lesson_or_more_than_two_borrowed_ones(self):
        by = {i["id"]: i for i in self.items}
        for l in self.lessons:
            old = [by[i]["qq"] for i in l["ids"] if by[i]["qq"] is not None]
            self.assertLessEqual(len(old), 2, l)
            self.assertEqual(len(old), len(set(old)), l)

    def test_lesson_order_does_not_follow_the_old_course(self):
        m = metrics(self.lessons, self.items)
        self.assertEqual(m["max_same_old_lesson"], 1)
        self.assertLessEqual(m["max_borrowed_per_lesson"], 2)
        self.assertLess(abs(m["order_correlation"]), 0.2, m)

    def test_neighbouring_lessons_change_theme_and_the_course_starts_easy(self):
        families = [l["family"] for l in self.lessons]
        same = sum(a == b for a, b in zip(families, families[1:]))
        self.assertLessEqual(same, len(families) // 20, families)
        level = {i["id"]: i["level"] for i in self.items}
        mean = [sum(level[i] for i in l["ids"]) / 6 for l in self.lessons]
        tenth = len(mean) // 10
        self.assertLess(sum(mean[:tenth]) / tenth, sum(mean[-tenth:]) / tenth - 0.5)

    def test_same_seed_gives_the_same_syllabus(self):
        self.assertEqual(self.lessons, pack(pool(), seed=7))

    def test_leftovers_across_themes_still_fill_whole_lessons(self):
        items = pool(old=3, others=24, families=9, seed=3)
        lessons = pack(items, seed=2)
        self.assertEqual({len(l["ids"]) for l in lessons}, {6})
        self.assertEqual(len(lessons), 6)

    def test_a_pool_that_does_not_divide_by_six_is_refused(self):
        with self.assertRaises(ValueError):
            pack(pool(old=1, others=3), seed=1)


def graded(**kw):
    rng = random.Random(11)
    return [{**i, "ease": round(rng.uniform(1, 10), 2)} for i in pool(**kw)]


class PackEasyTest(unittest.TestCase):
    def setUp(self):
        self.items = graded()
        self.by = {i["id"]: i for i in self.items}
        self.lessons = pack_easy(self.items, seed=7, window=120)

    def test_every_idiom_lands_in_exactly_one_lesson_of_six(self):
        self.assertEqual({len(l["ids"]) for l in self.lessons}, {6})
        self.assertEqual(sorted(i for l in self.lessons for i in l["ids"]), sorted(self.by))

    def test_borrowed_rules_still_hold(self):
        m = metrics(self.lessons, self.items)
        self.assertEqual(m["max_same_old_lesson"], 1)
        self.assertLessEqual(m["max_borrowed_per_lesson"], 2)
        self.assertLess(abs(m["order_correlation"]), 0.2, m)

    def test_the_first_lessons_hold_only_easy_idioms_and_ease_falls_along_the_course(self):
        ranked = sorted((i["ease"] for i in self.items), reverse=True)
        floor = ranked[len(ranked) // 4]
        for lesson in self.lessons[:5]:
            self.assertTrue(all(self.by[i]["ease"] >= floor for i in lesson["ids"]), lesson)
        mean = [sum(self.by[i]["ease"] for i in l["ids"]) / 6 for l in self.lessons]
        blocks = [sum(mean[k:k + 20]) / len(mean[k:k + 20]) for k in range(0, len(mean) - 19, 20)]
        self.assertEqual(blocks, sorted(blocks, reverse=True))

    def test_a_lesson_gathers_around_one_situation_and_neighbours_differ(self):
        main = [max(sum(self.by[j]["family"] == l["family"] for j in l["ids"]) for _ in [0]) for l in self.lessons[:100]]
        self.assertGreaterEqual(sum(main) / len(main), 3.5)
        families = [l["family"] for l in self.lessons]
        self.assertLessEqual(sum(a == b for a, b in zip(families, families[1:])), len(families) // 10)

    def test_same_seed_gives_the_same_syllabus(self):
        self.assertEqual(self.lessons, pack_easy(graded(), seed=7, window=120))

    def test_borrowed_idioms_that_are_all_hard_are_still_spread_inside_the_rules(self):
        items = [{**i, "ease": 1.0 if i["qq"] is not None else 9.0} for i in pool(old=25, others=200, families=6, seed=5)]
        lessons = pack_easy(items, seed=3, window=60)
        m = metrics(lessons, items)
        self.assertLessEqual(m["max_borrowed_per_lesson"], 2)
        self.assertEqual(m["max_same_old_lesson"], 1)
        self.assertEqual(sum(len(l["ids"]) for l in lessons), 300)


if __name__ == "__main__":
    unittest.main()
