"""Chạy: python3 -m unittest test_doi_canh. Đề không vẽ được thì đổi đề, không chỉ đổi hạt giống (13/12/2026: 47 khung trượt từ 5 lần)."""
import copy
import unittest

import kiem_de
import soat
import doi_canh

TAGS = {"A": "the woman in a mustard blazer", "B": "the little boy in a purple hoodie"}
OUTFITS = {"claire": {"tag": TAGS["A"]}, "alfie": {"tag": TAGS["B"]}}


def film():
    shots = [dict(who=["claire_b2", "alfie_b2"], ref=None, img=f"at the park, {TAGS['A']} waves while {TAGS['B']} claps; exactly two people",
                  before="they stand", voice="v", en="Call it a day!", after="they smile") for _ in range(4)]
    shots[2].update(who=[], ref="F")
    return dict(idiom="call it a day", en="stop working", sense_en="stop", shots=shots, heads=[[2, 0]] * 4)


class Check(unittest.TestCase):
    def problems(self, body, i=0, children=("B",)):
        return kiem_de.scene_problems(f"at the park, {body}; exactly two people", TAGS, i, children)

    def test_a_good_scene_passes(self):
        self.assertEqual(self.problems(f"{TAGS['A']} waves while {TAGS['B']} claps"), [])

    def test_each_fault_is_named(self):
        ok = f"{TAGS['A']} waves while {TAGS['B']} claps"
        for body, mark in ((f"{ok}, while {TAGS['A']} stands nearby", "twice"),
                           (f"{TAGS['A']} waves", "missing"),
                           (f"A holds a horn while {TAGS['A']} and {TAGS['B']} watch", "bare"),
                           (f"{ok} and then sit down", "single moment"),
                           (f"{TAGS['A']} waves while {TAGS['B']} stands on a wooden chair", "child")):
            self.assertIn(mark, " | ".join(self.problems(body)), body)

    def test_an_adult_on_a_ladder_alone_is_fine(self):
        self.assertEqual(self.problems(f"{TAGS['A']} stands on a ladder while {TAGS['B']} claps", children=()), [])


class Rewrite(unittest.TestCase):
    GOOD = {"action": "{A} points at a red ball while {B} holds it", "before": "{A} looks around", "after": "{B} laughs", "animals": 0}

    def test_the_new_scene_replaces_the_old_and_keeps_history(self):
        f = film()
        said = []
        ok = doi_canh.rewrite_shot(f, 0, OUTFITS, ["người: thấy 4, kịch bản 2"], lambda p, check: (said.append(p) or (copy.deepcopy(self.GOOD), check(self.GOOD))))
        self.assertTrue(ok)
        self.assertEqual(f["shots"][0]["img"], f"at the park, {TAGS['A']} points at a red ball while {TAGS['B']} holds it; exactly two people")
        self.assertEqual((f["shots"][0]["before"], f["shots"][0]["en"]), (f"{TAGS['A']} looks around", "Call it a day!"))
        self.assertEqual(f["old_shots"][0]["i"], 0)
        self.assertIn("waves while", f["old_shots"][0]["img"])
        self.assertIn("người: thấy 4", said[0])
        self.assertIn("{A} waves while {B} claps", said[0])

    def test_the_idea_of_the_scene_is_kept_and_a_second_rewrite_starts_from_the_original(self):
        f = film()
        f["ask_en"] = "Why is it night?"
        said = []
        ask = lambda p, check: (said.append(p) or (self.GOOD, check(self.GOOD)))
        viet = lambda i: doi_canh.rewrite_shot(f, i, OUTFITS, [], ask)
        viet(0); viet(0); viet(1)
        self.assertIn("LITERAL", said[0]); self.assertIn("Why is it night?", said[0])
        self.assertIn("{A} waves while {B} claps", said[1])                 # lần hai vẫn đọc cảnh gốc, không phải cảnh đã gọt
        self.assertNotIn("LITERAL", said[2]); self.assertIn("real-life", said[2])

    def test_the_place_is_not_said_twice(self):
        f = film()
        new = dict(self.GOOD, action="In a park, {A} points at a ball while {B} holds it")
        self.assertTrue(doi_canh.rewrite_shot(f, 0, OUTFITS, [], lambda p, check: (new, check(new))))
        self.assertEqual(f["shots"][0]["img"], f"at the park, {TAGS['A']} points at a ball while {TAGS['B']} holds it; exactly two people")

    def test_a_bad_answer_is_refused(self):
        f = film()
        bad = dict(self.GOOD, action="{A} waves and then {A} sits")
        problems = []
        ok = doi_canh.rewrite_shot(f, 0, OUTFITS, [], lambda p, check: (problems.extend(check(bad)) or (bad, check(bad))))
        self.assertFalse(ok)
        self.assertTrue(problems)
        self.assertNotIn("old_shots", f)

    def test_the_reference_shot_keeps_its_opening(self):
        f = film()
        f["shots"][2]["img"] = "at the park, the same scene as the reference picture with the same two people and nobody else: x; exactly two people"
        self.assertTrue(doi_canh.rewrite_shot(f, 2, OUTFITS, [], lambda p, check: (self.GOOD, check(self.GOOD))))
        self.assertTrue(f["shots"][2]["img"].startswith("at the park, the same scene as the reference picture with the same two people and nobody else: the woman"))


class Cap(unittest.TestCase):
    def fail(self, state, seeds, key="bai609a-den"):
        soat.record(state, seeds, key, "m", ["người: thấy 4, kịch bản 2"], set())

    def test_a_frame_stops_being_redrawn_after_five_failures_in_a_row(self):
        state, seeds = {}, {}
        for _ in range(soat.DRAWS):
            state.setdefault("bai609a-den", {})["tries"] = 0          # viết lại cảnh đặt lại số lượt
            self.fail(state, seeds)
        entry = state["bai609a-den"]
        self.assertEqual((entry["fails"], entry.get("review")), (soat.DRAWS, True))
        self.assertEqual(seeds["bai609a-den"], soat.SEED + soat.STEP * (soat.DRAWS - 1))

    def test_a_failing_still_frame_never_redraws_the_passed_frame_it_was_edited_from(self):
        state, seeds = {"bai002a-F": {"ok": True, "md5": "m"}, "bai002a-T": {"tries": soat.TRIES}}, {}
        soat.record(state, seeds, "bai002a-T", "m", ["người: thấy 3, kịch bản 2"], {"bai002a-F", "bai002a-T"})
        self.assertNotIn("bai002a-F", seeds)
        self.assertTrue(state["bai002a-F"]["ok"])
        self.assertTrue(state["bai002a-T"]["review"])

    def test_a_pass_resets_the_count(self):
        state, seeds = {}, {}
        self.fail(state, seeds)
        soat.record(state, seeds, "bai609a-den", "m", [], set())
        self.assertNotIn("fails", state["bai609a-den"])

    def test_rewrite_is_due_from_the_third_failure_of_a_frame_only(self):
        self.assertFalse(doi_canh.due("bai609a-den", {"ok": False, "fails": 2}))
        self.assertTrue(doi_canh.due("bai609a-den", {"ok": False, "fails": 3}))
        self.assertFalse(doi_canh.due("bai609a-den-c1", {"ok": False, "fails": 9}))
        self.assertFalse(doi_canh.due("bai609a-den", {"ok": True, "fails": 3}))


if __name__ == "__main__":
    unittest.main()
