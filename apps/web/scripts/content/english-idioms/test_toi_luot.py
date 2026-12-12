import os, tempfile, unittest
from unittest import mock

import toi_luot as t


def web(course, items=None):
    return mock.patch.object(t, "ask", return_value=t.chuan({"course": course, "items": items}))


def web_nhieu(by):
    """Web mới: nhiều giáo trình cùng chạy, by = {khoá: món được tích}."""
    return mock.patch.object(t, "ask", return_value=t.chuan({"course": next(iter(by), ""), "items": next(iter(by.values()), []), "courses": list(by), "itemsByCourse": by}))


class ToiLuot(unittest.TestCase):
    def setUp(self):
        self.cache = mock.patch.object(t, "CACHE", os.path.join(tempfile.mkdtemp(), "dang-lam"))
        self.cache.start()
        self.addCleanup(self.cache.stop)

    def test_dung_giao_trinh_admin_chon(self):
        with web("hsk", ["pictures"]):
            self.assertTrue(t.toi_luot("hsk"))
            self.assertFalse(t.toi_luot("english-idioms"))

    def test_chi_lam_mon_duoc_tich(self):
        with web("english-idioms", ["pictures", "film"]):
            self.assertTrue(t.toi_luot("english-idioms", "film"))
            self.assertTrue(t.toi_luot("english-idioms", "pictures", "audio"))
            self.assertFalse(t.toi_luot("english-idioms", "song"))

    def test_khong_tich_mon_nao_thi_nghi(self):
        with web("hsk", []):
            self.assertFalse(t.toi_luot("hsk"))

    def test_web_cu_chua_co_bang_tich_thi_mon_nao_cung_duoc(self):
        with web("english-idioms"):
            self.assertTrue(t.toi_luot("english-idioms", "song"))

    def test_mat_mang_thi_theo_lan_hoi_gan_nhat(self):
        with web("hsk", ["song"]):
            t.dang_lam()
        with mock.patch.object(t, "ask", side_effect=OSError("mất mạng")):
            now = t.dang_lam()
        self.assertEqual(now["courses"], ["hsk"])
        self.assertEqual(now["itemsByCourse"], {"hsk": ["song"]})

    def test_chua_hoi_duoc_lan_nao_thi_la_english_idioms(self):
        with mock.patch.object(t, "ask", side_effect=OSError("mất mạng")):
            self.assertTrue(t.toi_luot("english-idioms", "film"))
            self.assertFalse(t.toi_luot("hsk"))

    def test_nhieu_giao_trinh_cung_luc_moi_khoa_theo_o_tich_cua_no(self):
        with web_nhieu({"hsk": ["pictures"], "english-idioms": ["film", "song"]}):
            self.assertTrue(t.toi_luot("hsk", "pictures"))
            self.assertFalse(t.toi_luot("hsk", "film"))
            self.assertTrue(t.toi_luot("english-idioms", "film"))
            self.assertFalse(t.toi_luot("english-idioms", "pictures"))
            self.assertFalse(t.toi_luot("english-global"))

    def test_khoa_khong_con_trong_danh_sach_thi_nghi_khoa_kia_van_chay(self):
        with web_nhieu({"hsk": ["pictures"]}):
            self.assertTrue(t.toi_luot("hsk", "pictures"))
            self.assertFalse(t.toi_luot("english-idioms", "film"))

    def test_tat_het_thi_khong_khoa_nao_duoc_lam(self):
        with web_nhieu({}):
            self.assertFalse(t.toi_luot("english-idioms", "film"))
            self.assertFalse(t.toi_luot("hsk"))

    def test_web_moi_tra_ve_day_du_thi_chuan_giu_khoa_dau(self):
        got = t.chuan({"course": "hsk", "items": ["a"], "courses": ["hsk", "x"], "itemsByCourse": {"hsk": ["a"], "x": None}})
        self.assertEqual(got["courses"], ["hsk", "x"])
        self.assertIsNone(got["itemsByCourse"]["x"])
        self.assertEqual((got["course"], got["items"]), ("hsk", ["a"]))

    def test_tep_nho_cu_chi_co_mot_khoa_van_doc_duoc(self):
        import json
        with open(t.CACHE, "w") as f:
            json.dump({"course": "hsk", "items": ["song"]}, f)
        with mock.patch.object(t, "ask", side_effect=OSError("mất mạng")):
            self.assertTrue(t.toi_luot("hsk", "song"))
            self.assertFalse(t.toi_luot("english-idioms"))


if __name__ == "__main__":
    unittest.main()
