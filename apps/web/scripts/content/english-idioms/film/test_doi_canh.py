"""Chạy: python3 -m unittest test_doi_canh. Đề không vẽ được thì đổi đề, không chỉ đổi hạt giống (13/12/2026: 47 khung trượt từ 5 lần)."""
import copy
import unittest
from unittest import mock

import book_gen
import books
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

    def test_a_short_name_next_to_the_full_one_is_a_second_mention(self):
        # 15/12, bai707d-T: «The cat pushes a cart while the grandfather points …, while <ông đủ cụm> stands nearby, while <mèo đủ cụm> stands nearby»
        a, b = TAGS["A"], TAGS["B"]
        noun = lambda t: kiem_de.SHORT.split(t)[0].split()[-1]
        why = " | ".join(self.problems(f"The {noun(b)} pushes a cart while the {noun(a)} points at cans, while {a} stands nearby, while {b} stands nearby"))
        self.assertIn("{A} is described twice", why)
        self.assertIn("{B} is described twice", why)

    def test_a_short_name_alone_or_after_the_full_one_only_counts_once_each(self):
        a, b = TAGS["A"], TAGS["B"]
        self.assertEqual(self.problems(f"{a} waves while {b} claps"), [])
        self.assertEqual(kiem_de.scene_problems(f"at the park, {a} waves to {b}; exactly two people", TAGS, 0, ()), [])

    def test_an_unnamed_extra_person_is_refused(self):
        # 15/12: «hands a bell to a small figure in the background … ; exactly two people» — đề đòi ba người mà bắt đếm hai
        for extra in ("a small figure in the background", "a crowd", "someone far away", "a friend", "another child", "a passer-by", "the boss", "a salesman", "a line of folks"):
            why = self.problems(f"{TAGS['A']} hands a shiny bell to {extra} and {TAGS['B']} smiles")
            self.assertTrue(any("nobody else" in w for w in why), (extra, why))

    def test_a_toy_and_the_named_characters_are_not_extra_people(self):
        for body in (f"{TAGS['A']} shows {TAGS['B']} a soft toy and a snowman drawing", f"{TAGS['A']} and {TAGS['B']} hold a friendly toy bear"):
            self.assertEqual(self.problems(body), [], body)

    def test_nothing_is_held_above_a_child(self):
        # 13/12/2026: «holds a wooden plank above the chubby boy» được máy soát cho đạt
        for body in (f"{TAGS['A']} holds a wooden plank above {TAGS['B']} who hugs a soft toy",
                     f"{TAGS['A']} swings a box over {TAGS['B']}'s head",
                     f"{TAGS['A']} holds a board above the head of {TAGS['B']}"):
            self.assertIn("child", " | ".join(self.problems(body)), body)
        self.assertEqual(self.problems(f"{TAGS['B']} holds a flag above {TAGS['A']}", children=("B",)), [])

    def test_an_adult_on_a_ladder_alone_is_fine(self):
        self.assertEqual(self.problems(f"{TAGS['A']} stands on a ladder while {TAGS['B']} claps", children=()), [])


