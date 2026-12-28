"""Chạy: python3 -m unittest test_chu_tran. Đề thật của Book 2 còn chữ A/B trần (13/12/2026): máy vẽ ra bốn người trong khi đề đòi hai."""
import re
import unittest

import book_gen
import books
import fix_ab


class MarkBare(unittest.TestCase):
    def test_bare_letters_become_marks(self):
        self.assertEqual(books.mark_bare("A holds a duck call while B holds a horn"), "{A} holds a duck call while {B} holds a horn")
        self.assertEqual(books.mark_bare("A, B, and C sit while A pours milk for C."), "{A}, {B}, and {C} sit while {A} pours milk for {C}.")
        self.assertEqual(books.mark_bare("B offers A a red apple and A's hat"), "{B} offers {A} a red apple and {A}'s hat")
        for text, out in (("making A drop it", "making {A} drop it"), ("startling A slightly.", "startling {A} slightly."),
                          ("showing A winning", "showing {A} winning"), ("A dropped the worm", "{A} dropped the worm")):
            self.assertEqual(books.mark_bare(text), out)

    def test_the_article_stays(self):
        for text in ("A gust of wind blows", "in a shop, A small dog rolls a wheel", "A bus pulls up", "A curly-haired character looks",
                     "A light breeze blows", "{A} waves at {B}"):
            self.assertEqual(books.mark_bare(text), text)


class Repair(unittest.TestCase):
    def test_bare_letters_do_not_add_the_same_people_again(self):
        shot = {"action": "A holds a horn while B claps", "place": "in the park", "before": "A and B stand", "after": "B nods", "line": "Call it a day!", "speaker": "A"}
        f = {"pair": ["harper", "arthur"], "extra": None, "hl": "call it a day", "core": "call", "shots": [dict(shot) for _ in range(4)]}
        out = book_gen.repair(f, ["harper", "arthur"], "call it a day")
        self.assertEqual(out["shots"][0]["action"], "{A} holds a horn while {B} claps")
        self.assertEqual(out["shots"][0]["before"], "{A} and {B} stand")


class FixStored(unittest.TestCase):
    TAGS = {"A": "the tall woman in a burgundy blouse", "B": "the bearded grandfather in a tweed cap"}

    def test_stored_prompt_names_each_person_once_and_drops_background_animals(self):
        img = ("at the duck pond, A holds a duck call while B holds a horn, while the tall woman in a burgundy blouse stands nearby, "
               "while the bearded grandfather in a tweed cap stands nearby; exactly two people and one animal")
        self.assertEqual(fix_ab.fix_img(img, self.TAGS, ["harper", "arthur"]),
                         "at the duck pond, the tall woman in a burgundy blouse holds a duck call while the bearded grandfather in a tweed cap holds a horn; exactly two people")

    def test_someone_really_missing_from_the_action_stays(self):
        img = "in the yard, the tall woman in a burgundy blouse waves, while the bearded grandfather in a tweed cap stands nearby; exactly two people"
        self.assertEqual(fix_ab.fix_img(img, self.TAGS, ["harper", "arthur"]), img)

    def test_a_short_name_or_both_characters_is_not_added_again(self):
        tags = {"A": "the grandfather in a purple tweed vest", "B": "the short boy in turquoise swim trunks"}
        img = "in a bakery, The grandfather and The short boy share a milkshake, while the grandfather in a purple tweed vest stands nearby; exactly two people"
        self.assertEqual(fix_ab.fix_img(img, tags, ["arthur", "leo"]),
                         "in a bakery, the grandfather in a purple tweed vest and The short boy share a milkshake; exactly two people")
        img = ("in a garden, Both characters hold their noses, while the grandfather in a purple tweed vest stands nearby, "
               "while the short boy in turquoise swim trunks stands nearby; exactly two people")
        self.assertEqual(fix_ab.fix_img(img, tags, ["arthur", "leo"]),
                         "in a garden, the grandfather in a purple tweed vest and the short boy in turquoise swim trunks hold their noses; exactly two people")

    def test_a_cast_pet_keeps_its_count_and_is_named_once(self):
        tags = {"A": "the woman in a mustard blazer", "B": "the gray parrot with a navy bandana"}
        img = "at the market, A lifts apples and B the parrot flies up; exactly one person and one parrot"
        self.assertEqual(fix_ab.fix_img(img, tags, ["claire", "pepper"]),
                         "at the market, the woman in a mustard blazer lifts apples and the gray parrot with a navy bandana flies up; exactly one person and one parrot")


