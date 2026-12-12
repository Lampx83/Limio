"""Chạy: python3 -m unittest test_mon_dang_lam (trong thư mục film). Chỉ hàm thuần, không gọi mạng."""
import unittest

import mon_dang_lam as m

IDIOMS = {"bai605a": "scared to death", "bai604d": "cross that bridge when one comes to it", "bai066b": "x"}.get


class ViTri(unittest.TestCase):
    def test_bo_book_lesson(self):
        self.assertEqual(m.place(book=14), "Bộ 3 · Book 14")
        self.assertEqual(m.place(lesson=66), "Bộ 3 · Book 14 · Lesson 66")
        self.assertEqual(m.place(lesson=5), "Bộ 1 · Book 1 · Lesson 5")


class Mon(unittest.TestCase):
    def test_chan_dung_cua_book_khong_ghi_lesson(self):
        it = m.item("nv_biscuit_b13", IDIOMS)
        self.assertEqual((it["step"], it["text"], it["short"]), ("portraits", "chân dung chó Biscuit · Bộ 3 · Book 13", "chó Biscuit · Book 13"))

    def test_chan_dung_book_1_khong_co_duoi(self):
        self.assertEqual(m.item("nv_june", IDIOMS)["text"], "chân dung bà June · Bộ 1 · Book 1")

    def test_anh_canh_va_clip_ghi_thanh_ngu(self):
        self.assertEqual(m.item("bai605a-F", IDIOMS)["text"], "ảnh cảnh 2 «scared to death» · Bộ 1 · Book 1 · Lesson 5")
        self.assertEqual(m.item("bai605a-c2", IDIOMS)["text"], "clip cảnh 2 «scared to death» · Bộ 1 · Book 1 · Lesson 5")

    def test_chan_dung_cu_dong(self):
        self.assertEqual(m.item("fam-rosie_b3-v1", IDIOMS)["text"], "chân dung cử động Rosie · Bộ 1 · Book 3")

    def test_chan_dung_cu_dong_book_2_tro_di_duoi_c(self):
        got = m.item("fam-marmalade_b13-c2", IDIOMS)
        self.assertEqual(got["step"], "live")
        self.assertEqual(got["text"], "chân dung cử động mèo Marmalade · Bộ 3 · Book 13")

    def test_dang_quay_chan_dung_cu_dong_thi_ghi_ten(self):
        got = m.videos(["fam-marmalade_b13-c2"], set(), "", IDIOMS, {})["live"]
        self.assertEqual((got["state"], got["label"], got["short"]), ("run", "Đang quay", "mèo Marmalade · Book 13"))

    def test_giua_hai_clip_thi_ghi_clip_vua_xong(self):
        log = "xong fam-rosie_b13-c2 110s\nxong nv_june_b22 150s (hàng Vidgen, FIT1)\nxong fam-joe_b13-c2 108s\ngửi hàng Vidgen (FIT1) nv_hobbs_b22 62e7\n"
        got = m.videos([], set(), "", IDIOMS, {}, log)["live"]
        self.assertEqual((got["state"], got["label"], got["short"]), ("wait", "Đang chờ lượt", "bác Joe · Book 13"))
        self.assertIn("chân dung cử động bác Joe", got["items"][0])

    def test_ma_la_thi_bo_qua(self):
        self.assertIsNone(m.item("opt24-F", IDIOMS))


class MayVe(unittest.TestCase):
    def flying(self, *keys):
        return [(m.item(k, IDIOMS), k) for k in keys]

    def test_dang_xep_hang_thi_ghi_con_bao_nhieu_anh_truoc(self):
        rows = {"nv_biscuit_b13": {"state": "queued", "position": 121, "eta_seconds": 15266},
                "nv_rosie_b14": {"state": "queued", "position": 124, "eta_seconds": 15481}}
        got = m.images(self.flying("nv_rosie_b14", "nv_biscuit_b13"), rows)["portraits"]
        self.assertEqual(got["state"], "wait")
        self.assertEqual(got["items"][0], "chân dung chó Biscuit · Bộ 3 · Book 13")
        self.assertIn("còn 120 ảnh xếp trước, khoảng 4 giờ", got["note"])

    def test_dang_ve_thi_chi_ke_anh_dang_ve(self):
        rows = {"nv_biscuit_b13": {"state": "running"}, "nv_rosie_b14": {"state": "queued", "position": 2}}
        got = m.images(self.flying("nv_biscuit_b13", "nv_rosie_b14"), rows)["portraits"]
        self.assertEqual((got["state"], got["label"], got["items"]), ("run", "Đang vẽ", ["chân dung chó Biscuit · Bộ 3 · Book 13"]))
        self.assertIn("1 ảnh nữa", got["note"])

    def test_nhieu_mon_thi_gon_lai(self):
        keys = [f"nv_{n}_b13" for n in ("rosie", "ben", "leo", "maya", "pike", "ivy")]
        got = m.images(self.flying(*keys), {k: {"state": "queued", "position": i + 1} for i, k in enumerate(keys)})["portraits"]
        self.assertEqual(len(got["items"]), 5)
        self.assertEqual(got["items"][-1], "và 2 món nữa")


