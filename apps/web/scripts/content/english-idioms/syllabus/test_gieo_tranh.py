import unittest

from gieo_tranh import seed, slots

PART = '<h3 id="muc-%d-x">%d. x</h3><figure><audio src="{{AUD:%s}}"></audio></figure>'


class SlotsTest(unittest.TestCase):
    def test_each_new_idiom_gets_its_lesson_and_section_number(self):
        dump = {"lessons": [{"id": "L1", "contentItems": [{"id": "c1"}]}]}
        patch = {"content": [{"id": "c1", "html": "<p>intro</p>" + PART % (2, 2, "tm-1") + PART % (5, 5, "tm-2")}]}
        self.assertEqual(slots(patch, dump), {"tm-1": "L1-2", "tm-2": "L1-5"})


class SeedTest(unittest.TestCase):
    def test_a_picture_still_being_drawn_is_handed_over_by_its_job_id(self):
        state, copies = seed({}, {"tm-1": {"image_id": "abc", "scene": "a bridge"}}, {"tm-1": "L1-2"})
        self.assertEqual(state, {"L1-2": {"image_id": "abc", "scene": "a bridge"}})
        self.assertEqual(copies, [])

    def test_a_finished_picture_is_copied_and_still_has_to_pass_the_check(self):
        state, copies = seed({}, {"tm-1": {"image_id": "abc", "image": "tm-1.webp", "scene": "s"}}, {"tm-1": "L1-2"})
        self.assertEqual(state["L1-2"], {"image_id": "abc", "image": "L1-2.webp", "scene": "s"})
        self.assertEqual(copies, [("tm-1.webp", "L1-2.webp")])

    def test_the_old_idiom_picture_of_the_same_slot_is_forgotten(self):
        state, _ = seed({"L1-2": {"image": "L1-2.webp", "ok": True}, "L9-1": {"ok": True}},
                        {"tm-1": {"image_id": "abc", "scene": "s"}}, {"tm-1": "L1-2"})
        self.assertEqual(state, {"L1-2": {"image_id": "abc", "scene": "s"}, "L9-1": {"ok": True}})

    def test_an_idiom_that_was_never_sent_is_left_for_the_automatic_job(self):
        state, _ = seed({"L1-2": {"ok": True}}, {}, {"tm-1": "L1-2"})
        self.assertEqual(state, {})


if __name__ == "__main__":
    unittest.main()
