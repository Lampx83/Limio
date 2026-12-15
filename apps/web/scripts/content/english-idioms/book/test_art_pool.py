import unittest
import art_pool as p

NAMES = ["openbook", "lantern", "watch"]
POOL = [f"l{n:03d}-{i}" for n in range(1, 40) for i in range(1, 5)]
BASE = {"l001-1", "l002-2"}


class Pick(unittest.TestCase):
    def test_every_name_gets_the_requested_number_of_variants(self):
        got = p.pick_variants(POOL, NAMES, 6, BASE)
        self.assertEqual({n: len(v) for n, v in got.items()}, {n: 6 for n in NAMES})

    def test_no_picture_is_used_twice_and_base_pictures_are_left_out(self):
        got = p.pick_variants(POOL, NAMES, 6, BASE)
        used = [s for v in got.values() for s in v]
        self.assertEqual(len(used), len(set(used)))
        self.assertFalse(set(used) & BASE)

    def test_the_choice_is_the_same_on_every_run(self):
        self.assertEqual(p.pick_variants(POOL, NAMES, 6, BASE), p.pick_variants(list(reversed(POOL)), NAMES, 6, BASE))

    def test_too_small_a_pool_is_an_error_not_a_silent_repeat(self):
        with self.assertRaises(ValueError):
            p.pick_variants(POOL[:10], NAMES, 6, BASE)


if __name__ == "__main__":
    unittest.main()
