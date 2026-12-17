"""Chạy: python3 -m unittest test_workers232 (trong thư mục film)."""
import os
import tempfile
import unittest

import workers232 as w


class State(unittest.TestCase):
    def test_vua_ghi_nhat_ky_la_dang_lam(self):
        self.assertEqual(w.state_of(True, 1000, 1000 + 60, True), "busy")

    def test_bat_ma_lau_khong_ghi_la_ranh(self):
        self.assertEqual(w.state_of(True, 1000, 1000 + 3600, True), "idle")

    def test_dich_vu_tat(self):
        self.assertEqual(w.state_of(False, 1000, 1001, True), "off")

    def test_dich_vu_bao_cao_chi_can_biet_bat_hay_tat(self):
        self.assertEqual(w.state_of(True, None, 5, False), "on")


class Line(unittest.TestCase):
    def test_lay_dong_cuoi_bo_duong_dan_va_cat_ngan(self):
        self.assertEqual(w.last_line("a\ngửi https://x.y/z?token=abc xong\n\n"), "gửi … xong")
        self.assertEqual(len(w.last_line("x" * 300)), 80)
        self.assertEqual(w.last_line(""), "")


class Doing(unittest.TestCase):
    def test_dang_ve_chan_dung_thi_biet_book_nao(self):
        log = "xong nv_claire_b16 36s (hàng Vidgen, FIT1)\ngửi hàng Vidgen (FIT1) nv_june_b16 d5171c4f\n"
        self.assertEqual(w.doing_of(log), (["portraits"], 16))

    def test_anh_canh_va_clip(self):
        self.assertEqual(w.doing_of("gửi hàng Vidgen (FIT1) bai603c-T abbb\nsoát bai605b-c2 đạt"), (["frames"], None))
        self.assertEqual(w.doing_of("xong bai605f-c3 965s"), (["clips"], None))

    def test_nhat_ky_khong_co_lenh_nao(self):
        self.assertEqual(w.doing_of("soát bai605f-c3 đạt"), ([], None))


class Rows(unittest.TestCase):
    def test_chay_het_viec_roi_thoat_la_xong_viec(self):
        home = tempfile.mkdtemp()
        os.makedirs(os.path.join(home, "idiom-film"))
        with open(os.path.join(home, "idiom-film", "viet-lai.log"), "w") as f:
            f.write("Book 27 xong: 30 phim\nHẾT viet\n")
        rows = w.collect(active=lambda name: False, home=home)
        self.assertEqual(next(r for r in rows if r["name"] == "idiom-viet-lai")["state"], "done")

    def test_may_video_doc_co_trong_danh_sach(self):
        home = tempfile.mkdtemp()
        os.makedirs(os.path.join(home, "idiom-shorts"))
        with open(os.path.join(home, "idiom-shorts", "auto.log"), "w") as f:
            f.write("09:16 đã gửi 603f none of someone's business\n")
        row = next(r for r in w.collect(active=lambda name: True, home=home) if r["name"] == "idiom-shorts")
        self.assertEqual((row["state"], row["file"]), ("busy", "short/auto_shorts.py"))

    def test_may_viet_dung_thi_kem_ly_do(self):
        home = tempfile.mkdtemp()
        os.makedirs(os.path.join(home, "idiom-film"))
        with open(os.path.join(home, "idiom-film", "viet-lai-ly-do.txt"), "w", encoding="utf-8") as f:
            f.write("dừng vì 4 vòng liền không thêm được kịch bản nào\n")
        row = next(r for r in w.collect(active=lambda name: False, home=home) if r["name"] == "idiom-viet-lai")
        self.assertEqual(row["why"], "dừng vì 4 vòng liền không thêm được kịch bản nào")

    def test_moi_dich_vu_mot_dong_co_ten_tep(self):
        rows = w.collect(now=0, active=lambda name: name != "idiom-book", home="/khong/co")
        self.assertEqual([r["name"] for r in rows], [x[0] for x in w.WORKERS])
        self.assertEqual(rows[0]["file"], "film/worker.py")
        self.assertEqual(next(r for r in rows if r["name"] == "idiom-book")["state"], "off")


class Seen(unittest.TestCase):
    def test_may_chay_lien_tuc_kem_bang_chung_con_song(self):
        with tempfile.TemporaryDirectory() as home:
            os.makedirs(os.path.join(home, "song"))
            log = os.path.join(home, "song", "auto-song.log")
            with open(log, "w", encoding="utf-8") as f:
                f.write("08:22 xong bài hát book1\n")
            os.utime(log, (1797000000, 1797000000))
            rows = [{"name": "idiom-song", "state": "idle"}]

            def refuse(*a, **k):
                raise OSError("Vidgen không trả lời")
            w.add_steps(rows, refuse, home=home, now=1797000100, idiom_of=lambda k: None, started=lambda name: 1796900000)
            note = rows[0]["steps"]["song"]["note"]
            self.assertIn("dịch vụ đang bật từ", note)
            self.assertIn("nhật ký ghi lần cuối", note)


if __name__ == "__main__":
    unittest.main()