class Rewrite(unittest.TestCase):
    GOOD = {"action": "{A} points at a red ball held by {B}", "before": "{A} looks around", "after": "{B} laughs", "animals": 0}

    def test_the_new_scene_replaces_the_old_and_keeps_history(self):
        f = film()
        said = []
        ok = doi_canh.rewrite_shot(f, 0, OUTFITS, ["người: thấy 4, kịch bản 2"], lambda p, check: (said.append(p) or (copy.deepcopy(self.GOOD), check(self.GOOD))))
        self.assertTrue(ok)
        self.assertEqual(f["shots"][0]["img"], f"at the park, {TAGS['A']} points at a red ball held by {TAGS['B']}; exactly two people")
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
        new = dict(self.GOOD, action="In a park, {A} points at a ball held by {B}")
        self.assertTrue(doi_canh.rewrite_shot(f, 0, OUTFITS, [], lambda p, check: (new, check(new))))
        self.assertEqual(f["shots"][0]["img"], f"at the park, {TAGS['A']} points at a ball held by {TAGS['B']}; exactly two people")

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

    def test_a_third_shot_drawn_without_a_reference_does_not_ask_for_one(self):
        """14/12/2026: khung T bỏ ảnh mẫu (mô hình chép nguyên khung F) thì đề viết lại không được nhắc «the reference picture»."""
        f, asked = film(), []
        f["shots"][2].update(ref=None, who=["claire_b2", "alfie_b2"], img="at the park, x; exactly two people")
        def ask(prompt, check):
            asked.append(prompt)
            return self.GOOD, check(self.GOOD)
        self.assertTrue(doi_canh.rewrite_shot(f, 2, OUTFITS, [], ask))
        self.assertNotIn("reference picture", f["shots"][2]["img"])
        self.assertNotIn("reference picture", asked[0])

TAGS_B = dict(TAGS)


class OneShot(unittest.TestCase):
    """13/12/2026: hai nửa câu «while / as» hay sinh thêm người; bộ viết lại phải ra một hành động chung."""

    def test_an_action_split_in_two_is_refused(self):
        for joined in ("{A} waves while {B} claps", "{A} waves as {B} claps", "{A} waves, while {B} claps"):
            bad = doi_canh.check_answer(film(), 0, dict(action=joined, before="x", after="y", animals=0), TAGS_B, "call it a day")
            self.assertTrue(any("one shared action" in b for b in bad), joined)

    def test_the_rule_is_told_to_qwen(self):
        seen = []
        doi_canh.rewrite_shot(film(), 0, OUTFITS, ["x"], ask=lambda prompt, check: (seen.append(prompt), (None, ["x"]))[1])
        self.assertIn("one shared action", seen[0])


class BigPoseRules(unittest.TestCase):
    """Đợt người chê 13/12/2026: ý chính dựa vào vật nhỏ, rót nước, cử động miệng… thì ảnh tĩnh không hiểu được; đề quay đòi quá nhiều."""

    def test_the_writer_of_new_films_is_told_both_rules(self):
        import book_gen
        slot = dict(pair=("claire", "alfie"), extra=None, places=("at the park", "in a kitchen", "in a garden"))
        outfits = {"claire": {"tag": TAGS["A"]}, "alfie": {"tag": TAGS["B"]}}
        prompt = book_gen.film_prompt(2, outfits, "call it a day", "stop working", "B1", "Work", slot)
        self.assertIn(book_gen.PICTURE_RULE, prompt)
        self.assertIn(book_gen.CLIP_RULE, prompt)
        for word in ("pouring", "whispering", "string", "big body pose"):
            self.assertIn(word, book_gen.PICTURE_RULE)
        for word in ("appears", "one small movement", "animals never speak"):
            self.assertIn(word, book_gen.CLIP_RULE)

    def test_a_rewrite_follows_the_same_rules(self):
        import book_gen
        seen = []
        doi_canh.rewrite_shot(film(), 0, OUTFITS, ["x"], ask=lambda prompt, check: (seen.append(prompt), (None, ["x"]))[1])
        self.assertIn(book_gen.PICTURE_RULE, seen[0])
        self.assertIn(book_gen.CLIP_RULE, seen[0])


class BareLetters(unittest.TestCase):
    """13/12/2026, bai609f: Qwen viết «A and B hug the bicycle» ở lời tả clip, chữ trần lọt vào kịch bản."""

    def test_bare_letters_in_the_clip_texts_become_the_characters(self):
        f = film()
        new = {"action": "{A} points at a red ball held by {B}", "before": "A and B look at it", "after": "A hugs B", "animals": 0}
        self.assertTrue(doi_canh.rewrite_shot(f, 0, OUTFITS, [], lambda p, check: (new, check(new))))
        self.assertEqual(f["shots"][0]["before"], f"{TAGS['A']} and {TAGS['B']} look at it")
        self.assertEqual(f["shots"][0]["after"], f"{TAGS['A']} hugs {TAGS['B']}")


