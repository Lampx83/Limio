"""Số «chân dung cử động» phải đếm đúng một danh sách ở tử số và mẫu số (17/12/2026: trang ghi 434/420).
Chạy: python3 -m unittest test_live_faces"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_xem


def make(root, names):
    folder = os.path.join(root, "clips")
    os.makedirs(folder, exist_ok=True)
    for n in names:
        open(os.path.join(folder, n), "w").close()


class LiveFacesTest(unittest.TestCase):
    def count(self, names, books=35):
        with tempfile.TemporaryDirectory() as root:
            make(root, names)
            old, build_xem.OUTS = build_xem.OUTS, [root]
            try:
                return build_xem.live_faces(books)
            finally:
                build_xem.OUTS = old

    def test_moi_nhan_vat_dem_mot_lan_du_nhieu_clip(self):
        self.assertEqual(self.count(["fam-alfie-c1.mp4", "fam-alfie-c2.mp4", "fam-rosie_b2-c3.mp4"]), {"alfie", "rosie_b2"})

    def test_ban_cu_ghi_chu_bo_di(self):
        # tệp sao lưu như fam-alfie-c5.bo-alfie.mp4 không phải một nhân vật
        self.assertEqual(self.count(["fam-alfie-c1.mp4", "fam-alfie-c5.bo-alfie.mp4", "fam-marmalade-c5.bo-meo.mp4"]), {"alfie"})

    def test_book_ngoai_pham_vi_khong_tinh(self):
        # mẫu số là n_books × 12; Book 36 (Extra) không nằm trong n_books nên không được vào tử số
        self.assertEqual(self.count(["fam-alfie_b35-c1.mp4", "fam-alfie_b36-c1.mp4"], books=35), {"alfie_b35"})
        self.assertEqual(self.count(["fam-alfie_b36-c1.mp4"], books=36), {"alfie_b36"})


class ShortsMadeTest(unittest.TestCase):
    """«Video dọc» 30/1050 chỉ đếm video loại Book 1, bỏ sót 951 cụm loại ảnh của Book 2 trở đi (17/12/2026)."""

    def made(self, main, anh, books=35):
        with tempfile.TemporaryDirectory() as root:
            paths = []
            for name, data in (("state.json", main), ("anh-state.json", anh)):
                path = os.path.join(root, name)
                if data is not None:
                    with open(path, "w") as f:
                        json.dump(data, f)
                paths.append(path)
            return build_xem.shorts_made(paths, books)

    def test_cong_ca_hai_loai_moi_cum_mot_lan(self):
        main = {"601a": {"sent": True}, "601b": {"sent": True}, "601c": {"sent": False}}
        anh = {"602a": {"sent": True}, "603a": {"sent": False}, "mau": {"sent": True}, "736a": {"sent": True}}
        self.assertEqual(self.made(main, anh), 4)      # 601a, 601b, 602a, 736a; bản «mau» và cụm chưa gửi không tính

    def test_khong_tinh_book_ngoai_pham_vi(self):
        anh = {"775f": {"sent": True}, "780a": {"sent": True}}      # Lesson 175 là Book 35; Lesson 180 là Book 36 (Extra)
        self.assertEqual(self.made({}, anh, books=35), 1)
        self.assertEqual(self.made({}, anh, books=36), 2)

    def test_khong_doc_duoc_tep_chinh_thi_none(self):
        self.assertIsNone(self.made(None, {"602a": {"sent": True}}))


if __name__ == "__main__":
    unittest.main()
