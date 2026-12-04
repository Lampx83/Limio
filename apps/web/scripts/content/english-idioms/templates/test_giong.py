"""Chạy: python3 -m unittest test_giong (trong thư mục templates). Giọng đọc ngắn phải to ngang giọng trong clip LTX."""
import array, math, unittest

import phim


def tone(amplitude, seconds, silence=0.0, rate=16000):
    voiced = [int(amplitude * math.sin(2 * math.pi * 220 * i / rate)) for i in range(int(seconds * rate))]
    return array.array("h", voiced + [0] * int(silence * rate))


class VoiceLevelTest(unittest.TestCase):
    def test_level_ignores_silence_around_the_words(self):
        level = phim.speech_db(tone(3277, 1.0, silence=2.0))          # biên độ 0,1 → -23 dB
        self.assertAlmostEqual(level, -23.0, delta=0.5)

    def test_gain_brings_any_voice_to_the_clip_level(self):
        for amplitude in (600, 3277, 20000):
            samples = tone(amplitude, 1.2, silence=0.5)
            self.assertAlmostEqual(phim.speech_db(samples) + phim.voice_gain(samples), phim.VOICE_DB, delta=0.1)

    def test_a_whisper_is_raised_only_so_far(self):
        self.assertEqual(phim.voice_gain(tone(20, 1.0)), 24.0)

    def test_silence_is_not_blown_up(self):
        self.assertEqual(phim.voice_gain(array.array("h", [0] * 16000)), 0.0)


if __name__ == "__main__":
    unittest.main()