class EchoedTemplate(unittest.TestCase):
    """13/12/2026, bai608a: Qwen chép nguyên câu mẫu «the first 3 silent seconds» làm lời tả clip."""

    def test_the_answer_form_copied_back_is_refused(self):
        for k, echo in (("before", "the first 3 silent seconds"), ("after", "The reaction in the last 2 seconds."), ("action", "what is visible")):
            new = dict(action="{A} points at a red ball held by {B}", before="x", after="y", animals=0)
            new[k] = echo
            bad = doi_canh.check_answer(film(), 0, new, TAGS_B, "call it a day")
            self.assertTrue(any("placeholder" in b for b in bad), k)


class Hazard(unittest.TestCase):
    """Thầy 10/12/2026: không vẽ trẻ em trong cảnh nguy hiểm. Cảnh như vậy bị giữ lại, không vẽ và không dựng clip, đến khi viết lại."""

    def held(self, i=0, **change):
        data = film()
        data["shots"][i].update(change)
        return kiem_de.hazard(data["shots"][i], TAGS, i, ("B",))

    def test_the_scenes_that_slipped_through_are_held(self):
        A, B = TAGS["A"], TAGS["B"]
        for change in (dict(img=f"in the kitchen, {A} holds a wooden plank above {B} who hugs a soft toy; exactly two people"),
                       dict(img=f"at the diner, {A} points at a box while {B} looks at a real stove.; exactly two people"),
                       dict(img=f"in a bakery, {B} opens the oven door to smell them; exactly two people"),
                       dict(before=f"{B} reaches a hand toward the hot stove top."),
                       dict(after=f"{B} climbs onto the pony."),
                       dict(img=f"at the park, {B} stands on a small stool to reach a book; exactly two people")):
            self.assertTrue(self.held(**change), change)

    def test_a_calm_scene_and_a_scene_without_children_are_not_held(self):
        self.assertFalse(self.held())
        data = film()
        data["shots"][0].update(img=f"{TAGS['A']} stands on a ladder; exactly one person")
        self.assertFalse(kiem_de.hazard(data["shots"][0], TAGS, 0, ()))

    def test_a_doll_lying_on_the_floor_looks_like_a_fallen_baby(self):
        for text in ("points at a sleeping doll on the floor", "looks at a doll lying on the rug"):
            self.assertTrue(self.held(img=f"in a shop, {TAGS['B']} {text}; exactly one person"), text)
        self.assertFalse(self.held(img=f"at home, {TAGS['B']} hugs a doll; exactly one person"))

    def test_clothes_are_not_hazards(self):
        self.assertFalse(self.held(img=f"at home, {TAGS['B']} in a green jumpsuit sits on the rug with a fire engine; exactly one person"))


    def test_a_rewrite_that_keeps_a_child_in_danger_is_refused(self):
        answer = dict(action="at the park, {A} waves while {B} claps", before="{B} climbs the ladder.", after="they smile", animals=0)
        bad = doi_canh.check_answer(film(), 0, answer, TAGS_B, "call it a day")
        self.assertTrue(any("child" in b for b in bad), bad)


    def test_a_second_try_does_not_show_qwen_the_unsafe_picture(self):
        seen = []
        data = film()
        data["shots"][0]["img"] = f"at the park, {TAGS['B']} stands on a chair; exactly one person"
        doi_canh.rewrite_shot(data, 0, OUTFITS, ["a child could get hurt"], ask=lambda p, c: (seen.append(p), (None, ["x"]))[1], anew=True)
        self.assertNotIn("stands on a chair", seen[0])
        self.assertIn("do NOT reuse it", seen[0])


    def test_an_edited_frame_is_rewritten_knowing_what_the_source_picture_shows(self):
        # bai619c-T: ảnh mẫu có con gấu sáng to mà đề không nhắc, máy vẽ thay con gấu bằng một cậu bé thứ hai
        seen = []
        data = film()
        data["shots"][1]["img"] = f"at the park, {TAGS['A']} shows {TAGS['B']} a giant glowing bear on the water; exactly two people"
        ask = lambda p, c: (seen.append(p), (None, ["x"]))[1]
        doi_canh.rewrite_shot(data, 2, OUTFITS, ["người: thấy 3, kịch bản 2"], ask=ask)
        self.assertIn("giant glowing bear", seen[0])
        doi_canh.rewrite_shot(data, 0, OUTFITS, ["x"], ask=ask)
        self.assertNotIn("giant glowing bear", seen[1])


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

    def test_the_same_reason_twice_is_enough_except_for_the_third_shot(self):
        twice = {"ok": False, "fails": 2, "lap": True}
        self.assertTrue(doi_canh.due("bai609a-den", twice))
        self.assertTrue(doi_canh.due("bai609a-P", twice))
        self.assertFalse(doi_canh.due("bai609a-T", twice))          # cảnh ba đổi cách khác trước: bỏ ảnh khung trước (worker.frame_parts)