class Heads(unittest.TestCase):
    def test_background_animals_are_not_counted_strictly(self):
        data = {2: {"films": {"bai609a": {"heads": [[2, 1], [1, 1], [2, 0], [2, 0]], "shots": [
            {"who": ["harper_b2", "arthur_b2"]}, {"who": ["claire_b2", "pepper_b2"]}, {"who": []}, {"who": ["harper_b2", "arthur_b2"]}]}}}}
        old, books.load = books.load, lambda: data
        try:
            self.assertEqual(books.heads()["bai609a"], [(2, (0, 99)), (1, 1), (2, 0), (2, 0)])
        finally:
            books.load = old


class AnimalCount(unittest.TestCase):
    """13/12/2026: đề có chó, ao vịt hay gấu bông mà sổ ghi 0 con vật thì ảnh đúng bị loại mãi (bai612f-T: 19 lượt)."""

    def head(self, img, heads=(2, 0), who=("claire_b2", "ben_b2"), ref=None, first=""):
        shots = [dict(who=list(who), ref=None, img=first or img), dict(who=list(who), ref=ref, img=img)]
        return books.head(dict(heads=[list(heads)] * 2, shots=shots), 1)

    def test_an_animal_or_stuffed_toy_outside_the_cast_is_not_counted_exactly(self):
        for img in ("on a beach, they stand as a golden retriever brings a wet ball",
                    "at the town park by the duck pond, he holds a soft ball",
                    "in a room, she holds a box while he sits hugging a soft toy",
                    "in a room, he holds a teddy bear"):
            self.assertEqual(self.head(img), (2, (0, 99)), img)

    def test_the_cast_pet_alone_is_still_counted(self):
        pet = ("claire_b2", "biscuit_b2")
        self.assertEqual(self.head("she pats the scruffy mongrel dog; exactly one person and one dog", (1, 1), pet), (1, 1))
        self.assertEqual(self.head("they play with a soft toy car and a ball"), (2, 0))

    def test_an_edited_frame_keeps_the_animals_of_its_source(self):
        shots = [dict(who=["claire_b2"], ref=None, img="x"), dict(who=["claire_b2"], ref=None, img="a golden retriever runs"),
                 dict(who=[], ref="F", img="the same scene, she smiles")]
        self.assertEqual(books.head(dict(heads=[[1, 0]] * 3, shots=shots), 2), (1, (0, 99)))
        shots = [dict(who=["claire_b2"], ref=None, img="a golden retriever runs"), dict(who=[], ref="den", img="the same scene, she smiles")]
        self.assertEqual(books.head(dict(heads=[[1, 0]] * 2, shots=shots), 1), (1, (0, 99)))


class DollCount(unittest.TestCase):
    """13/12/2026: máy soát đếm búp bê là người (bai614e-F trượt 5 lượt liền); hỏi lại câu khác vẫn đếm."""

    def head(self, img):
        return books.head(dict(heads=[[2, 0]], shots=[dict(who=["claire_b2", "ben_b2"], ref=None, img=img)]), 0)

    def test_a_doll_may_be_counted_as_one_more_person(self):
        for img in ("they hold a tiny newborn doll", "a stern-faced mannequin stands by", "a giant statue of the girl", "he brushes a garden gnome", "a scarecrow waves"):
            self.assertEqual(self.head(img)[0], (2, 3), img)

    def test_like_a_statue_is_not_a_doll(self):
        self.assertEqual(self.head("she stands perfectly still like a statue")[0], 2)


class PetPossessive(unittest.TestCase):
    def test_the_pets_nose_is_left_alone(self):
        tag = "The chestnut pony with a white halter"
        img = f"in a barn, she holds {tag} the pony's nose"
        members = [k for k, v in books.PETS.items() if v == "pony"][:1]
        self.assertEqual(fix_ab.fix_img(img, {"A": "the girl in red", "B": tag}, ["claire_b2"] + members), img)


