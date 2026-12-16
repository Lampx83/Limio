import unittest
from course_tag import with_course


class T(unittest.TestCase):
    def test_gan_vao_tung_viec_trong_lo(self):
        b = with_course("POST", "/jobs", {"jobs": [{"kind": "a"}, {"kind": "b", "course": "hsk"}]}, "english-idioms")
        self.assertEqual([j["course"] for j in b["jobs"]], ["english-idioms", "hsk"])

    def test_viec_don_va_anh(self):
        self.assertEqual(with_course("POST", "/jobs", {"kind": "a"}, "x")["course"], "x")
        self.assertEqual(with_course("POST", "/images", {"prompt": "p"}, "x")["course"], "x")

    def test_khong_dung_den_duong_khac_hay_phuong_thuc_khac(self):
        for m, p in (("GET", "/jobs"), ("POST", "/jobs/ping"), ("POST", "/jobs/reorder"), ("PUT", "/images"), ("GET", "/images")):
            b = {"worker": "w"}
            self.assertEqual(with_course(m, p, b, "x"), b)

    def test_khong_doi_than_goc_va_khong_ghi_khi_thieu_ma(self):
        b = {"kind": "a"}
        with_course("POST", "/jobs", b, "x")
        self.assertNotIn("course", b)
        self.assertEqual(with_course("POST", "/jobs", b, ""), b)
        self.assertEqual(with_course("POST", "/jobs", b"raw", "x"), b"raw")


if __name__ == "__main__":
    unittest.main()
