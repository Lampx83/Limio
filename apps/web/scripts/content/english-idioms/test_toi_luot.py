import os, tempfile, unittest
from unittest import mock

import toi_luot as t


def web(course, items=None):
    return mock.patch.object(t, "ask", return_value={"course": course, "items": items})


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
            self.assertEqual(t.dang_lam(), {"course": "hsk", "items": ["song"]})

    def test_chua_hoi_duoc_lan_nao_thi_la_english_idioms(self):
        with mock.patch.object(t, "ask", side_effect=OSError("mất mạng")):
            self.assertTrue(t.toi_luot("english-idioms", "film"))
            self.assertFalse(t.toi_luot("hsk"))


if __name__ == "__main__":
    unittest.main()
