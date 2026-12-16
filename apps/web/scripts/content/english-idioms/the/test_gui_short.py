"""Chạy: python3 -m unittest test_gui_short (trong thư mục the). Không gọi mạng, không đụng CSDL."""
import hashlib, io, json, sys, types, unittest, zipfile

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: {}
sys.modules.setdefault("vidgen", fake)

import gui_224 as g

CARDS = [{"lesson": 6, "name": "foot the bill", "ipa": "/x/", "meaning": "pay", "examples": ["a", "b", "c"], "picture": "/api/1.webp"}]


class ShortCards(unittest.TestCase):
    def setUp(self):
        self.calls, self.sent = [], []

    def call(self, method, path, body=None):
        self.calls.append((method, path, body))
        if path == "/jobs":
            return {"jobs": [{"id": "J"}]}
        if path == "/jobs/claim":
            return {"job": {"id": "J"}}
        if path.endswith("/upload"):
            return {"url": "http://put"}
        return {}

    def send(self, cards, before):
        return g.send_short_cards(cards, before, self.call, lambda url, data: self.sent.append((url, data)), now=7)

    def test_the_whole_set_travels_as_one_file(self):
        signature = self.send(CARDS, None)
        self.assertEqual(self.sent[0][0], "http://put")
        with zipfile.ZipFile(io.BytesIO(self.sent[0][1])) as z:                    # hàng đợi Vidgen không nhận tệp .json
            self.assertEqual(json.loads(z.read("the-bai.json")), CARDS)
        done = next(body for method, path, body in self.calls if path == "/jobs/J/done")
        self.assertEqual(done["result"], {"built": 7, "name": "the-bai.zip", "sha256": hashlib.sha256(self.sent[0][1]).hexdigest()})
        self.assertEqual(self.calls[0][2]["jobs"][0]["kind"], "idiom-shorts-cards")
        self.assertIsInstance(signature, str)

    def test_nothing_is_sent_while_the_cards_are_unchanged(self):
        signature = self.send(CARDS, None)
        self.calls, self.sent = [], []
        self.assertEqual(self.send(CARDS, signature), signature)
        self.assertEqual((self.calls, self.sent), ([], []))

    def test_no_cards_read_means_nothing_is_replaced(self):
        self.assertEqual(self.send([], "old"), "old")
        self.assertEqual(self.calls, [])

    def test_a_job_that_cannot_take_the_file_is_closed(self):
        def broken(url, data):
            raise OSError("mạng")

        with self.assertRaises(OSError):
            g.send_short_cards(CARDS, "old", self.call, broken, now=7)
        self.assertEqual(self.calls[-1][1], "/jobs/J/fail")
        self.assertFalse(self.calls[-1][2]["retry"])

    def test_a_leftover_job_from_an_earlier_run_is_closed_first(self):
        waiting = ["CU", "J"]

        def call(method, path, body=None):
            self.calls.append((method, path, body))
            if path == "/jobs/claim":
                return {"job": {"id": waiting.pop(0)}}
            return {"jobs": [{"id": "J"}]} if path == "/jobs" else {"url": "http://put"}

        self.call = call
        self.assertNotEqual(self.send(CARDS, "old"), "old")
        self.assertIn("/jobs/CU/fail", [path for _, path, _ in self.calls])
        self.assertEqual(len(self.sent), 1)

    def test_keeps_the_old_signature_when_the_job_cannot_be_claimed(self):
        self.call = lambda method, path, body=None: {"jobs": [{"id": "J"}]} if path == "/jobs" else {"job": None}
        self.assertEqual(self.send(CARDS, "old"), "old")


if __name__ == "__main__":
    unittest.main()
