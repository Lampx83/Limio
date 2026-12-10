"""Chạy: python3 -m unittest test_auto_cards (trong thư mục the). Không gọi mạng, không dựng thẻ."""
import os, sys, tempfile, types, unittest

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: {}
sys.modules.setdefault("vidgen", fake)

import auto_cards as a
import gui_224 as g

CARD = {"code": "601a", "book": 1, "number": 1, "name": "practice makes perfect", "meaning": "x", "examples": ["a"]}


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


class Art(unittest.TestCase):
    def test_the_picture_of_a_card_is_named_by_lesson_and_position(self):
        self.assertEqual(a.art_name("601a"), "1-1.webp")
        self.assertEqual(a.art_name("605f"), "5-6.webp")


class Changes(unittest.TestCase):
    def setUp(self):
        base = tempfile.mkdtemp()
        self.art, self.qr = os.path.join(base, "art"), os.path.join(base, "qr")
        write(os.path.join(self.art, "1-1.webp"), b"tranh")
        write(os.path.join(self.qr, "ec601a.png"), b"ma")

    def stamp(self, cards=(CARD,)):
        return a.stamp(list(cards), self.art, self.qr, b"khuon")

    def test_same_input_gives_the_same_stamp(self):
        self.assertEqual(self.stamp(), self.stamp())

    def test_new_wording_or_a_new_picture_changes_the_stamp(self):
        before = self.stamp()
        self.assertNotEqual(before, self.stamp([dict(CARD, meaning="y")]))
        write(os.path.join(self.art, "1-1.webp"), b"tranh moi")
        self.assertNotEqual(before, self.stamp())

    def test_a_missing_picture_or_code_is_named(self):
        self.assertEqual(a.missing([CARD], self.art, self.qr), [])
        other = dict(CARD, code="601b")
        self.assertEqual(a.missing([CARD, other], self.art, self.qr), ["tranh 601b", "mã QR 601b"])


class Install(unittest.TestCase):
    def test_the_old_set_is_kept_and_the_new_one_takes_its_place(self):
        base = tempfile.mkdtemp()
        new, live = os.path.join(base, "moi"), os.path.join(base, "the")
        write(os.path.join(new, "png", "01.png"), b"moi")
        write(os.path.join(new, "the-book1-in.pdf"), b"pdf moi")
        write(os.path.join(live, "png", "01.png"), b"cu")
        a.put_in_place(new, live, "1200")
        with open(os.path.join(live, "png", "01.png"), "rb") as f:
            self.assertEqual(f.read(), b"moi")
        with open(os.path.join(live, "cu", "1200", "png", "01.png"), "rb") as f:
            self.assertEqual(f.read(), b"cu")
        self.assertTrue(os.path.exists(os.path.join(live, "the-book1-in.pdf")))


class Receive(unittest.TestCase):
    def test_the_newest_text_of_each_card_wins_and_every_job_is_closed(self):
        jobs = [{"id": "1", "params": {"built": 20, "card": dict(CARD, meaning="moi")}},
                {"id": "2", "params": {"built": 10, "card": dict(CARD, meaning="cu")}}]
        closed, saved, built = [], [], {}

        def call(method, path, body=None):
            if path == "/jobs/claim":
                return {"job": jobs.pop(0)} if jobs else {}
            closed.append(path)
            return {}

        self.assertEqual(a.receive(call, built, saved.append), 1)
        self.assertEqual(([c["meaning"] for c in saved], built), (["moi"], {"601a": 20}))
        self.assertEqual(closed, ["/jobs/1/done", "/jobs/2/done"])

    def test_a_received_card_replaces_the_old_one_in_order(self):
        second = dict(CARD, code="601b", number=2)
        self.assertEqual(a.merged([second, CARD], dict(CARD, meaning="moi")), [dict(CARD, meaning="moi"), second])


class Send(unittest.TestCase):
    def test_sends_only_the_cards_whose_text_changed_one_job_each(self):
        sent = []
        call = lambda method, path, body=None: sent.append(body) or {}
        two = [CARD, dict(CARD, code="601b", number=2)]
        first = g.send(two, {}, call, now=5)
        self.assertEqual([j["params"]["card"]["code"] for j in sent[0]["jobs"]], ["601a", "601b"])
        self.assertEqual(g.send(two, first, call, now=6), first)
        self.assertEqual(len(sent), 1)
        g.send([CARD, dict(two[1], meaning="y")], first, call, now=7)
        self.assertEqual([(j["params"]["card"]["code"], j["params"]["built"]) for j in sent[-1]["jobs"]], [("601b", 7)])


if __name__ == "__main__":
    unittest.main()
