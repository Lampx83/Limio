"""python3 -m unittest test_ve_tu"""
import io
import json
import os
import tempfile
import unittest
import urllib.error
from unittest import mock

import ve_tu as v


class Prompt(unittest.TestCase):
    def test_the_nhan_vat_thanh_mo_ta_va_co_phong_cach(self):
        p = v.prompt_for("Two people. [MAI] waves to [TEACHER] at a door.")
        self.assertIn("long black braid", p)
        self.assertIn("round glasses", p)
        self.assertNotIn("[MAI]", p)
        self.assertTrue(p.startswith("Realistic everyday scene"))

    def test_the_la_khong_biet_thi_bo_ngoac(self):
        self.assertNotIn("[", v.prompt_for("One person. [DOCTOR] sits at a desk."))


    def test_mai_khong_deo_ba_lo_khi_canh_khong_nhac_toi(self):
        # 22/12: Mai ngủ, nấu ăn mà vẫn đeo ba lô vì lời tả nhân vật ghi sẵn
        self.assertNotIn("backpack", v.prompt_for("One person. [MAI] sleeps in bed."))


class Positive(unittest.TestCase):
    def test_bo_menh_de_phu_dinh_ma_giu_phan_con_lai(self):
        scene = v.prompt_for("Two people. [MAI] hands a cup to [NAM]. The exchange is the only focus, with no other objects visible, "
                             "clearly showing giving. No text is visible.")[len(v.STYLE):]
        self.assertNotRegex(scene, r"(?i)\b(no|not|without|nobody|never|nothing)\b")
        self.assertIn("The exchange is the only focus, clearly showing giving.", scene)

    def test_canh_khong_co_nguoi_thi_noi_la_chi_co_do_vat(self):
        self.assertEqual(v.prompt_for("No people. Three red apples in a row.")[len(v.STYLE):], "Only objects. Three red apples in a row.")


class Request(unittest.TestCase):
    def test_che_do_fast_khong_duoc_gui_de_am(self):
        # Vidgen trả 400 nếu gửi negative_prompt cùng quality fast
        body = v.request_for("One person. [MAI] smiles.")
        self.assertEqual(body["quality"], "fast")
        self.assertNotIn("negative_prompt", body)


class Verdict(unittest.TestCase):
    def test_dat_khi_khong_loi_va_dung_nghia(self):
        self.assertEqual(v.failures('{"seen": "x", "faults": [], "fits": true}'), [])

    def test_loi_tay_chan_hay_co_chu_thi_loai(self):
        got = v.failures('{"seen":"x","faults":[{"type":"body","what":"three hands"}],"fits":true}')
        self.assertEqual(got, ["body: three hands"])

    def test_mot_nguoi_bi_ve_thanh_hai_thi_loai(self):
        got = v.failures('{"seen":"x","faults":[{"type":"twin","what":"both girls are the same person"}],"fits":true}')
        self.assertEqual(got, ["twin: both girls are the same person"])

    def test_khong_ra_nghia_thi_loai(self):
        self.assertEqual(v.failures('{"faults": [], "fits": false}'), ["không ra nghĩa"])

    def test_tra_loi_khong_doc_duoc_la_chua_soat_chu_khong_phai_dat(self):
        self.assertIsNone(v.failures("I think it is fine"))
        self.assertIsNone(v.failures('{"fits": true}'))


class BlindGuess(unittest.TestCase):
    words = [{"id": str(i), "meaning": m} for i, m in enumerate(["tôi", "bạn", "lớn", "nước", "sách"])]

    def answer(self, pick):
        """Máy giả: đọc danh sách lựa chọn trong câu hỏi rồi trả số của nghĩa `pick`."""
        def see(path, question):
            return next((line.split(".")[0] for line in question.splitlines() if line.endswith(". " + pick)), "0")
        return see

    def test_doan_dung_nghia_thi_dat(self):
        self.assertTrue(v.guessed("x.webp", self.words[0], self.words, self.answer("tôi")))

    def test_doan_sai_hoac_chiu_thi_truot(self):
        self.assertFalse(v.guessed("x.webp", self.words[0], self.words, lambda p, q: "0"))
        wrong = lambda p, q: next(l.split(".")[0] for l in q.splitlines() if l[:1].isdigit() and not l.endswith(". tôi"))
        self.assertFalse(v.guessed("x.webp", self.words[0], self.words, wrong))


