"""Máy Vietnamese Idioms chỉ nhận việc mới khi tới lượt và món đó được tích. Chạy: python3 -m unittest test_toi_luot_vi (trong thư mục media)."""
import os, sys, unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "film"))
import vi_media  # noqa: E402
import vi_frames_api  # noqa: E402


class ToiLuot(unittest.TestCase):
    def test_ban_chep_giong_ban_goc(self):
        goc = os.path.join(HERE, "..", "..", "english-idioms", "toi_luot.py")
        if not os.path.exists(goc): self.skipTest("máy chủ chỉ có thư mục tiếng Việt")
        self.assertEqual(open(goc, encoding="utf-8").read(), open(os.path.join(HERE, "toi_luot.py"), encoding="utf-8").read())

    def test_anh_khong_gui_khi_chua_toi_luot(self):
        with mock.patch.object(vi_media, "toi_luot", return_value=False) as hoi, mock.patch.object(vi_media, "call") as call, \
                mock.patch.dict(vi_media.state, {}, clear=True), mock.patch.object(vi_media, "save"):
            vi_media.submit("char-thu", "p", "3:4")
        call.assert_not_called()
        hoi.assert_called_once_with("vietnamese-idioms", "portraits")

    def test_khung_phim_cho_va_khong_gui_khi_chua_toi_luot(self):
        with mock.patch.object(vi_frames_api, "toi_luot", return_value=False) as hoi, mock.patch.object(vi_frames_api, "submit") as submit, \
                mock.patch.dict(vi_frames_api.st, {}, clear=True):
            self.assertEqual(vi_frames_api.step(["v01-k1", "v01-k2"]), 2)
        submit.assert_not_called()
        hoi.assert_called_once_with("vietnamese-idioms", "film", "pictures")

    def test_khung_phim_gui_khi_toi_luot(self):
        with mock.patch.object(vi_frames_api, "toi_luot", return_value=True), mock.patch.object(vi_frames_api, "submit") as submit, \
                mock.patch.dict(vi_frames_api.st, {}, clear=True):
            vi_frames_api.step(["v01-k1", "v01-k2"])
        self.assertEqual(submit.call_count, 2)

    def test_chi_gui_mon_duoc_tich(self):
        chi_phim = lambda course, *mon: "film" in mon
        with mock.patch.object(vi_frames_api, "toi_luot", side_effect=chi_phim), mock.patch.object(vi_frames_api, "submit") as submit, \
                mock.patch.dict(vi_frames_api.st, {}, clear=True):
            self.assertEqual(vi_frames_api.step(["cast-bong", "v01-k1"]), 1)
        submit.assert_called_once_with("v01-k1")


if __name__ == "__main__":
    unittest.main()
