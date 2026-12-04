"""Chạy: python3 -m unittest test_assemble (trong thư mục này)."""
import tempfile
import unittest
from pathlib import Path

from assemble import cues

VTT = """WEBVTT

00:00:02.000 --> 00:00:06.760
Grandpa, look!

00:01:07.510 --> 00:01:09.674
smart cookie

00:01:12.874 --> 00:01:16.458
Guess the meaning before you go on
"""


class Cues(unittest.TestCase):
    def test_reads_times_and_text(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.vtt"
            p.write_text(VTT)
            self.assertEqual(cues(p), [[2.0, 6.76, "Grandpa, look!"], [67.51, 69.674, "smart cookie"], [72.874, 76.458, "Guess the meaning before you go on"]])

    def test_missing_file_gives_none(self):
        self.assertEqual(cues(Path("/khong/co.vtt")), [])


if __name__ == "__main__":
    unittest.main()