class AnimalsTheMachineCounts(unittest.TestCase):
    """15/12: «barks at a beetle», «drags a blue whale»: máy soát không biết đó là con vật nên đòi đúng số, khung trượt mãi."""

    def test_every_animal_word_the_writer_knows_is_allowed_to_be_counted(self):
        known = books.OTHER_ANIMALS | {w for group in books.PET_WORDS.values() for w in group.split()}
        self.assertEqual(sorted(book_gen.ANIMAL_WORDS - known), [])

    def test_a_beetle_in_the_scene_lifts_the_upper_limit(self):
        shot = dict(who=["alfie_b2", "biscuit_b2"], ref=None, img="in a barn, a boy and a dog watch a beetle; exactly one person and one dog")
        self.assertEqual(books.head(dict(shots=[shot] * 4, heads=[[1, 1]] * 4), 0), (1, (1, 99)))


class RewritesMayNameToysAndTheCastPet(unittest.TestCase):
    """15/12: Qwen viết «a toy whale», «{B} the parrot» đều bị bác «extra animals» nên không bao giờ viết đạt."""

    def bad(self, action):
        f = film()
        f["shots"] = [dict(s, who=["claire_b2", "biscuit_b2"]) for s in f["shots"]]
        f["shots"][2]["who"] = []
        tags = {"A": TAGS["A"], "B": "the scruffy mongrel with a blue bandana"}
        answer = dict(action=action, before="they look", after="they smile", animals=1)
        return [w for w in doi_canh.check_answer(f, 0, answer, tags, "go to the dogs") if "extra animals" in w]

    def test_toys_and_the_cast_species_are_fine(self):
        for action in ("{A} and {B} drag a large blue whale toy across the sand", "{A} and {B} look at a big toy bear on a bench",
                       "{A} points at a soft teddy bear beside {B} the dog", "{A} and {B} share a plush rabbit"):
            self.assertEqual(self.bad(action), [], action)

    def test_a_real_extra_animal_is_still_refused(self):
        self.assertTrue(self.bad("{A} and {B} watch a squirrel on the fence"))


class RepairNotes(unittest.TestCase):
    """15/12, bai708c-den: Qwen viết «{A} stands … while {B} sits» cả bốn lượt vì lời nhắc chỉ lặp lại luật, không chỉ cách sửa."""

    def test_two_actions_get_a_worked_way_out(self):
        note = book_gen.hint("write one shared action in one main clause: no «while» or «as» joining two separate actions")
        self.assertIn("Do not use the words", note)
        self.assertIn("{A} shows {B}", note)

    def test_qwen_gets_twelve_tries_to_write_a_scene(self):
        # bai712c-den: mỗi lượt hỏng một lỗi nhỏ khác (while, thiếu B, chữ «boy»), bốn lượt không đủ; 15/12: 43/221 lượt đổi đề vẫn trượt sau sáu lượt
        # (bai733d-P, bai730b-P: «while {B} sits nearby» sáu lần liền rồi đạt ở lượt sáu hoặc hai)
        seen = {}
        def fake(prompt, check, tries=5, **kw):
            seen["tries"] = tries
            return None, ["x"]
        with mock.patch.object(book_gen, "ask", fake):
            doi_canh.rewrite_shot(film(), 0, OUTFITS, [])
        self.assertEqual(seen["tries"], 12)

    def test_a_bug_in_the_scene_may_be_counted(self):
        self.assertIn("bug", books.OTHER_ANIMALS)