class Video(unittest.TestCase):
    def test_clip_cho_anh_bi_loai(self):
        got = m.videos([], {"idiom-film", "idiom-film-b"}, "xong a\nchờ khung bai605a-F cho bai605a-c2\n", IDIOMS, {"bai605a-F": "con vật: thấy 1, kịch bản 0"})
        self.assertEqual(got["clips"]["state"], "wait")
        self.assertEqual(got["clips"]["items"], ["clip cảnh 2 «scared to death» · Bộ 1 · Book 1 · Lesson 5"])
        self.assertIn("chờ ảnh cảnh 2 «scared to death»: ảnh bị máy soát loại", got["clips"]["note"])
        self.assertEqual(got["live"]["state"], "paused")

    def test_dang_quay(self):
        got = m.videos(["bai605a-c2"], set(), "", IDIOMS, {})
        self.assertEqual((got["clips"]["state"], got["clips"]["label"]), ("run", "Đang quay"))
        self.assertNotIn("live", got)


class NhatKy(unittest.TestCase):
    def test_video_doc_dang_dung(self):
        got = m.shorts("14:38 dựng 605a scared to death\n", True, IDIOMS)
        self.assertEqual(got["items"], ["video dọc «scared to death» · Bộ 1 · Book 1 · Lesson 5"])

    def test_video_doc_bo_qua_thi_khong_goi_la_dang_dung(self):
        log = "14:38 dựng 605a scared to death\n14:42 đã gửi 605a scared to death\n23:33 dựng 604d cross\nbỏ qua 604d cảnh 1: không nghe ra câu «Hi»\n"
        got = m.shorts(log, True, IDIOMS)
        self.assertEqual(got["state"], "auto")
        self.assertIn("lúc 21:42", got["note"])
        self.assertIn("không nghe ra đúng câu thoại", got["note"])

    def test_sach_lat_hong_vi_tran_chu(self):
        log = "chạy: x\n212 trang; tràn chữ: [('in', 153, 9)]; phông thiếu: không\nlượt này lỗi: CalledProcessError: x\n"
        got = m.flipbook(log, True)
        self.assertEqual(got["state"], "error")
        self.assertIn("chữ tràn khỏi trang 153", got["note"])
        again = m.flipbook(log + "chạy: dựng lại\n", True)
        self.assertEqual((again["state"], again["note"]), ("run", "lượt trước hỏng vì chữ tràn khỏi trang 153"))

    def test_rap_phim(self):
        got = m.assemble("chạy: -i /home/x/khung-bai/bai604f-den.png a.jpg\n", True)
        self.assertEqual(got["items"], ["ráp phim · Bộ 1 · Book 1 · Lesson 4"])
        self.assertEqual(m.assemble("ráp xong bài 604\nđã gửi a.mp4\n", True)["state"], "auto")

    def test_bai_hat(self):
        self.assertEqual(m.song("22:00 dựng lại bài hát book1-l4\ncảnh 1\n")["items"], ["bài hát của Lesson · Bộ 1 · Book 1 · Lesson 4"])
        self.assertEqual(m.song("22:00 dựng lại bài hát book1\n22:49 xong bài hát book1\n")["state"], "auto")

    def test_the(self):
        self.assertEqual(m.cards("13:41 dựng lại 30 thẻ\n")["state"], "run")
        self.assertEqual(m.cards("13:41 dựng lại 30 thẻ\n13:41 xong bộ thẻ mới\n")["state"], "auto")


