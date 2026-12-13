"""Chạy: python3 -m unittest test_loc_canh. Cảnh chưa vẽ mà ý chính ảnh tĩnh không tả được thì viết lại trước khi vẽ (13/12/2026)."""
import copy
import unittest

import loc_canh

TAGS = {"A": "the woman in a mustard blazer", "B": "the little boy in a purple hoodie"}
DATA = {"outfits": {"claire": {"tag": TAGS["A"]}, "alfie": {"tag": TAGS["B"]}}}


def film():
    shots = [dict(who=["claire_b2", "alfie_b2"], ref=None, img=f"at the park, {TAGS['A']} hands a tiny coin to {TAGS['B']}; exactly two people",
                  before="they stand", voice="v", en="Call it a day!", after="they smile") for _ in range(4)]
    shots[2].update(who=[], ref="F")
    return dict(idiom="call it a day", en="stop working", sense_en="stop", shots=shots, heads=[[2, 0]] * 4)


class Undrawn(unittest.TestCase):
    def test_only_book_frames_without_a_picture_or_a_waiting_job_in_drawing_order(self):
        keys = ["nv_claire_b2", "bai606a-den", "bai606b-den", "bai606a-F", "bai606a-T", "bai606a-c1", "fam-june_b2-c2"]
        st = {"bai606a-den": {"file": "x"}, "bai606b-den": {"img": "j"}, "bai606a-F": {"err": "lỗi"}}
        self.assertEqual(loc_canh.undrawn(keys, st), ["bai606a-F", "bai606a-T"])


class Judge(unittest.TestCase):
    def test_the_judge_sees_short_names_and_the_six_kinds(self):
        rows = [loc_canh.row("bai606a-den", film(), DATA)]
        prompt = loc_canh.judge_prompt(rows)
        self.assertIn("{A} hands a tiny coin to {B}", prompt)
        self.assertNotIn(TAGS["A"], prompt)
        for kind in ("small", "pour", "mouth", "chase", "string", "paw"):
            self.assertIn(kind, prompt)
        self.assertIn("giant", prompt)                          # vật vẽ to thì không tính là vật nhỏ

    def test_only_known_keys_and_kinds_count(self):
        got = loc_canh.parse_judged({"a": "small", "b": "", "c": "too ugly", "z": "pour"}, ["a", "b", "c"])
        self.assertEqual(got, {"a": "small"})


class HandWritten(unittest.TestCase):
    """Đề mới do người (hay phiên Claude) viết: Qwen tự viết lại thì tệ hơn đề cũ ở hai lượt thử 13/12."""
    GOOD = {"action": "{A} stretches both arms out wide toward {B}.", "before": "{A} looks at {B}.", "after": "{B} smiles.", "animals": 0}

    def test_a_good_answer_becomes_a_proposal_tied_to_the_old_prompt(self):
        f = film()
        out, bad = loc_canh.from_answers({"bai606a-F": self.GOOD}, lambda code: ("p", DATA, f))
        self.assertEqual(bad, {})
        self.assertEqual(out["bai606a-F"]["new"], self.GOOD)
        self.assertEqual(out["bai606a-F"]["old"], f["shots"][1]["img"])
        self.assertTrue(out["bai606a-F"]["why"].startswith("người soát"))

    def test_an_answer_that_breaks_the_checks_is_reported_and_not_written(self):
        out, bad = loc_canh.from_answers({"bai606a-F": dict(self.GOOD, action="{A} waves."), "bai999z-F": self.GOOD},
                                         lambda code: ("p", DATA, film()) if code == "bai606a" else None)
        self.assertEqual(out, {})
        self.assertEqual(sorted(bad), ["bai606a-F", "bai999z-F"])


class Apply(unittest.TestCase):
    def setUp(self):
        self.film = film()
        self.old = self.film["shots"][1]["img"]
        self.written = []
        self.find = lambda code: ("path", DATA, self.film)
        self.rewrite = lambda key, reasons, ask=None, anew=False: (self.written.append((key, ask("p", lambda o: [])[0])) or self.film)

    def run_apply(self, st, verdicts=None, seeds=None, old=None):
        verdicts, seeds = verdicts if verdicts is not None else {}, seeds if seeds is not None else {}
        n = loc_canh.apply({"bai606a-F": {"why": "w", "new": {"action": "x"}, "old": old or self.old}}, st, verdicts, seeds,
                           find=self.find, rewrite=self.rewrite, step=10, seed=11)
        return n, verdicts, seeds

    def test_a_still_undrawn_scene_is_written(self):
        n, _, seeds = self.run_apply({})
        self.assertEqual((n, self.written, seeds), (1, [("bai606a-F", {"action": "x"})], {}))

    def test_a_scene_drawn_or_changed_meanwhile_is_left_alone(self):
        self.assertEqual(self.run_apply({"bai606a-F": {"file": "x"}})[0], 0)
        self.assertEqual(self.run_apply({}, old="an older prompt")[0], 0)
        self.assertEqual(self.written, [])

    def test_a_scene_tried_before_gets_a_new_seed_and_loses_its_verdict(self):
        st = {"bai606a-F": {"err": "lỗi"}}
        n, verdicts, seeds = self.run_apply(st, verdicts={"bai606a-F": {"ok": False}})
        self.assertEqual((n, st, verdicts, seeds), (1, {}, {}, {"bai606a-F": 21}))


if __name__ == "__main__":
    unittest.main()
