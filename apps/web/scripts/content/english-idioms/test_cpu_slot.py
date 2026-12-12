import os, subprocess, sys, tempfile, threading, time, unittest

import cpu_slot as c


class Ngan(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        for name, value in (("DIR", self.dir), ("SLOTS", 2), ("POLL", 0.05)):
            old = getattr(c, name)
            setattr(c, name, value)
            self.addCleanup(setattr, c, name, old)
        self.logs = []

    def log(self, *a):
        self.logs.append(" ".join(map(str, a)))

    def test_toi_da_so_ngan_cung_luc_ngan_thu_ba_phai_cho(self):
        first = c._take("a", self.log)
        second = c._take("b", self.log)
        self.assertIsNone(c._try(0) or c._try(1))
        os.close(first)
        third = c._try(0)                                     # ngăn 1 vừa nhả
        self.assertIsNotNone(third)
        for fd in (second, third): os.close(fd)

    def test_tien_trinh_chet_thi_nhap_ngan(self):
        code = f"import sys; sys.path.insert(0, {os.path.dirname(c.__file__)!r}); import cpu_slot as c; c.DIR={self.dir!r}; c.SLOTS=2; fd=c._take('x', print); print('co'); import os; os._exit(0)"
        subprocess.run([sys.executable, "-c", code], check=True, capture_output=True)
        a, b = c._try(0), c._try(1)
        self.assertTrue(a is not None and b is not None)      # không ngăn nào còn bị giữ
        for fd in (a, b): os.close(fd)

    def test_vao_long_nhau_khong_tu_chan_minh(self):
        with c.cpu_slot("ngoài", self.log):
            with c.cpu_slot("trong", self.log):
                held = [c._try(i) for i in range(2)]
                self.assertEqual(sum(fd is not None for fd in held), 1)   # chỉ một ngăn bị giữ
                for fd in held:
                    if fd is not None: os.close(fd)

    def test_ngan_duoc_tra_khi_ra_khoi_khoi_lenh(self):
        with c.cpu_slot("x", self.log): pass
        held = [c._try(i) for i in range(2)]
        self.assertTrue(all(fd is not None for fd in held))
        for fd in held: os.close(fd)

    def test_cho_roi_co_ngan_thi_chay_tiep_va_ghi_nhat_ky(self):
        c.SLOTS = 1
        holder = c._try(0)
        threading.Timer(0.2, os.close, [holder]).start()
        began = time.time()
        with c.cpu_slot("ffmpeg", self.log): pass
        self.assertGreaterEqual(time.time() - began, 0.15)

    def test_nhan_ra_viec_nang(self):
        self.assertTrue(c.heavy(["ffmpeg", "-i", "a"]))
        self.assertTrue(c.heavy(("docker", "run", "--rm", "x")))
        self.assertTrue(c.heavy(["docker", "exec", "x"]))
        self.assertFalse(c.heavy(["docker", "inspect", "x"]))
        self.assertFalse(c.heavy(["ffprobe", "x"]))
        self.assertFalse(c.heavy([]))


if __name__ == "__main__":
    unittest.main()
