import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.append(os.path.join(HERE, "..", "english-idioms"))
import bao_may as b

WORDS = [{"id": "a", "term": "人", "meaning": "người"}, {"id": "b", "term": "书", "meaning": "sách"}]
NOW = 1796000000


def step(state, turn=True, error=""):
    report = b.bao_cao(1, WORDS, state, turn, error, NOW)
    return report, report["workers"][0]["steps"]["pictures"]


class BaoCao(unittest.TestCase):
    def test_chua_toi_luot_thi_bao_tam_nghi_va_noi_ly_do(self):
        report, s = step({"a": {"ok": True}}, turn=False)
        self.assertEqual(report["course"], "hsk")
        self.assertEqual(report["updatedAt"], "2026-11-30T00:53:20Z")
        self.assertEqual(s["state"], "paused")
        self.assertIn("tích món Tranh", s["note"])
        self.assertEqual(s["items"], ["tranh từ vựng HSK 1: đạt 1/2 từ"])

    def test_dang_ve_thi_ghi_ro_dang_ve_tu_nao(self):
        report, s = step({"a": {"ok": True}, "b": {"job": "j1"}})
        self.assertEqual(s["state"], "run")
        self.assertEqual(s["items"], ["tranh từ vựng HSK 1: đạt 1/2 từ", "đang vẽ: 书"])
        self.assertEqual(report["workers"][0]["state"], "busy")

    def test_loi_thi_bao_loi_kem_ly_do_ke_ca_khi_chua_toi_luot(self):
        _, s = step({}, turn=False, error="Docker không chạy được")
        self.assertEqual((s["state"], s["note"]), ("error", "Docker không chạy được"))

    def test_du_het_tu_thi_khong_con_bao_dang_ve(self):
        report, s = step({"a": {"ok": True}, "b": {"ok": True}})
        self.assertEqual((s["state"], s["label"]), ("auto", "Đã đủ tranh"))
        self.assertEqual(report["workers"][0]["state"], "done")

    def test_khong_gui_so_dem_de_khong_de_len_so_bai_co_tranh(self):
        report, _ = step({})
        self.assertNotIn("steps", report)

    def test_chay_tu_dong_lenh_chi_in_ra_json_du_may_dang_phai_nghi(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "words.json"), "w", encoding="utf-8") as f:
                json.dump(WORDS, f)
            env = {**os.environ, "HOME": d, "LIMIO_DANG_LAM_URL": "http://127.0.0.1:9/khong-co"}
            run = subprocess.run([sys.executable, os.path.join(HERE, "bao_may.py"), d, "1"], env=env, capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(run.stdout)["workers"][0]["steps"]["pictures"]["state"], "paused")


if __name__ == "__main__":
    unittest.main()
