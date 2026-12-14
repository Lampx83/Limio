import os
import tempfile
import unittest

import ve_lai as r
import ve_tranh as v

WANTED = [{"id": "a1", "book": 1, "i": "lend a hand", "m": "to help someone", "old": "/api/lesson-media/images/x-a1.webp"},
          {"id": "b2", "book": 2, "i": "break even", "m": "no profit and no loss", "old": "/api/lesson-media/images/x-b2.webp"},
          {"id": "c3", "book": 2, "i": "hold on", "m": "to wait", "old": "/api/lesson-media/images/x-c3.webp"}]


class Canh(unittest.TestCase):
    def test_loi_dan_doi_canh_doi_thuc_va_ghi_thanh_ngu(self):
        asked = []
        got = v.write_scene({"name": "lend a hand", "meaning": "to help someone"}, "a1",
                            ask=lambda q, **kw: asked.append(q) or '"A young man carries a box for his neighbour."\nExtra line')
        self.assertEqual(got, "Realistic everyday scene, believable in real life. A young man carries a box for his neighbour.")
        self.assertIn('"lend a hand"', asked[0])
        self.assertIn("realistic moment from everyday life", asked[0])
        self.assertNotIn("rejected", asked[0])

    def test_ve_lai_thi_noi_vi_sao_lan_truoc_bi_loai(self):
        asked = []
        v.write_scene({"name": "n", "meaning": "m"}, "a1", why=["hình hỏng"], ask=lambda q, **kw: asked.append(q) or "A scene.")
        self.assertIn("rejected", asked[0])
        self.assertIn("hình hỏng", asked[0])

    def test_anh_phi_thuc_te_bi_loai(self):
        seen = {"writing": False, "unsuitable": False, "broken": False, "unreal": True, "twin": False, "shows_meaning": True}
        self.assertEqual(v.failures(seen), ["phi thực tế"])


class DoanNghia(unittest.TestCase):
    """Máy soát được cho xem tranh không chú thích rồi chọn 1 trong 4 nghĩa."""
    POOL = ["to help someone", "to wait", "no profit and no loss", "very easy", "to relax"]

    def test_chon_dung_nghia_thi_dat(self):
        asked = []

        def pick(path, question):
            asked.append(question)
            line = next(x for x in question.splitlines() if x.endswith("to help someone"))
            return line.split(".")[0]

        self.assertTrue(v.guessed("a.webp", "to help someone", "a1", self.POOL, see=pick))
        self.assertEqual(sum(1 for x in asked[0].splitlines() if x[:3] in ("1. ", "2. ", "3. ", "4. ")), 4)
        self.assertNotIn("lend a hand", asked[0])

    def test_chon_nghia_khac_hay_khong_chon_thi_loai(self):
        self.assertFalse(v.guessed("a.webp", "to help someone", "a1", self.POOL, see=lambda p, q: "0"))
        self.assertFalse(v.guessed("a.webp", "to help someone", "a1", self.POOL, see=lambda p, q: ""))

    def test_chi_doan_mu_o_lan_cham_dau_tien(self):
        good = {"writing": False, "unsuitable": False, "broken": False, "unreal": False, "twin": False, "shows_meaning": True}
        wrong = lambda *a: False
        self.assertEqual(r.judge("a.webp", WANTED[0], {}, WANTED, look=lambda p, q: good, guessed=wrong), ["đoán không ra nghĩa"])
        # thầy 14/12: «Đoán 1 lần». Đã trượt một lần (vì bất cứ lý do gì) thì thôi đoán, kể cả đang vẽ dở trong đợt đầu
        boom = lambda *a: self.fail("không đoán lại")
        for s in ({"tries": 1, "why": ["đoán không ra nghĩa"]}, {"tries": 2, "why": ["có chữ trong hình"]}, {"rounds": 1, "tries": 0}):
            self.assertEqual(r.judge("a.webp", WANTED[0], s, WANTED, look=lambda p, q: good, guessed=boom), [])

    def test_loi_khac_thi_khong_can_hoi_them(self):
        bad = {"writing": True, "unsuitable": False, "broken": False, "unreal": False, "twin": False, "shows_meaning": True}
        boom = lambda *a: self.fail("không cần hỏi thêm")
        self.assertEqual(r.judge("a.webp", WANTED[0], {}, WANTED, look=lambda p, q: bad, guessed=boom), ["có chữ trong hình"])


class VeLai(unittest.TestCase):
    def test_gui_ve_theo_thu_tu_va_chua_cho_may_ve(self):
        state = {"a1": {"image_id": "j", "sent_at": 100}}
        self.assertEqual([w["id"] for w in r.to_draw(WANTED, state, 100, room=1)], ["b2"])
        self.assertEqual([w["id"] for w in r.to_draw(WANTED, state, 100, room=5)], ["b2", "c3"])

    def test_tranh_da_gan_hay_da_co_hinh_thi_khong_ve_nua(self):
        state = {"a1": {"attached": True}, "b2": {"image": "b2.webp"}}
        self.assertEqual([w["id"] for w in r.to_draw(WANTED, state, 100, room=5)], ["c3"])

    def test_chi_gan_tranh_dat_va_khong_thuoc_book_dang_giu_cho_nguoi_xem(self):
        state = {"a1": {"ok": True}, "b2": {"ok": True}, "c3": {"image": "c3.webp"}}
        with tempfile.TemporaryDirectory() as d:
            for name in ("a1.webp", "b2.webp", "c3.webp"):
                open(os.path.join(d, name), "w").close()
            got = r.to_attach(WANTED, state, held={1}, folder=d)
        self.assertEqual(got, [{"id": "b2", "code": "b2", "i": "break even", "old": "/api/lesson-media/images/x-b2.webp"}])

    def test_gui_qua_lau_khong_thay_ve_thi_gui_lai(self):
        state = {"a1": {"image_id": "j", "sent_at": 100, "scene": "s"}, "b2": {"image_id": "k", "sent_at": 100, "image": "b2.webp"}}
        self.assertEqual(r.forget_lost(state, 100 + r.LOST + 1), ["a1"])
        self.assertNotIn("image_id", state["a1"])
        self.assertIn("image_id", state["b2"])

    def test_dong_tong_ket(self):
        state = {"a1": {"attached": True}, "b2": {"ok": True}, "c3": {"image_id": "j"}}
        self.assertEqual(r.summary(WANTED, state), "đã thay 1/3 tranh, đạt chờ gắn 1, đang vẽ 1")


if __name__ == "__main__":
    unittest.main()
