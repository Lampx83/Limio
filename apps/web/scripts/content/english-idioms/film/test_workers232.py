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


class LyDoGiu(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.home, "idiom-film", "chup-tong"))

    def put(self, rel, text):
        with open(os.path.join(self.home, "idiom-film", rel), "w", encoding="utf-8") as f:
            f.write(text)

    def test_khong_co_tep_thi_khong_giu(self):
        self.assertEqual(w.hold_reason(self.home), "")

    def test_doc_dung_loi_ghi_trong_tep(self):
        self.put("giu-clip-chan-dung", "11/12: nhường GPU cho Book 1 quay lại cảnh miệng mấp máy; vong_b1.py tự bỏ khi xong\n")
        self.put("chup-tong/vong-b1.log", "12/12 01:27 UTC còn 1 cảnh\n")
        got = w.hold_reason(self.home)
        self.assertIn("nhường GPU cho Book 1", got)
        self.assertIn("Book 1 còn 1 cảnh chưa quay xong", got)
        self.assertIn("xong Book 1 thì tự chạy tiếp", got)
        self.assertNotIn("vẽ tranh", got)

    def test_co_khung_ket_thi_noi_ket(self):
        self.put("giu-clip-chan-dung", "nhường GPU\n")
        got = w.hold_reason(self.home, [("bai604e-den", "thừa tay")])
        self.assertIn("đang kẹt vì khung bai604e-den chờ người xem", got)
        self.assertNotIn("tự chạy tiếp", got)

    def test_tep_trong_thi_noi_khong_ghi_ly_do(self):
        self.put("giu-clip-chan-dung", "")
        self.assertIn("tệp giữ không ghi lý do", w.hold_reason(self.home))

    def test_khung_ket_chi_lay_khung_book_1_het_luot(self):
        got = w.book1_stuck({"bai604e-den": {"review": True, "problems": ["thừa tay"]}, "bai604e-c1": {"review": True},
                             "bai701a-den": {"review": True}, "bai605a-F": {"review": None, "problems": ["x"]}})
        self.assertEqual(got, [("bai604e-den", "thừa tay")])

    def test_chan_dung_con_thieu(self):
        books = os.path.join(self.home, "idiom-film", "code-b", "film", "books")
        have = os.path.join(self.home, "idiom-film", "out-b", "bo-nhan-vat")
        os.makedirs(books)
        os.makedirs(have)
        for n, cast in ((2, ["june", "ben"]), (3, ["june"])):
            with open(os.path.join(books, f"b{n}.json"), "w") as f:
                f.write('{"cast": %s}' % str(cast).replace("'", '"'))
        for name in ("june_b2.png", "june_b3.png"):
            open(os.path.join(have, name), "w").close()
        self.assertEqual(w.portraits_left(self.home), 1)           # Book 2 còn thiếu ben_b2
        open(os.path.join(have, "ben_b2.png"), "w").close()
        self.assertEqual(w.portraits_left(self.home), 0)

    def test_chua_co_thu_muc_thi_khong_do(self):
        self.assertIsNone(w.portraits_left(self.home))


if __name__ == "__main__":
    unittest.main()
