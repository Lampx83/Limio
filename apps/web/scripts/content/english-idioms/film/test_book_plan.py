"""Chạy: python3 -m unittest test_book_plan (trong thư mục film)."""
import collections
import unittest

import book_gen as g
import book_plan as p
import book_rules as r

BOOKS = range(2, 36)


class Cast(unittest.TestCase):
    def test_moi_book_12_vai_co_rosie_va_2_den_3_thu(self):
        for b in BOOKS:
            cast = p.cast_for(b)
            self.assertEqual(len(set(cast)), 12, b)
            self.assertIn("rosie", cast)
            self.assertIn(sum(c in g.PETS for c in cast), (2, 3), b)
            self.assertGreaterEqual(sum(p.age(c) < 18 for c in cast if c not in g.PETS), 3, b)
            self.assertGreaterEqual(sum(p.age(c) >= 60 for c in cast if c not in g.PETS), 2, b)

    def test_ca_28_nhan_vat_deu_duoc_dung(self):
        self.assertEqual({c for b in BOOKS for c in p.cast_for(b)}, set(g.POOL))


class Plan(unittest.TestCase):
    def test_30_phim_thu_xuat_hien_deu_rosie_khong_ap_dao(self):
        for b in BOOKS:
            cast = p.cast_for(b)
            plan = p.plan_for(b, cast)
            self.assertEqual(len(plan), 30)
            seen = collections.Counter()
            for s in plan:
                self.assertNotIn(s["pair"][0], g.PETS, "người nói chính phải là người")
                self.assertEqual(len({*s["pair"], s["extra"]}), 3, "ba vai khác nhau, hoặc hai vai và không có vai thêm")
                self.assertEqual(len(set(s["places"])), 3)
                seen.update(c for c in [*s["pair"], s["extra"]] if c)
            for c in cast:
                self.assertGreaterEqual(seen[c], 3, (b, c))
            self.assertGreaterEqual(sum(any(c in g.PETS for c in [*s["pair"], s["extra"]] if c) for s in plan), 12, b)
            self.assertLessEqual(sum("rosie" in s["pair"] for s in plan), 10, b)
            self.assertLessEqual(max(collections.Counter(s["places"][0] for s in plan).values()), 3, b)

    def test_boi_canh_nao_cung_qua_duoc_luat(self):
        for place in p.PLACES:
            self.assertEqual(g.banned(place), [], place)
            self.assertEqual(r.unsafe(place), [], place)
            self.assertTrue(place.startswith(g.PLACE_START), place)


if __name__ == "__main__":
    unittest.main()