class Queue(unittest.TestCase):
    words = [{"id": str(i)} for i in range(6)]

    def test_khong_qua_so_anh_cho_cung_luc(self):
        state = {"0": {"job": "a"}}
        got = v.to_submit(self.words, state, now=1000, at_once=3)
        self.assertEqual([w["id"] for w in got], ["1", "2"])

    def test_bo_qua_tu_da_co_tranh_hoac_dang_cho_soat(self):
        state = {"0": {"ok": True}, "1": {"file": "1.webp"}}
        self.assertEqual([w["id"] for w in v.to_submit(self.words, state, now=1000, at_once=2)], ["2", "3"])

    def test_hong_nhieu_lan_thi_nghi_roi_lam_lai_khong_bo(self):
        state = {"0": {"tries": v.TRIES, "rested_at": 1000}}
        self.assertEqual(v.to_submit(self.words[:1], state, now=1000 + 60, at_once=1), [])
        self.assertEqual(len(v.to_submit(self.words[:1], state, now=1000 + v.REST + 1, at_once=1)), 1)
        self.assertEqual(state["0"]["tries"], 0)

    def test_loai_tranh_dem_lan_hong_va_ghi_ly_do(self):
        s = {"file": "0.webp", "job": "a", "scene": "x", "tries": v.TRIES - 1}
        v.reject(s, ["body: three hands"], now=500)
        self.assertEqual((s["tries"], s["rested_at"], s["why"]), (v.TRIES, 500, ["body: three hands"]))
        self.assertFalse({"file", "job", "scene"} & set(s))


class Submit(unittest.TestCase):
    def setUp(self):
        turn = mock.patch.object(v, "toi_luot", lambda *a: True)
        turn.start()
        self.addCleanup(turn.stop)

    def test_khong_gui_viec_moi_khi_admin_chua_tich_mon_tranh_cua_hsk(self):
        folder = tempfile.mkdtemp()
        with open(os.path.join(folder, "words.json"), "w") as f:
            json.dump([{"id": "a", "term": "是"}], f)
        sent = []
        with mock.patch.object(v, "toi_luot", lambda *a: a != ("hsk", "pictures")), mock.patch.object(v, "write_scene", lambda w, why=(): "x"), \
                mock.patch.object(v, "vidgen", lambda *a: sent.append(a) or {"ids": ["j"]}):
            v.Job(folder).submit()
        self.assertEqual(sent, [])

    def test_mot_de_bi_tu_choi_khong_chan_cac_tu_sau(self):
        folder = tempfile.mkdtemp()
        with open(os.path.join(folder, "words.json"), "w") as f:
            json.dump([{"id": "a", "term": "是"}, {"id": "b", "term": "大"}], f)

        def vidgen(method, path, body):
            if "bad" in body["prompt"]:
                raise urllib.error.HTTPError(path, 400, "Bad Request", {}, io.BytesIO(b"de bi tu choi"))
            return {"ids": ["job-b"]}

        with mock.patch.object(v, "write_scene", lambda w, why=(): "bad scene" if w["id"] == "a" else "good scene"), mock.patch.object(v, "vidgen", vidgen):
            job = v.Job(folder)
            job.submit()
        self.assertEqual(job.state["b"]["job"], "job-b")
        self.assertEqual(job.state["a"]["tries"], 1)
        self.assertIn("de bi tu choi", job.state["a"]["why"][0])


class ByHand(unittest.TestCase):
    """Từ có cảnh viết tay: vẽ đúng cảnh đó, soát theo cảnh, không bắt đoán mù."""

    def setUp(self):
        turn = mock.patch.object(v, "toi_luot", lambda *a: True)
        turn.start()
        self.addCleanup(turn.stop)
        self.folder = tempfile.mkdtemp()
        self.write("words.json", [{"id": "a", "term": "了", "meaning": "đã", "lesson": "Bài 1"}])
        self.write("canh-tay.json", {"a": "One person. [NAM] leaves a bookshop."})

    def write(self, name, data):
        with open(os.path.join(self.folder, name), "w") as f:
            json.dump(data, f)

    def test_ve_dung_canh_viet_tay_va_gui_kem_truong_chon_may(self):
        self.write("gui-kem.json", {"only_peer": True})
        sent = []
        with mock.patch.object(v, "write_scene", lambda w, why=(): "Qwen scene"), \
                mock.patch.object(v, "vidgen", lambda method, path, body: sent.append(body) or {"ids": ["j"]}):
            v.Job(self.folder).submit()
        self.assertIn("leaves a bookshop", sent[0]["prompt"])
        self.assertIs(sent[0].get("only_peer"), True)

    def test_soat_theo_canh_va_khong_doan_mu(self):
        self.write("state.json", {"a": {"job": "j", "file": "a.webp", "scene": "One person. [NAM] leaves a bookshop."}})
        asked = []
        with mock.patch.object(v, "show", lambda path, question: asked.append(question) or '{"faults": [], "fits": true}'):
            job = v.Job(self.folder)
            job.review()
        self.assertTrue(job.state["a"].get("ok"))
        self.assertEqual(len(asked), 1)
        self.assertNotIn("đã", asked[0])


if __name__ == "__main__":
    unittest.main()