class PlainPlace(unittest.TestCase):
    """13/12/2026: nơi công cộng làm máy vẽ tự thêm biển chữ méo; đổi nơi chốn thì sạch 9/10, đổi hạt giống hay dặn «biển trơn» thì không."""

    def film(self):
        img = lambda ref: f"at the outdoor fruit market, {'the same scene' if ref else 'the girl smiles'}; exactly one person"
        return {"shots": [{"ref": None, "img": img(None)}, {"ref": None, "img": img(None)}, {"ref": "F", "img": img("F")}, {"ref": None, "img": img(None)}]}

    def test_the_frame_and_everything_drawn_from_it_move_together(self):
        film = self.film()
        self.assertEqual(doi_canh.move_to_plain_place(film, 1, passed=lambda i: False), [1, 2])
        new = doi_canh.PLAIN_PLACES["at the outdoor fruit market"]
        self.assertTrue(film["shots"][1]["img"].startswith(new + ", ") and film["shots"][2]["img"].startswith(new + ", "))
        self.assertTrue(film["shots"][0]["img"].startswith("at the outdoor fruit market"))

    def test_a_continued_scene_moves_its_source_with_it(self):
        self.assertEqual(doi_canh.move_to_plain_place(self.film(), 2, passed=lambda i: False), [1, 2])

    def test_nothing_moves_when_a_frame_of_the_group_is_already_accepted(self):
        film = self.film()
        self.assertEqual(doi_canh.move_to_plain_place(film, 2, passed=lambda i: i == 1), [])
        self.assertEqual(film, self.film())

    def test_a_place_that_is_already_plain_stays(self):
        film = {"shots": [{"ref": None, "img": "on a sandy beach, she waves; exactly one person"}]}
        self.assertEqual(doi_canh.move_to_plain_place(film, 0, passed=lambda i: False), [])

    def test_the_new_places_draw_no_signs_and_hold_no_danger(self):
        for new in doi_canh.PLAIN_PLACES.values():
            self.assertFalse(kiem_de.public_place(f"{new}, x"), new)
            self.assertIsNone(kiem_de.DANGER.search(new), new)
            self.assertNotIn(new, doi_canh.PLAIN_PLACES)


class CalmMouths(unittest.TestCase):
    """13/12/2026: «puffs her cheeks» thành cái mõm chu ra trong ảnh, người duyệt chê hai khung liền."""

    def shot(self, **text):
        return books.shots_of({"shots": [dict(who=[], ref=None, voice="x", en="Hello.", **{"img": "", "before": "", "after": "", **text})]})[0]

    def test_puffed_cheeks_and_pouts_never_reach_the_prompts(self):
        for text in ("she puffs her cheeks and hops", "he puffs cheeks out.", "the pony looks grumpy and puffs its cheeks.", "a grumpy pouting face",
                     "she crosses arms and pouts.", "she pouts and looks away"):
            got = self.shot(img=text, before=text, after=text)
            for field in ("img", "before", "after"):
                self.assertNotRegex(got[field], r"(?i)puff|pout|cheek", f"{field}: {got[field]}")

    def test_other_text_is_left_alone(self):
        text = "a puffy jacket, rosy cheeks and a cheerful shout"
        self.assertEqual(self.shot(img=text)["img"], text)


if __name__ == "__main__":
    unittest.main()