class NameEveryone(unittest.TestCase):
    """13/12/2026: 184 cảnh P đòi «exactly three people» mà chỉ tả hai người: máy vẽ chép thêm một người, máy soát đếm đủ 3 nên cho qua."""

    OUTFITS = {"oscar": {"tag": "the sturdy boy in a yellow jacket"}, "leo": {"tag": "the lanky man in an olive suit"},
               "ben": {"tag": "the broad man in a lavender shirt"}, "arthur": {"tag": "the bearded grandfather in an orange cap"},
               "pepper": {"tag": "the African gray parrot with a blue bandana"}, "marmalade": {"tag": "the fluffy cat with a brown collar"}}

    def name(self, img, who):
        return books.name_missing(img, who, self.OUTFITS)

    def test_a_person_left_out_is_placed_in_the_picture(self):
        img = "in a bakery, the broad man in a lavender shirt points at pastries while the sturdy boy in a yellow jacket looks on.; exactly three people"
        self.assertEqual(self.name(img, ["oscar_b2", "leo_b2", "ben_b2"]),
                         "in a bakery, the broad man in a lavender shirt points at pastries while the sturdy boy in a yellow jacket looks on, "
                         "and the lanky man in an olive suit stands close by and smiles; exactly three people")

    def test_a_pet_left_out_sits_or_perches_close_by(self):
        img = "in a room, the broad man in a lavender shirt waves; exactly one person and one parrot"
        self.assertIn(", and the African gray parrot with a blue bandana perches close by; exactly", self.name(img, ["ben", "pepper"]))

    def test_a_short_name_is_replaced_instead_of_adding_a_second_one(self):
        img = "at the stop, The grandfather and the cat share a red umbrella under the cat's hat.; exactly one person and one cat"
        out = self.name(img, ["arthur", "marmalade"])
        self.assertTrue(out.startswith("at the stop, the bearded grandfather in an orange cap and the fluffy cat with a brown collar share"), out)
        self.assertNotIn("close by", out)

    def test_a_complete_picture_is_left_alone(self):
        img = "in a bakery, the sturdy boy in a yellow jacket waves; exactly one person"
        self.assertEqual(self.name(img, ["oscar"]), img)


class StoredScripts(unittest.TestCase):
    """Kịch bản lưu trong books/ không còn chỗ nào fix_ab phải sửa."""

    def test_no_stored_scene_puts_a_child_in_danger(self):
        import doi_canh
        self.assertEqual(doi_canh.held(), {})                       # thầy 10/12/2026: không vẽ trẻ em trong cảnh nguy hiểm

    def test_the_people_counted_by_the_check_match_the_scene_text(self):
        """bai740c-4 (29/12/2026): cảnh viết lại thành ba người mà số người máy soát đòi vẫn là hai → sáu ảnh đúng bị loại."""
        n = {"one": 1, "two": 2, "three": 3, "four": 4}
        left = [f"{code}-{i + 1}" for _, data in sorted(books.load().items()) for code, film in data["films"].items()
                for i, shot in enumerate(film["shots"])
                for m in [re.search(r"exactly (\w+) (?:people|person)", shot["img"])] if m and n.get(m.group(1), film["heads"][i][0]) != film["heads"][i][0]]
        self.assertEqual(left, [], "số người trong heads khác lời tả cảnh")

    def test_no_stored_scene_still_needs_the_repair(self):
        left = []
        for book, data in sorted(books.load().items()):
            for code, film in data["films"].items():
                left += [f"{code}-{i}" for i, _ in fix_ab.fix_film(film, data["outfits"])]
        self.assertEqual(left[:5], [], f"{len(left)} cảnh còn phải sửa: chạy python3 fix_ab.py --apply")

    def test_a_continued_scene_keeps_the_place_of_the_picture_it_is_drawn_from(self):
        place = lambda shot: shot["img"].split(",")[0].strip().lower()
        left = [f"{code}-{film['shots'].index(shot)}"
                for book, data in sorted(books.load().items()) for code, film in data["films"].items()
                for shot in film["shots"]
                if shot.get("ref") and place(shot) != place(film["shots"]["den F T P".split().index(shot["ref"])])]
        self.assertEqual(left, [], "cảnh nối ghi nơi chốn khác ảnh gốc")


if __name__ == "__main__":
    unittest.main()
