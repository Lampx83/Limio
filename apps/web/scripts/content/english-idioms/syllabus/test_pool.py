"""Kho thành ngữ: python3 -m unittest test_pool"""
import unittest

from pool import collect


class PoolTest(unittest.TestCase):
    def setUp(self):
        self.items, _ = collect()
        self.names = {i["i"].lower() for i in self.items}

    def test_two_wordings_of_one_idiom_are_not_both_kept(self):
        for kept, variant in (("butterflies in one's stomach", "have butterflies in one's stomach"),
                              ("dressed to kill", "dress to kill"),
                              ("see the light at the end of the tunnel", "light at the end of the tunnel"),
                              ("put one's heart and soul into something", "put one's heart into"),
                              ("on the fence", "sit on the fence"),
                              ("the tide has turned", "turn the tide"),
                              ("cut a wide swath", "cut a swathe"),
                              ("like a cat on a hot tin roof", "like a cat on hot bricks")):
            self.assertIn(kept, self.names)
            self.assertNotIn(variant, self.names)

    def test_the_pool_still_fills_166_lessons_of_six(self):
        self.assertEqual(len(self.items), 996)
        self.assertEqual(len(self.names), 996)


if __name__ == "__main__":
    unittest.main()
