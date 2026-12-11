import os, tempfile, unittest
from unittest import mock

import toi_luot as t


class ToiLuot(unittest.TestCase):
    def setUp(self):
        self.cache = mock.patch.object(t, "CACHE", os.path.join(tempfile.mkdtemp(), "dang-lam"))
        self.cache.start()
        self.addCleanup(self.cache.stop)

    def test_dung_giao_trinh_admin_chon(self):
        with mock.patch.object(t, "ask", return_value="hsk"):
            self.assertTrue(t.toi_luot("hsk"))
            self.assertFalse(t.toi_luot("english-idioms"))

    def test_mat_mang_thi_theo_lan_hoi_gan_nhat(self):
        with mock.patch.object(t, "ask", return_value="hsk"):
            t.dang_lam()
        with mock.patch.object(t, "ask", side_effect=OSError("mất mạng")):
            self.assertEqual(t.dang_lam(), "hsk")

    def test_chua_hoi_duoc_lan_nao_thi_la_english_idioms(self):
        with mock.patch.object(t, "ask", side_effect=OSError("mất mạng")):
            self.assertTrue(t.toi_luot("english-idioms"))
            self.assertFalse(t.toi_luot("hsk"))


if __name__ == "__main__":
    unittest.main()
