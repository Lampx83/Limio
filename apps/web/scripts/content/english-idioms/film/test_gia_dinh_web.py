import unittest

import gia_dinh_web as g

VOICES = {"giọng Rosie": "rosie", "giọng Joe": "joe"}


def film(idiom, *shots):
    return {"idiom": idiom, "hl": idiom, "shots": [{"who": list(who), "voice": voice, "en": said} for who, voice, said in shots]}


class DemXuatHien(unittest.TestCase):
    def test_moi_thanh_ngu_tinh_mot_lan_ke_ca_trang_phuc_khac(self):
        books = {1: {"a": film("sleep on it", (["rosie", "joe"], "giọng Rosie", "Hello."), (["rosie"], "giọng Rosie", "Sleep on it."))},
                 3: {"b": film("make hay", (["joe_b3"], "giọng Joe", "Time to make hay!"))}}
        stories, inside = g.tally(books, VOICES)
        self.assertEqual(stories, {"rosie": 1, "joe": 2})
        self.assertEqual(inside[("joe", 3)], {"idioms": ["make hay"], "line": "Time to make hay!"})

    def test_chi_lay_cau_cua_dung_nguoi_noi(self):
        books = {1: {"a": film("sleep on it", (["rosie", "joe"], "giọng Rosie", "Sleep on it."))}}
        _, inside = g.tally(books, VOICES)
        self.assertEqual(inside[("rosie", 1)]["line"], "Sleep on it.")
        self.assertNotIn("line", inside[("joe", 1)])


class KhungCat(unittest.TestCase):
    def test_khung_4_5_nam_trong_hinh(self):
        for top, bottom, centre, pet in ((0, 700, 40, False), (150, 650, 1260, True), (300, 520, 640, False)):
            x, y, w, h = g.crop_box(top, bottom, centre, pet)
            self.assertTrue(0 <= x and x + w <= 1280 and 0 <= y and y + h <= 704, (x, y, w, h))
            self.assertAlmostEqual(w / h, 0.8, delta=0.02)

    def test_con_vat_lay_rong_hon_nguoi(self):
        self.assertGreater(g.crop_box(100, 650, 640, True)[3], g.crop_box(100, 650, 640, False)[3])


if __name__ == "__main__":
    unittest.main()