class TranhMuc(unittest.TestCase):
    def test_ghi_thanh_ngu_va_vi_tri(self):
        wanted = [{"lessonId": "a", "n": 1, "name": "bad apple", "picture": True}, {"lessonId": "a", "n": 2, "name": "at sea", "picture": True}]
        state = {"a-1": {"image_id": "i1"}, "a-2": {"image_id": "i2", "image": "a-2.webp"}}
        got = m.pictures(wanted, state, {"i1": {"state": "running"}}, {"bad apple": 66}.get)
        self.assertEqual(got["items"], ["tranh mực «bad apple» · Bộ 3 · Book 14 · Lesson 66"])
        self.assertIn("còn 2 thành ngữ chưa có tranh", got["note"])

    def test_so_lesson_lay_tu_ten_bai_tren_web(self):
        wanted = [{"lessonId": "a", "n": 1, "name": "see red", "picture": True, "lessonTitle": "Lesson 63 · Angry Days"}]
        got = m.pictures(wanted, {"a-1": {"image_id": "i1"}}, {"i1": {"state": "running"}}, {"see red": 1}.get)
        self.assertEqual(got["items"], ["tranh mực «see red» · Bộ 3 · Book 13 · Lesson 63"])


class GiuClip(unittest.TestCase):
    def test_dang_giu_thi_ghi_tam_dung_va_ly_do(self):
        got = m.videos([], set(), "", IDIOMS, {}, "xong fam-marmalade_b13-c2 160s\n", held="đợi vẽ tranh xong")["live"]
        self.assertEqual((got["label"], got["note"]), ("Tạm dừng", "đợi vẽ tranh xong"))


class KhungKet(unittest.TestCase):
    """Khung đầu cảnh của Book 1 hết lượt vẽ lại mà máy soát vẫn loại: việc cần người quyết, phải nói ra."""
    def test_khung_cho_nguoi_xem_thi_clip_ghi_cho_nguoi_xem(self):
        got = m.videos([], set(), "soát bai604e-den thừa tay\n", IDIOMS, {}, stuck=[("bai604e-den", "thừa tay (một người có hơn hai bàn tay)")])["clips"]
        self.assertEqual((got["state"], got["label"]), ("wait", "Chờ người xem ảnh"))
        self.assertIn("ảnh cảnh 1", got["items"][0])
        self.assertIn("thừa tay", got["items"][0])
        self.assertIn("duyệt hoặc cho vẽ lại", got["note"])

    def test_khong_co_khung_ket_thi_khong_them_gi(self):
        self.assertNotIn("clips", m.videos([], set(), "", IDIOMS, {}, stuck=[]))


class ChanDung(unittest.TestCase):
    def test_con_thieu_thi_ghi_ly_do_va_con_bao_nhieu_book(self):
        got = m.portraits(3, None, ["frames"], "busy")
        self.assertEqual((got["state"], got["short"]), ("wait", "còn 3 Book"))
        self.assertIn("vẽ ảnh cảnh", got["note"])

    def test_cho_vidgen_tra_anh_khi_may_im(self):
        self.assertIn("chờ Vidgen trả ảnh", m.portraits(1, None, [], "idle")["note"])

    def test_dang_bay_thi_giu_nguyen(self):
        flying = {"state": "run", "label": "Đang vẽ"}
        self.assertIs(m.portraits(2, flying, [], "busy"), flying)

    def test_xong_het_hoac_chua_do_thi_khong_them_buoc(self):
        self.assertIsNone(m.portraits(0, None, [], "busy"))
        self.assertIsNone(m.portraits(None, None, [], "busy"))

    def test_may_tat_thi_noi_may_tat(self):
        self.assertEqual(m.portraits(2, None, [], "off")["label"], "Máy đang tắt")


class BaiHatDuongDi(unittest.TestCase):
    def test_ban_cu_noi_that_la_chua_qua_vidgen(self):
        got = m.song("07:56 dựng lại bài hát l2\n")
        self.assertIn("chạy thẳng trên 232, chưa qua hàng đợi Vidgen", got["note"])

    def test_ban_moi_ghi_ma_viec_vidgen(self):
        got = m.song("07:56 dựng lại bài hát book1-l2 (hàng đợi Vidgen 1a2b3c4d)\n")
        self.assertIn("xếp trong hàng đợi Vidgen", got["note"])
        self.assertNotIn("chạy thẳng", got["note"])


if __name__ == "__main__":
    unittest.main()
