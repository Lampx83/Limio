"""Chạy: python3 -m unittest test_soat (trong thư mục film). Soát khung, clip và quyết định sinh lại; không gọi mạng."""
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import soat
from lessons import FRAMES, LESSON_FILMS


def seen(people, animals=0, numbers=(), text=False):
    return {"people": people, "animals": animals, "numbers": list(numbers), "text": text}


class BlackBars(unittest.TestCase):
    """Thầy dặn phim 16:9 không dải đen; 14/12 có khung bị máy vẽ sẵn dải đen mà vẫn đạt (bai628b-F, bai630b-den)."""

    def picture(self, vf):
        path = os.path.join(tempfile.mkdtemp(), "a.png")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=0x6a8caf:s=640x360", "-vf", vf, "-frames:v", "1", path], check=True)
        return path

    def test_a_full_picture_has_none(self):
        self.assertFalse(soat.black_edges(self.picture("null")))

    def test_a_dark_evening_picture_is_not_a_bar(self):
        self.assertFalse(soat.black_edges(self.picture("lutrgb=r=val*0.3:g=val*0.3:b=val*0.3")))

    def test_a_black_bar_on_either_edge_is_found(self):
        self.assertTrue(soat.black_edges(self.picture("drawbox=x=0:y=0:w=iw:h=30:color=black:t=fill")))
        self.assertTrue(soat.black_edges(self.picture("drawbox=x=0:y=ih-30:w=iw:h=30:color=black:t=fill")))


class GarbledWritingIsFine(unittest.TestCase):
    """Thầy 14/12/2026: «Vì đây là phim hoạt hình, thương hiệu ko có thật, vì vậy chữ méo vẫn ok». Máy không soát chữ trên giấy,
    sách, biển nữa; phụ đề vẽ chồng lên hình thì vẫn là lỗi."""

    def inspect(self, img, subtitle=False, overlay=False, bars=False):
        film = {"bai999z": {"shots": [{"who": [], "img": img}]}}
        asked = []
        def look(jpeg, question=soat.ASK):
            asked.append(question)
            if question == soat.ASK: return {"people": 1, "animals": 0, "subtitle": subtitle, "signs": True}
            if question == soat.ASK_OVERLAY: return {"overlay": overlay}
            return {"words": ["BREELETON", "COUNTDY"], "garbled": True}
        with mock.patch.dict(soat.LESSON_FILMS, film), mock.patch.object(soat, "look", look), mock.patch.object(soat, "_jpeg", lambda *a, **k: b""), \
             mock.patch.object(soat, "arthur_capless", lambda *a: False), mock.patch.object(soat, "arthur_bushy", lambda *a: False), \
             mock.patch.object(soat, "has_child", lambda k: False), mock.patch.dict(soat.EXPECT, {"bai999z-den": soat._e(1)}), \
             mock.patch.object(soat, "black_edges", lambda path: bars):
            return soat.inspect("bai999z-den", "x.png"), asked

    def test_black_bars_above_or_below_the_picture_fail(self):
        self.assertEqual(self.inspect("she waves; exactly one person", bars=True)[0], [soat.BARS])

    def test_broken_words_on_paper_and_signs_pass(self):
        for img in ("she balances a giant paper bill; exactly one person", "at the county fair, she waves; exactly one person"):
            problems, asked = self.inspect(img)
            self.assertEqual(problems, [])
            self.assertEqual(asked, [soat.ASK, soat.ASK_OVERLAY, soat.ASK_HANDS])

    def test_a_subtitle_painted_over_the_picture_still_fails(self):
        problems, asked = self.inspect("she waves; exactly one person", subtitle=True)
        self.assertEqual(problems, [soat.TEXT])
        self.assertNotIn(soat.ASK_OVERLAY, asked)                 # đã biết là có chữ đè thì không hỏi thêm

    def test_a_fake_player_bar_the_general_question_misses_fails(self):
        # bai637a-F (14/12): hai dải chữ kiểu trình phát video đè lên hình, câu hỏi chung trả «không phụ đề» 8/8 lượt
        self.assertEqual(self.inspect("he holds a ball; exactly one person", overlay=True)[0], [soat.TEXT])


class CapInClips(unittest.TestCase):
    """13/12/2026, clip thử bai618b-c4: ông cởi mũ đội cho mèo mà máy soát clip không hỏi tới mũ."""

    def capless(self, caps, img="in a bakery, he holds a kitten", who="arthur_b4"):
        film = {"bai999z": {"shots": [{"who": [who], "img": img}] * 4}}
        seen = iter(caps)
        with mock.patch.dict(soat.LESSON_FILMS, film), mock.patch.object(soat, "look", lambda j, q=soat.ASK: {"grandfather_cap": next(seen)}), \
             mock.patch.object(soat, "_jpeg", lambda *a, **k: b""), mock.patch.object(soat, "duration", lambda p: 10.0):
            return soat.cap_off_in_clip("bai999z-c4", "x.mp4")

    def test_a_cap_gone_in_most_samples_fails(self):
        self.assertTrue(self.capless([True, False, False]))

    def test_one_odd_reading_passes(self):
        self.assertFalse(self.capless([True, False, True]))
        self.assertFalse(self.capless([True, True, True]))

    def test_a_scene_without_him_is_not_judged_even_if_another_scene_has_him(self):
        shots = [{"who": ["arthur_b4"], "img": "x"}] * 3 + [{"who": ["june_b4"], "img": "x"}]
        with mock.patch.dict(soat.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(soat, "look", lambda *a, **k: {"grandfather_cap": False}), \
             mock.patch.object(soat, "_jpeg", lambda *a, **k: b""), mock.patch.object(soat, "duration", lambda p: 10.0):
            self.assertFalse(soat.cap_off_in_clip("bai999z-c4", "x.mp4"))

    def test_films_without_him_and_scenes_about_the_cap_are_left_alone(self):
        self.assertFalse(self.capless([False, False, False], who="june_b4"))
        self.assertFalse(self.capless([False, False, False], img="in a bakery, he lifts his cap"))


class SpeechCheckWhere(unittest.TestCase):
    """13/12/2026: máy nghe lại chỉ tìm clip ở thư mục Book 1, nên clip Book 2–35 không bao giờ soát được."""

    def test_a_book_clip_is_looked_for_where_it_was_made(self):
        cmd = soat.listen_cmd("bai606a-c1", "/h/idiom-film/out-b/clips/bai606a-c1.mp4", "/h/idiom-film/code-b/film", "/h")
        self.assertIn("FILM_OUT=/film/out-b", cmd)
        self.assertEqual(cmd[-3:], ["/film/code-b/film/loi.py", "--check", "bai606a-c1"])

    def test_a_film_folder_reached_through_a_link_is_still_found(self):
        # trên 232 ~/idiom-film là đường tắt sang ổ dữ liệu; mã biết đường thật, người gọi biết đường tắt (13/12)
        import os, tempfile
        with tempfile.TemporaryDirectory() as tmp:
            tmp = os.path.realpath(tmp)
            os.makedirs(tmp + "/data/idiom-film/code-b/film"); os.makedirs(tmp + "/h")
            os.symlink(tmp + "/data/idiom-film", tmp + "/h/idiom-film")
            cmd = soat.listen_cmd("bai606a-c1", tmp + "/h/idiom-film/thu/clips/bai606a-c1.mp4", tmp + "/data/idiom-film/code-b/film", tmp + "/h")
        self.assertIn("FILM_OUT=/film/thu", cmd)
        self.assertEqual(cmd[-3], "/film/code-b/film/loi.py")

    def test_a_trial_folder_works_too(self):
        cmd = soat.listen_cmd("bai606a-c1", "/h/idiom-film/thu-clip-sach/clips/bai606a-c1.mp4", "/h/idiom-film/code-b/film", "/h")
        self.assertIn("FILM_OUT=/film/thu-clip-sach", cmd)


class DigitPromptTest(unittest.TestCase):
    def test_digit_frames_write_each_digit_as_a_numeral_and_forbid_others(self):
        # 05/12: «shaped like the number eight» ra số 3, «numbers six and seven» ra 5, 6, 2, 7
        for key, want in soat.EXPECT.items():
            if want["digits"] is None: continue
            film, part = key.rsplit("-", 1)
            img = LESSON_FILMS[film]["shots"][FRAMES.index(part)]["img"]
            for d in want["digits"]:
                self.assertRegex(img, rf"\bdigit {d}\b", key)
            self.assertIn("no other numbers", img, key)


class JudgeTest(unittest.TestCase):
    def test_frame_matching_its_script_passes(self):
        self.assertEqual(soat.judge(soat.EXPECT["bai002a-P"], seen(2, 1)), [])

    def test_an_extra_person_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002a-P"], seen(3, 1)))

    def test_wrong_number_sculpture_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002b-den"], seen(2, numbers=[3])))
        self.assertEqual(soat.judge(soat.EXPECT["bai002b-den"], seen(2, numbers=["8"])), [])

    def test_sixes_and_sevens_reject_an_eight(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002d-den"], seen(1, numbers=[6, 6, 8, 7])))
        self.assertEqual(soat.judge(soat.EXPECT["bai002d-den"], seen(1, numbers=[6, 7, 6])), [])

    def test_drawn_caption_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002c-T"], seen(2, text=True)))

    def test_allowed_range(self):
        self.assertEqual(soat.judge(soat.EXPECT["bai002b-T"], seen(3)), [])

    def test_unreadable_answer_is_a_failure_not_a_pass(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002c-T"], {}))

    def test_answer_wrapped_in_a_code_fence(self):
        self.assertEqual(soat.parse('```json\n{"people": 2}\n```'), {"people": 2})

    def test_every_frame_of_lessons_2_and_3_has_an_expected_cast(self):
        keys = {f"{film}-{part}" for film in LESSON_FILMS if film[:6] in ("bai002", "bai003") for part in FRAMES}
        self.assertEqual(keys - set(soat.EXPECT), set())


@mock.patch.object(soat, "zoom_of", lambda path: 1.0)      # máy đo chạy trong docker của máy chủ
class ClipTest(unittest.TestCase):
    """05/12 khuôn video cắt dải đáy nên phụ đề ở đó từng được bỏ qua. 07/12 thầy chốt: clip gốc không được có chữ ở đâu cả
    (bai601a-c4 có «Pracci makes peferect!» mà vẫn đạt), nên soát cả khung hình, ở nhiều thời điểm trải đều clip."""

    def test_captions_are_looked_for_on_the_whole_picture_across_the_clip(self):
        seen = []
        kept = soat._jpeg, soat.look, soat.listen, soat.duration
        soat._jpeg = lambda path, at=None, crop=False: str((at, crop)).encode()
        soat.look = lambda jpeg, question=None: seen.append((jpeg.decode(), question)) or {"subtitle": False}
        soat.listen = lambda key, path: {"ok": True, "heard": ""}
        soat.duration = lambda path: 8.0
        try:
            self.assertEqual(soat.inspect("bai002a-c1", "x.mp4"), [])
        finally:
            soat._jpeg, soat.look, soat.listen, soat.duration = kept
        text = [at for at, q in seen if q == soat.ASK_CLIP]
        self.assertEqual(text, [str((t, False)) for t in (1.2, 2.4, 3.6, 4.8, 6.0, 7.36)])
        hands = [at for at, q in seen if q == soat.ASK_HANDS]
        self.assertEqual(hands, [str((t, False)) for t in (0.4, 1.2, 2.4, 3.6, 4.8, 6.0, 7.36)])

    def test_a_caption_at_any_moment_fails_the_clip(self):
        kept = soat._jpeg, soat.look, soat.listen, soat.duration
        soat._jpeg = lambda path, at=None, crop=False: str(at).encode()
        soat.look = lambda jpeg, question=None: {"subtitle": jpeg == b"6.0"}
        soat.listen = lambda key, path: {"ok": True, "heard": ""}
        soat.duration = lambda path: 8.0
        try:
            self.assertEqual(soat.inspect("bai601a-c4", "x.mp4"), ["có chữ vẽ vào hình"])
        finally:
            soat._jpeg, soat.look, soat.listen, soat.duration = kept

    def test_extra_hand_at_any_moment_fails_the_clip(self):
        # 07/12 bai601a-c3: ông bố chắp tay trước ngực mà vẫn còn tay chống hông; Qwen kê 5 bàn tay cho 2 người ở 15% clip
        kept = soat._jpeg, soat.look, soat.listen, soat.duration
        soat._jpeg = lambda path, at=None, crop=False: str(at).encode()
        four = [{"owner": "girl", "where": "keys"}] * 2 + [{"owner": "man", "where": "chest"}] * 2 + [{"owner": "man", "where": "hip"}]
        soat.look = lambda jpeg, question=None: ({"people": 2, "hands": four if jpeg == b"1.2" else four[:4]} if question == soat.ASK_HANDS
                                                 else {"subtitle": False})
        soat.listen = lambda key, path: {"ok": True, "heard": ""}
        soat.duration = lambda path: 8.0
        try:
            self.assertEqual(soat.inspect("bai601a-c3", "x.mp4"), [soat.LIMBS])
        finally:
            soat._jpeg, soat.look, soat.listen, soat.duration = kept

    def _real(self, floating_at):
        """Clip 8 giây; Qwen báo vật lơ lửng ở những lúc (giây) trong floating_at."""
        kept = soat._jpeg, soat.look, soat.listen, soat.duration
        soat._jpeg = lambda path, at=None, crop=False: str(at).encode()
        soat.look = lambda jpeg, question=None: ({"floating": jpeg.decode() in floating_at, "fused": False} if question == soat.ASK_REAL
                                                 else {"people": 1, "hands": []} if question == soat.ASK_HANDS else {"subtitle": False})
        soat.listen = lambda key, path: {"ok": True, "heard": ""}
        soat.duration = lambda path: 8.0
        try:
            return [soat.REAL] if soat.unreal_in_clip("x.mp4") else []
        finally:
            soat._jpeg, soat.look, soat.listen, soat.duration = kept

    def test_object_floating_through_the_clip_fails_it(self):
        # thầy 09/12/2026: practice makes perfect, bánh lơ lửng giữa không trung
        self.assertEqual(self._real({"2.0", "4.4", "6.8"}), [soat.REAL])

    def test_one_odd_look_is_not_enough_to_fail_the_clip(self):
        self.assertEqual(self._real({"4.4"}), [])

    def test_realism_is_not_part_of_the_automatic_clip_check(self):
        # máy báo nhầm nhiều: chỉ người xem danh sách quét mới quyết định vẽ lại
        kept = soat._jpeg, soat.look, soat.duration
        soat._jpeg = lambda path, at=None, crop=False: b"x"
        soat.look = lambda jpeg, question=None: {"floating": True, "fused": True} if question == soat.ASK_REAL else {"subtitle": False, "people": 1, "hands": []}
        soat.duration = lambda path: 8.0
        try:
            self.assertEqual(soat.clip_faults("x.mp4"), [])
        finally:
            soat._jpeg, soat.look, soat.duration = kept

    def test_crop_is_the_one_the_film_template_uses(self):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "templates", "phim.py")
        if not os.path.exists(path): self.skipTest("khuôn nằm ở thư mục khác trên máy dựng")
        with open(path, encoding="utf-8") as f: self.assertIn(soat.CROP.replace("scale=1920:-2,", ""), f.read())


class GrowsPeopleInClip(unittest.TestCase):
    """27/12/2026: 19 trong 149 clip mọc thêm người hay con vật lúc quay, máy soát không đếm nên cho đạt."""
    KEY = "bai502a-c1"

    def problems(self, clip, frame={"people": 2, "animals": 0}, limit=soat._e(2), opening=None):
        kept = soat._jpeg, soat.look_counts, soat.duration, soat.expected, soat.os.path.exists, soat.EXPECT
        clip = iter(clip)
        soat._jpeg = lambda path, at=None, crop=False: at
        soat.look_counts = lambda at, tries=3: dict(frame) if at is None else dict(opening or frame) if at == 0 else dict(zip(("people", "animals"), next(clip)))
        soat.duration, soat.expected, soat.os.path.exists = lambda path: 8.0, lambda key: limit, lambda path: True
        soat.EXPECT = {soat.source_of(self.KEY): limit}
        try:
            with mock.patch.object(soat, "strangers", return_value=0): return soat.extra_in_clip(self.KEY, "out/clips/x.mp4")
        finally: soat._jpeg, soat.look_counts, soat.duration, soat.expected, soat.os.path.exists, soat.EXPECT = kept

    def test_a_person_who_grows_in_fails_the_clip(self):
        self.assertTrue(self.problems([(2, 0), (3, 0), (3, 0), (3, 0)]))

    def test_an_extra_person_who_walks_out_still_fails_the_clip(self):
        self.assertTrue(self.problems([(3, 0), (3, 0), (2, 0), (2, 0)]))

    def test_an_extra_animal_fails_the_clip(self):
        self.assertTrue(self.problems([(1, 2)] * 4, {"people": 1, "animals": 1}, soat._e(1, 1)))

    def test_one_odd_count_or_a_hidden_person_is_fine(self):
        # một lần vượt thì đếm thêm hai khung sát hai bên; cả hai đúng số thì là đếm nhầm
        self.assertFalse(self.problems([(2, 0), (3, 0), (1, 0), (2, 0), (2, 0), (2, 0)]))

    def test_an_extra_person_who_passes_through_quickly_fails_the_clip(self):
        # bai614f-c3 hạt 41: người thừa đi qua trong nửa đầu clip, chỉ một trong bốn mốc thấy
        self.assertTrue(self.problems([(3, 0), (2, 0), (2, 0), (2, 0), (2, 0), (3, 0)]))

    def test_people_already_in_the_approved_picture_are_not_blamed_on_the_clip(self):
        # bai636a-P, bai638b-P: người duyệt đã nhận khung nhiều hơn kịch bản một người, quay lại clip không bớt được
        self.assertFalse(self.problems([(3, 0)] * 4, {"people": 3, "animals": 0}))

    def test_a_background_person_the_picture_count_missed_is_not_blamed_on_the_clip(self):
        # bai653a-c4 (31/12/2026): người bán bánh ở nền có sẵn trong ảnh, đếm trên ảnh ra 2, trên clip ra 3; quay lại bao nhiêu lần cũng trượt
        self.assertFalse(self.problems([(3, 0)] * 4, opening={"people": 3, "animals": 0}))

    def test_someone_who_grows_in_after_a_crowded_first_frame_still_fails(self):
        self.assertTrue(self.problems([(3, 0), (4, 0), (4, 0), (4, 0)], opening={"people": 3, "animals": 0}))

    def test_an_unreadable_first_frame_does_not_excuse_the_clip(self):
        self.assertTrue(self.problems([(3, 0)] * 4, opening={"people": None, "animals": None}))

    def test_an_unreadable_answer_is_not_a_fault(self):
        self.assertFalse(self.problems([(None, None)] * 4))

    def with_script(self, before, after, clip, img="two people in a living room"):
        source = soat.source_of(self.KEY); film, part = soat.split(source)
        shots = [{"img": "", "before": "", "after": ""} for _ in soat.FRAMES]
        shots[soat.FRAMES.index(part)] = {"img": img, "before": before, "after": after}
        kept = soat.LESSON_FILMS.get(film); soat.LESSON_FILMS[film] = {"shots": shots}
        try: return self.problems(clip)
        finally:
            if kept is None: soat.LESSON_FILMS.pop(film)
            else: soat.LESSON_FILMS[film] = kept

    def test_an_animal_the_action_asks_for_is_allowed(self):
        # bai631d-c3: lời quay có «points to a fluffy cat sleeping nearby», năm hạt đều bị loại vì «1 con vật, đúng ra 0»
        self.assertFalse(self.with_script("she looks at the shelf.", "she points to a fluffy cat sleeping nearby.", [(2, 1)] * 4))

    def test_more_animals_than_the_action_asks_for_still_fails(self):
        self.assertTrue(self.with_script("she looks at the shelf.", "she points to a fluffy cat sleeping nearby.", [(2, 2)] * 4))

    def test_an_animal_already_in_the_picture_is_not_counted_again(self):
        self.assertTrue(self.with_script("the dog sits.", "the dog barks.", [(2, 1)] * 4, img="two people and a dog"))

    def test_the_problem_does_not_ask_for_a_new_picture(self):
        problem = self.problems([(3, 0)] * 4)
        self.assertFalse(soat.extra_people(problem))


class VerdictTest(unittest.TestCase):
    def test_bad_frame_gets_a_new_seed_and_drags_along_what_was_made_from_it(self):
        state, seeds = {}, {}
        have = {"bai002a-F", "bai002a-T", "bai002a-c2", "bai002a-c3"}
        soat.record(state, seeds, "bai002a-F", "m1", ["thừa người"], have)
        self.assertEqual(seeds["bai002a-F"], 21)
        # clip của F, khung T dựng theo F, và clip của T
        self.assertEqual({k for k in seeds if k != "bai002a-F"}, {"bai002a-c2", "bai002a-T", "bai002a-c3"})

    def test_gives_up_after_three_new_seeds(self):
        state, seeds = {}, {}
        for n in range(3):
            soat.record(state, seeds, "bai002c-P", f"m{n}", ["x"], set())
        self.assertEqual(seeds["bai002c-P"], 41)
        self.assertFalse(state["bai002c-P"].get("review"))
        soat.record(state, seeds, "bai002c-P", "m3", ["x"], set())
        self.assertEqual(seeds["bai002c-P"], 41)
        self.assertTrue(state["bai002c-P"]["review"])

    def test_clip_waits_until_its_frame_has_passed(self):
        state, md5 = {}, {"bai002a-F": "m1"}
        self.assertEqual(soat.gate("bai002a-c2", state, md5.get), "bai002a-F")
        soat.record(state, {}, "bai002a-F", "m1", [], set())
        self.assertIsNone(soat.gate("bai002a-c2", state, md5.get))
        md5["bai002a-F"] = "m2"                       # khung vẽ lại thì phải soát lại
        self.assertEqual(soat.gate("bai002a-c2", state, md5.get), "bai002a-F")

    def test_frame_built_on_another_frame_waits_for_it(self):
        self.assertEqual(soat.gate("bai002a-T", {}, {}.get), "bai002a-F")

    def test_lesson_1_is_not_held_back(self):
        self.assertIsNone(soat.gate("bai001a-c1", {}, {}.get))

    def test_stale_when_missing_or_made_with_another_seed(self):
        self.assertTrue(soat.stale("k", {}, {}))
        self.assertFalse(soat.stale("k", {"k": {"file": "f"}}, {}))
        self.assertTrue(soat.stale("k", {"k": {"file": "f"}}, {"k": 21}))
        self.assertFalse(soat.stale("k", {"k": {"file": "f", "seed": 21}}, {"k": 21}))

    def test_blocked_clips_go_behind_everything_that_can_run(self):
        todo = ["bai002a-c1", "bai002a-c2", "bai002a-F", "bai003a-den"]
        state = {"bai002a-den": {"md5": "m", "ok": True}}
        self.assertEqual(soat.order(todo, state, {"bai002a-den": "m"}.get), ["bai002a-F", "bai003a-den", "bai002a-c1", "bai002a-c2"])

    def test_all_runnable_pictures_come_before_any_clip(self):
        # thầy 07/12: tạo hết ảnh rồi mới sang video (đổi mô hình qua lại tốn thời gian nạp)
        todo = ["bai601a-c1", "bai601a-c2", "bai605f-den", "bai603b-den"]
        state = {"bai601a-den": {"md5": "m", "ok": True}, "bai601a-F": {"md5": "m", "ok": True}}
        md5 = {"bai601a-den": "m", "bai601a-F": "m"}.get
        self.assertEqual(soat.order(todo, state, md5), ["bai605f-den", "bai603b-den", "bai601a-c1", "bai601a-c2"])

    def test_pictures_the_reviewer_asked_for_go_first(self):
        # thầy 13/12: góp ý đúng thì ưu tiên làm lại, ảnh trước phim sau
        todo = ["bai601a-den", "bai601a-c1", "bai603b-den", "bai605f-den", "bai605f-c1"]
        got = soat.order(todo, {}, lambda k: None, {"bai605f-den", "bai605f-c1"})
        self.assertEqual(got[:3], ["bai605f-den", "bai601a-den", "bai603b-den"])

    def test_lesson_ready_only_when_all_sixteen_pieces_passed(self):
        keys = [f"bai002{f}-{p}" for f in "abcd" for p in ("den", "F", "T", "P", "c1", "c2", "c3", "c4")]
        state = {k: {"md5": "m", "ok": True} for k in keys}
        self.assertTrue(soat.ready(2, state, lambda k: "m"))
        state["bai002c-c4"]["ok"] = False
        self.assertFalse(soat.ready(2, state, lambda k: "m"))


@mock.patch.object(soat, "zoom_of", lambda path: 1.0)      # máy đo chạy trong docker của máy chủ
class SubtitleVsSceneTextTest(unittest.TestCase):
    """07/12: soát báo «có chữ vẽ vào hình» cho biển số xe buýt và áp phích trong cảnh (601f-c3, 603f-c3, 605d-c3): không phải phụ đề, vẽ lại chỉ tốn GPU."""

    def test_scene_signage_is_not_a_failure(self):
        self.assertEqual(soat.judge(soat.EXPECT["bai002c-T"], {**seen(2), "subtitle": False, "signs": True}), [])

    def test_overlaid_subtitle_still_fails(self):
        self.assertEqual(soat.judge(soat.EXPECT["bai002c-T"], {**seen(2), "subtitle": True}), ["có chữ vẽ vào hình"])

    def test_old_style_answer_with_only_text_still_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002c-T"], seen(2, text=True)))

    def test_clip_checks_the_subtitle_field(self):
        kept = soat._jpeg, soat.look, soat.listen, soat.duration
        soat.duration = lambda path: 8.0
        soat._jpeg = lambda path, at=None, crop=False: b""
        soat.look = lambda jpeg, question=None: {"subtitle": False, "signs": True}
        soat.listen = lambda key, path: {"ok": True, "heard": ""}
        try:
            self.assertEqual(soat.inspect("bai002a-c1", "x.mp4"), [])
        finally:
            soat._jpeg, soat.look, soat.listen, soat.duration = kept


class ExtraHandsTest(unittest.TestCase):
    """Hỏi «mỗi người mấy tay» thì Qwen luôn trả 2 (07/12, cả clip 4 tay); bắt nó kê từng bàn tay rồi tự đếm."""

    def hands(self, *owners):
        return [{"owner": o, "where": "x"} for o in owners]

    def test_normal_people_pass_even_when_hands_are_hidden(self):
        self.assertFalse(soat.extra_hands({"people": 2, "hands": self.hands("girl", "girl", "man", "man")}))
        self.assertFalse(soat.extra_hands({"people": 2, "hands": self.hands("man")}))
        self.assertFalse(soat.extra_hands({}))

    def test_one_owner_with_three_hands_fails(self):
        self.assertTrue(soat.extra_hands({"people": 3, "hands": self.hands("Man", "man ", "man", "girl")}))

    def test_more_hands_than_two_per_person_fails(self):
        self.assertTrue(soat.extra_hands({"people": 2, "hands": self.hands("a", "b", "c", "d", "e")}))

    def test_an_animals_paws_are_not_hands(self):
        self.assertFalse(soat.extra_hands({"people": 1, "hands": self.hands("the old woman", "the old woman", "the dog")}))
        self.assertFalse(soat.extra_hands({"people": 1, "hands": self.hands("girl", "girl", "ginger cat", "ginger cat", "ginger cat")}))

    def test_a_person_described_with_an_animal_word_still_counts(self):
        for owner in ("girl with a pony tail", "man holding the cat", "woman beside the dog"):
            self.assertTrue(soat.extra_hands({"people": 1, "hands": self.hands(owner, owner, owner)}), owner)

    def test_unknown_owner_is_not_counted_as_one_person(self):
        self.assertFalse(soat.extra_hands({"people": 3, "hands": self.hands("unknown", "unknown", "unknown")}))

    def test_frame_with_an_extra_hand_fails(self):
        kept = soat._jpeg, soat.look, soat.black_edges
        soat.black_edges = lambda path: False
        soat._jpeg = lambda path, at=None, crop=False: b""
        soat.look = lambda jpeg, question=soat.ASK: ({"people": 2, "hands": self.hands("man", "man", "man")} if question == soat.ASK_HANDS
                                                     else {**seen(2, 1), "subtitle": False})
        try:
            self.assertEqual(soat.inspect("bai002a-P", "x.png"), [soat.LIMBS])
        finally:
            soat._jpeg, soat.look, soat.black_edges = kept


class ScanTextTest(unittest.TestCase):
    """quet_chu.py: quét lại clip đã sinh; clip có chữ mất kết quả soát để worker soát lại và sinh lại."""

    def test_scan_lists_clips_with_writing_and_skips_errors(self):
        import quet_chu
        def check(path):
            if path.endswith("bai601b-c1.mp4"): raise RuntimeError("máy soát bận")
            return path.endswith("bai601a-c4.mp4")
        self.assertEqual(quet_chu.scan(["bai601a-c4", "bai601b-c1", "bai602a-c1"], check, log=lambda *a: None), ["bai601a-c4"])

    def test_mark_forgets_the_verdict_but_keeps_the_tries(self):
        import quet_chu
        state = {"bai601a-c4": {"md5": "m", "ok": True, "tries": 2, "review": True}}
        self.assertEqual(quet_chu.mark(state, ["bai601a-c4"])["bai601a-c4"], {"md5": None, "ok": False, "tries": 2})


class LookCountsTest(unittest.TestCase):
    def setUp(self): self.old = soat.look
    def tearDown(self): soat.look = self.old

    def test_an_unreadable_answer_is_asked_again_before_the_frame_is_condemned(self):
        # 18/12/2026: bai620f-den đúng đề nhưng một lượt Qwen trả không đọc được, thế là bị vẽ lại lần thứ 5
        answers = iter([{}, {"people": 1, "animals": 0}])
        soat.look = lambda jpeg, question=None: next(answers)
        self.assertEqual(soat.look_counts(b""), {"people": 1, "animals": 0})

    def test_three_unreadable_answers_in_a_row_are_returned_as_they_are(self):
        calls = []
        soat.look = lambda jpeg, question=None: calls.append(1) or {}
        self.assertEqual(soat.look_counts(b""), {})
        self.assertEqual(len(calls), 3)


class StrictFaultsTest(unittest.TestCase):
    def setUp(self): self.old = (soat.look, soat._jpeg); soat._jpeg = lambda path, **k: b""
    def tearDown(self): soat.look, soat._jpeg = self.old

    def test_each_true_answer_is_one_fault_with_the_reason(self):
        soat.look = lambda jpeg, question=None: {"animal_hands": True, "body": False, "objects": True, "physics": False, "place": False, "what": "the pony holds a cup"}
        self.assertEqual(soat.strict_faults("x"), ["con vật có tay người", "đồ vật vẽ sai hoặc cầm sai", "máy soát: the pony holds a cup"])

    def test_garbled_text_on_a_box_or_sign_is_not_a_fault(self):
        """Thầy 14/12/2026: chữ méo trong hình phim không phải lỗi. 632e-P bị loại đủ sáu lần chỉ vì chữ trên hộp bánh (29/12)."""
        answer = {"animal_hands": False, "body": False, "objects": True, "physics": False, "place": False}
        for what in ("The cereal boxes feature illegible, nonsensical text and distorted logos instead of recognizable branding.", "The sign has misspelled lettering."):
            soat.look = lambda jpeg, question=None, what=what: {**answer, "what": what}
            self.assertEqual(soat.strict_faults("x"), [], what)

    def test_a_broken_object_with_text_is_still_a_fault(self):
        """Câu vừa chê chữ vừa chê vật dính nhau thì vẫn là lỗi vật; lỗi khác đi kèm thì giữ nguyên."""
        for what in ("The cereal boxes are merged and duplicated with nonsensical text and branding.", "The labeled jar is fused into the hand."):
            soat.look = lambda jpeg, question=None, what=what: {"objects": True, "what": what}
            self.assertIn("đồ vật vẽ sai hoặc cầm sai", soat.strict_faults("x"), what)
        soat.look = lambda jpeg, question=None: {"body": True, "objects": True, "what": "The sign has misspelled lettering."}
        self.assertIn("tay chân, mặt hay đuôi vẽ sai", soat.strict_faults("x"))

    def test_a_clean_picture_has_none(self):
        soat.look = lambda jpeg, question=None: {"animal_hands": False, "body": False, "objects": False, "physics": False, "place": False, "what": ""}
        self.assertEqual(soat.strict_faults("x"), [])

    def test_the_fine_question_catches_loose_hands_fused_objects_and_digital_damage(self):
        # thầy chê 18/12/2026: tay rời không nối cánh tay, khúc gỗ xuyên cổ chó, ô vuông màu vỡ hình; câu hỏi riêng bắt thêm 4/41 ảnh, 0/26 ảnh đã [Đạt] bị báo nhầm
        clean = {"animal_hands": False, "body": False, "objects": False, "physics": False, "place": False, "what": ""}
        fine = {"detached_limb": True, "through_body": False, "glitch": True, "what": "colored pixel blocks on the grass"}
        soat.look = lambda jpeg, question=None: fine if question == soat.ASK_FINE else clean
        self.assertEqual(soat.strict_faults("x"), ["tay, chân rời hay một tay làm hai việc", "hình vỡ: ô vuông, nhiễu số", "máy soát: colored pixel blocks on the grass"])

    def test_a_clean_answer_to_the_fine_question_adds_nothing(self):
        clean = {"animal_hands": False, "body": False, "objects": False, "physics": False, "place": False, "what": ""}
        soat.look = lambda jpeg, question=None: {"detached_limb": False, "through_body": False, "glitch": False, "what": ""} if question == soat.ASK_FINE else clean
        self.assertEqual(soat.strict_faults("x"), [])

    def test_a_blank_eye_is_a_fault(self):
        # bai754a-P 28/12/2026: mắt Jasper trắng hoàn toàn, không con ngươi, mà mọi câu soát đều cho đạt
        soat.look = lambda jpeg, question=None: {"blank_eye": True, "who": "boy on right"} if question == soat.ASK_EYES else {}
        self.assertEqual(soat.strict_faults("x"), [soat.EYES, "máy soát: boy on right"])
        soat.look = lambda jpeg, question=None: {"blank_eye": False, "who": ""} if question == soat.ASK_EYES else {}
        self.assertEqual(soat.strict_faults("x"), [])


class WrongPersonTest(unittest.TestCase):
    """27/12/2026: cảnh sát Grace thành đàn ông có râu (bai634f, bốn khung, hai clip đã quay), Tilly tóc trắng thành tóc đen (bai636e-T, bai637c):
    máy soát chỉ đếm người, chưa hỏi có đúng người không."""
    def setUp(self): self.old = (soat.look_with, soat._jpeg); soat._jpeg = lambda path, **k: b""
    def tearDown(self): soat.look_with, soat._jpeg = self.old

    def person(self, n=1, sex="female", hair="blonde", beard=False, found=True, now_sex=None, now_hair=None, now_beard=None):
        return {"portrait": n, "portrait_sex": sex, "portrait_hair": hair, "portrait_beard": beard, "found": found,
                "frame_sex": now_sex or sex, "frame_hair": now_hair or hair, "frame_beard": beard if now_beard is None else now_beard}

    def faults(self, *people, names=("Officer Grace",)):
        soat.look_with = lambda refs, jpeg, question: {"people": list(people)}
        return soat.wrong_people("x", [(n, "ref") for n in names])

    def test_a_bearded_man_in_place_of_a_policewoman_is_a_fault(self):
        got = self.faults(self.person(now_sex="male", now_beard=True))
        self.assertEqual(len(got), 1)
        self.assertTrue(got[0].startswith(soat.WRONG_PERSON)); self.assertIn("Officer Grace", got[0])

    def test_dark_hair_in_place_of_white_hair_is_a_fault(self):
        self.assertTrue(self.faults(self.person(hair="white", now_hair="dark brown")))

    def test_shades_a_portrait_may_be_read_as_are_the_same_hair(self):
        # đọc thật trên 933 khung (27/12): tóc nâu cát của Leo lúc đọc nâu lúc đọc vàng; Jasper đen/nâu; thầy Dalton đen/bạc
        for a, b in (("white", "platinum blonde"), ("brown", "black"), ("black", "brown"), ("black", "grey"), ("red", "auburn"), ("gray", "silver"),
                     ("blonde", "light brown"), ("brown", "blonde"), ("teal", "brown"), ("white", "bald")):
            self.assertEqual(self.faults(self.person(hair=a, now_hair=b)), [], (a, b))

    def test_shades_that_were_another_person(self):
        # bai636b ông Pike tóc bạc thành chàng trai tóc nâu; bai619d-P, bai635d-P cô Grace tóc vàng thành tóc nâu
        for a, b in (("grey", "brown"), ("blonde", "brown"), ("blonde", "dark brown"), ("white", "brown"), ("purple", "black")):
            self.assertEqual(len(self.faults(self.person(hair=a, now_hair=b))), 1, (a, b))

    def test_a_lost_beard_is_a_fault_but_stubble_read_as_a_beard_is_not(self):
        self.assertTrue(self.faults(self.person(sex="male", hair="white", beard=True, now_hair="bald", now_beard=False)))      # ông Joe, bai621d-F
        self.assertEqual(self.faults(self.person(sex="male", hair="grey", beard=False, now_beard=True)), [])                      # ông Pike, bai639c-F

    def test_a_character_the_model_cannot_find_is_a_fault(self):
        got = self.faults(self.person(found=False, now_sex="male"))                                                              # bai634f-P: không có Grace
        self.assertEqual(got, [f"{soat.WRONG_PERSON}: không thấy Officer Grace"])

    def test_an_unreadable_answer_is_not_a_fault(self):
        soat.look_with = lambda refs, jpeg, question: {}
        self.assertEqual(soat.wrong_people("x", [("Tilly", "ref")]), [])
        self.assertEqual(self.faults({"portrait": 9, "found": True}, {"portrait": "1"}, "hỏng"), [])

    def test_without_portraits_nothing_is_asked(self):
        soat.look_with = lambda *a: self.fail("không có ảnh mẫu thì không hỏi")
        self.assertEqual(soat.wrong_people("x", []), [])


class ScaleTest(unittest.TestCase):
    """Thầy 17/12/2026 (bai618f-c3): bà to như khổng lồ, Rosie quá bé; ảnh phải qua soát kích thước trước khi quay."""
    def person(self, kind, h, feet, who="x"): return {"who": who, "kind": kind, "height_pct": h, "feet_pct": feet}

    def test_stature_follows_age(self):
        self.assertLess(soat.stature(7), soat.stature(11))
        self.assertLess(soat.stature(70), soat.stature(40))

    def test_an_adult_far_taller_than_the_child_at_the_same_depth_is_off(self):
        seen = {"people": [self.person("adult", 85, 92, "grandmother"), self.person("child", 40, 88, "girl")]}
        self.assertIn("grandmother", soat.scale_off(seen, 1.5))

    def test_natural_sizes_pass(self):
        seen = {"people": [self.person("adult", 62, 92), self.person("child", 48, 88)]}
        self.assertEqual(soat.scale_off(seen, 1.5), "")

    def test_a_child_standing_far_behind_is_not_compared(self):
        seen = {"people": [self.person("adult", 85, 95), self.person("child", 30, 55)]}      # xa gần khác nhau thì tỉ lệ vô nghĩa
        self.assertEqual(soat.scale_off(seen, 1.5), "")

    def test_a_kneeling_adult_is_not_measured(self):
        seen = {"people": [dict(self.person("adult", 85, 92), posture="kneeling"), self.person("child", 40, 88)]}
        self.assertEqual(soat.scale_off(seen, 1.5), "")

    def test_garbage_answers_are_ignored(self):
        self.assertEqual(soat.scale_off({"people": [{"kind": "adult"}, "x", None]}, 1.5), "")
        self.assertEqual(soat.scale_off({}, 1.5), "")


class ScaleFaultsTest(unittest.TestCase):
    def setUp(self): self.old = (soat.look, soat._jpeg, soat.scale_limit); soat._jpeg = lambda path: b""
    def tearDown(self): soat.look, soat._jpeg, soat.scale_limit = self.old

    def seen(self, adult):
        return {"people": [{"who": "a", "kind": "adult", "height_pct": adult, "feet_pct": 90}, {"who": "c", "kind": "child", "height_pct": 40, "feet_pct": 88}]}

    def test_two_reads_must_both_complain(self):
        soat.scale_limit = lambda key: 1.5
        reads = iter([self.seen(90), self.seen(50)])
        soat.look = lambda jpeg, question=None: next(reads)
        self.assertEqual(soat.scale_faults("k", "p"), [])

    def test_both_reads_complaining_is_a_fault(self):
        soat.scale_limit = lambda key: 1.5
        soat.look = lambda jpeg, question=None: self.seen(90)
        self.assertTrue(soat.scale_faults("k", "p")[0].startswith(soat.SCALE))

    def test_unknown_cast_is_not_asked_at_all(self):
        soat.scale_limit = lambda key: None
        soat.look = lambda jpeg, question=None: self.fail("không biết dàn nhân vật thì không hỏi")
        self.assertEqual(soat.scale_faults("bai999z-F", "p"), [])

    def test_a_key_outside_any_book_has_no_limit(self):
        soat.scale_limit = self.old[2]
        self.assertIsNone(soat.scale_limit("bai999z-F"))


class SizeTest(unittest.TestCase):
    """Thầy 28/12/2026 (bai609d-F): «đứa bé thì to, người lớn thì hơi nhỏ». Bộ soát cũ chỉ bắt người lớn cao quá so với trẻ em."""
    def body(self, top, feet, posture="standing straight", seen=True): return {"body": [0, top, 100, feet], "posture": posture, "feet_visible": seen}

    def test_a_younger_boy_taller_than_an_older_girl_is_off(self):
        self.assertIn("oscar cao bằng 1.10 lần ivy", soat.sizes_off({"oscar": self.body(110, 928), "ivy": self.body(178, 922)}))

    def test_a_child_as_tall_as_a_grown_up_is_off(self):
        self.assertIn("tilly", soat.sizes_off({"tilly": self.body(100, 900), "amara": self.body(80, 900)}))

    def test_the_small_grandmother_next_to_the_lanky_young_man_is_natural(self):
        self.assertEqual(soat.sizes_off({"june": self.body(300, 900), "leo": self.body(150, 900)}), "")

    def test_two_grown_ups_get_more_room_than_a_child(self):
        self.assertEqual(soat.sizes_off({"dani": self.body(200, 900), "grace": self.body(75, 900)}), "")
        self.assertIn("dani", soat.sizes_off({"dani": self.body(340, 900), "grace": self.body(75, 900)}))

    def test_a_child_drawn_too_big_is_worse_than_one_drawn_a_little_small(self):
        """Xem bằng mắt 28/12: Rosie = 0,64 bà June (618f-F) nhìn vẫn tự nhiên; Rosie = 0,97 bà June (619a-P) là sai."""
        june = self.body(0, 900)
        self.assertEqual(soat.sizes_off({"rosie": self.body(324, 900), "june": june}), "")
        self.assertIn("rosie", soat.sizes_off({"rosie": self.body(27, 900), "june": june}))

    def test_a_child_must_look_clearly_shorter_than_someone_designed_much_taller(self):
        """Xem bằng mắt 28/12: dưới ngưỡng 1,2 lần mà nhìn vẫn gần bằng nhau (637b-den Alfie 0,94 Rosie; 619a-P Oscar 0,96 bà June)."""
        self.assertIn("alfie", soat.sizes_off({"alfie": self.body(48, 900), "rosie": self.body(0, 900)}))
        self.assertIn("oscar", soat.sizes_off({"oscar": self.body(36, 900), "june": self.body(0, 900)}))
        self.assertEqual(soat.sizes_off({"alfie": self.body(90, 900), "rosie": self.body(0, 900)}), "")          # 0,90: thấy rõ là thấp hơn
        self.assertEqual(soat.sizes_off({"rosie": self.body(18, 900), "oscar": self.body(0, 900)}), "")          # thiết kế đã gần bằng nhau

    def test_two_children_are_compared_strictly_both_ways(self):
        self.assertIn("oscar", soat.sizes_off({"oscar": self.body(66, 900), "rosie": self.body(300, 900)}))      # 607c-den

    def test_natural_sizes_pass(self):
        self.assertEqual(soat.sizes_off({"oscar": self.body(228, 943), "dani": self.body(35, 921)}), "")

    def test_a_running_child_is_compared_with_a_little_more_room(self):
        """Xem bằng mắt 28/12: 651c-T Tilly đang chạy cao bằng ông Pike, 729e-F cao hơn cô Nina là sai; 655c-T 0,88 bà Pennington nhìn vẫn ổn."""
        pike = self.body(0, 900)
        self.assertIn("tilly", soat.sizes_off({"tilly": self.body(9, 900, "running"), "pike": pike}))
        self.assertIn("tilly", soat.sizes_off({"tilly": self.body(0, 900, "walking"), "nina": self.body(90, 900, "running")}))
        self.assertEqual(soat.sizes_off({"tilly": self.body(108, 900, "running"), "pennington": pike}), "")

    def test_a_bent_or_kneeling_child_still_as_tall_as_a_grown_up_is_off(self):
        """Xem bằng mắt 28/12: 759f-F Oscar cúi 0,96 cô Nina và 623f-F Alfie quỳ 0,64 anh Ben là sai; 685e-P Rosie cúi 0,75 bác Joe là ổn."""
        tall = self.body(0, 900)
        self.assertIn("oscar", soat.sizes_off({"oscar": self.body(36, 900, "bending"), "nina": tall}))
        self.assertIn("alfie", soat.sizes_off({"alfie": self.body(324, 900, "kneeling"), "ben": tall}))
        self.assertEqual(soat.sizes_off({"rosie": self.body(225, 900, "bending"), "joe": tall}), "")
        self.assertEqual(soat.sizes_off({"rosie": tall, "grace": self.body(200, 900, "bending")}), "")          # người lớn cúi xuống cho bằng trẻ em là tự nhiên

    def test_a_walking_child_drawn_far_bigger_than_another_child_is_off(self):
        """Xem bằng mắt 28/12: 763e-den Tilly đang bước 1,45 lần Rosie, 763e-F tư thế «other» 1,52 lần. Bước đi chỉ làm thấp xuống, nên to quá là sai thật."""
        rosie = self.body(311, 956)
        for posture in ("walking", "running", "other"):
            self.assertIn("tilly", soat.sizes_off({"tilly": self.body(36, 974, posture), "rosie": rosie}), posture)
            self.assertIn("tilly", soat.sizes_off({"rosie": rosie, "tilly": self.body(36, 974, posture)}), posture)
        self.assertEqual(soat.sizes_off({"tilly": self.body(250, 956, "walking"), "rosie": rosie}), "")          # 1,09: đúng thiết kế
        self.assertEqual(soat.sizes_off({"rosie": self.body(500, 956, "other"), "tilly": self.body(250, 956)}), "")          # người thấp đi vì tư thế thì không chê

    def test_someone_bent_by_running_is_never_called_too_small(self):
        self.assertEqual(soat.sizes_off({"rosie": self.body(500, 900, "running"), "grace": self.body(0, 900)}), "")

    def test_only_people_standing_in_full_view_at_the_same_depth_are_compared(self):
        ivy = self.body(178, 922)
        for other in (self.body(110, 928, "sitting"), self.body(110, 928, seen=False), self.body(10, 820)):
            self.assertEqual(soat.sizes_off({"oscar": other, "ivy": ivy}), "")

    def test_garbage_is_ignored(self):
        self.assertEqual(soat.sizes_off({"oscar": {"body": "x"}, "ivy": None}), "")

    def test_a_fault_needs_two_reads(self):
        old = soat.look, soat._jpeg, soat.people_of
        try:
            soat._jpeg, soat.people_of = (lambda path, width=0: b""), (lambda key: ["oscar", "ivy"])
            bad = {"people": [{"id": 1, **self.body(110, 928)}, {"id": 2, **self.body(178, 922)}]}
            good = {"people": [{"id": 1, **self.body(190, 928)}, {"id": 2, **self.body(120, 922)}]}
            soat.look = lambda jpeg, question: bad
            self.assertTrue(soat.size_faults("k", "p")[0].startswith(soat.SCALE))
            text = {"people": [{**p, "id": str(p["id"])} for p in bad["people"]] + [{"id": "x"}, None]}      # Qwen có lúc trả số thứ tự là chữ
            soat.look = lambda jpeg, question: text
            self.assertTrue(soat.size_faults("k", "p"))
            reads = iter([bad, good]); soat.look = lambda jpeg, question: next(reads)
            self.assertEqual(soat.size_faults("k", "p"), [])
            soat.people_of = lambda key: ["oscar"]; soat.look = lambda *a: self.fail("một người thì không hỏi")
            self.assertEqual(soat.size_faults("k", "p"), [])
        finally: soat.look, soat._jpeg, soat.people_of = old


class HeightsTest(unittest.TestCase):
    """Lời đề vẽ phải nói ai cao hơn ai: trước 28/12/2026 không nói, máy vẽ tự đoán."""
    def test_names_the_taller_child(self):
        import faces
        self.assertEqual(faces.heights(["oscar_b2", "ivy_b2"]), "True heights on level ground: the eleven-year-old girl is half a head taller than the nine-year-old boy.")

    def test_a_child_reaches_a_part_of_the_grown_up(self):
        import faces
        self.assertEqual(faces.heights(["tilly", "amara"]), "True heights on level ground: the eight-year-old girl is much smaller than the Black woman of forty-four, the top of the eight-year-old girl's head only reaches her chest.")
        self.assertIn("the tiny four-year-old boy is much smaller than the seven-year-old girl, the top of the tiny four-year-old boy's head only reaches her shoulder and his head is no bigger than hers", faces.heights(["alfie", "rosie"]))

    def test_two_children_of_nearly_the_same_height_are_not_pushed_apart(self):
        """607c-den 28/12: «half a head taller» làm Oscar cao gấp 1,6 lần Rosie."""
        import faces
        self.assertEqual(faces.heights(["oscar", "rosie"]), "True heights on level ground: the nine-year-old boy is only a little taller than the seven-year-old girl.")

    def test_every_person_has_a_height_that_follows_the_design(self):
        import faces
        self.assertEqual(set(faces.HEIGHT), set(faces.FACES))
        self.assertTrue(faces.HEIGHT["alfie"] < faces.HEIGHT["rosie"] < faces.HEIGHT["oscar"] < faces.HEIGHT["ivy"] < faces.HEIGHT["june"] < faces.HEIGHT["leo"])

    def test_grown_ups_are_about_the_same(self):
        import faces
        self.assertEqual(faces.heights(["dani_b3", "marmalade_b3", "grace_b3"]), "True heights on level ground: the woman of thirty-one and the woman of thirty-five are about the same height.")

    def test_one_person_needs_no_sentence(self):
        import faces
        self.assertEqual(faces.heights(["oscar", "biscuit"]), "")


class LateSpeechTest(unittest.TestCase):
    """Thầy 17/12/2026: clip bai618f-c3 im 7 giây rồi mới nói; im chỉ khoảng 2 giây đầu là được."""
    SILENT_UNTIL_7 = "[silencedetect @ 0x1] silence_start: 0\n[silencedetect @ 0x1] silence_end: 7.00188 | silence_duration: 7.00188\n"

    def test_onset_is_the_end_of_the_opening_silence(self):
        self.assertAlmostEqual(soat.onset_from(self.SILENT_UNTIL_7), 7.00188)

    def test_sound_from_the_first_frame_is_onset_zero(self):
        self.assertEqual(soat.onset_from(""), 0.0)
        self.assertEqual(soat.onset_from("silence_start: 6.2\nsilence_end: 8.0"), 0.0)

    def test_late_speech_is_a_problem_and_early_speech_is_not(self):
        old = soat.speech_onset
        try:
            soat.speech_onset = lambda path: 7.0
            self.assertIn("im lặng quá dài", soat.late_speech("p"))
            soat.speech_onset = lambda path: 2.2
            self.assertEqual(soat.late_speech("p"), "")
            soat.speech_onset = lambda path: None
            self.assertEqual(soat.late_speech("p"), "")
        finally: soat.speech_onset = old


class KeepFramesTest(unittest.TestCase):
    """Thầy 16/12/2026: đang quay phim thì không đường nào vẽ lại khung; clip hỏng vẫn quay lại được."""

    def setUp(self): self.keep, soat.KEEP_FRAMES = soat.KEEP_FRAMES, True
    def tearDown(self): soat.KEEP_FRAMES = self.keep

    def test_a_clip_that_keeps_failing_is_refilmed_then_rested_without_touching_its_picture(self):
        state, seeds = {"bai002a-F": {"md5": "f", "ok": True}}, {}
        for i in range(4):
            soat.record(state, seeds, "bai002a-c2", f"m{i}", ["x"], {"bai002a-F", "bai002a-c2"})
        self.assertEqual(seeds, {"bai002a-c2": 51})                    # 11 → 31 → 41 → 51, bỏ hạt 21
        self.assertEqual(state["bai002a-F"], {"md5": "f", "ok": True})
        self.assertTrue(state["bai002a-c2"]["review"])

    def test_a_clip_is_filmed_at_most_five_times_then_left_for_a_person(self):
        """22/12/2026: bai607e-c2 quay 48 lần vẫn cùng một lỗi; thầy chốt trần 5 lần."""
        state, seeds, have, now = {"bai002a-F": {"md5": "f", "ok": True}}, {}, {"bai002a-F", "bai002a-c2"}, 0
        filmed = 0
        while filmed < 20:
            filmed += 1
            soat.record(state, seeds, "bai002a-c2", f"m{filmed}", ["im lặng quá dài"], have)
            now += 10**10
            soat.retry_reviews(state, seeds, have, now)
            if state["bai002a-c2"].get("review"): break
        self.assertEqual((filmed, soat.CLIP_TRIES), (5, 5))
        self.assertEqual(state["bai002a-c2"]["problems"], ["im lặng quá dài"])
        self.assertTrue(soat.given_up("bai002a-c2", state["bai002a-c2"]))

    def test_a_clip_that_finally_passes_is_not_given_up(self):
        state = {"bai002a-c2": {"ok": False, "fails": 4, "tries": 1, "problems": ["x"]}}
        soat.record(state, {}, "bai002a-c2", "m", [], {"bai002a-c2"})
        self.assertFalse(soat.given_up("bai002a-c2", state["bai002a-c2"]))

    def test_a_failed_picture_is_marked_and_stays(self):
        state, seeds = {}, {}
        soat.record(state, seeds, "bai002a-F", "m1", ["thừa người"], {"bai002a-F"})
        self.assertEqual((seeds, state["bai002a-F"]["bo_qua"]), ({}, ["thừa người"]))
        self.assertFalse(state["bai002a-F"].get("review"))

    def test_resting_items_woken_later_do_not_redraw_a_picture(self):
        state, seeds = {"bai002a-F": {"ok": False, "md5": "f", "review": True, "review_at": 0}}, {}
        self.assertEqual(soat.retry_reviews(state, seeds, {"bai002a-F"}, 10**9), 0)
        self.assertEqual((seeds, state["bai002a-F"]["md5"]), ({}, "f"))


class EscalationTest(unittest.TestCase):
    """07/12: hết lượt đổi hạt giống mà vẫn đứng im hơn 3 tiếng. Giờ: lượt cuối đổi cả khung nguồn, rồi mới gọi người, và gọi to."""

    def exhaust(self, state, seeds, key, n=3, have=()):
        for i in range(n):
            soat.record(state, seeds, key, f"m{i}", ["x"], set(have))

    def test_exhausted_clip_redraws_its_source_frame_before_asking_for_a_person(self):
        state, seeds = {"bai002a-F": {"md5": "f", "ok": True}}, {}
        self.exhaust(state, seeds, "bai002a-c2")
        soat.record(state, seeds, "bai002a-c2", "m3", ["x"], {"bai002a-F", "bai002a-c2"})
        self.assertFalse(state["bai002a-c2"].get("review"))
        self.assertEqual(seeds["bai002a-F"], 21)
        self.assertFalse(state["bai002a-F"]["ok"])            # khung nguồn phải được soát lại
        self.assertEqual(state["bai002a-c2"]["tries"], 0)     # clip có thêm một lượt đổi hạt giống nữa
        self.assertEqual(state["bai002a-c2"]["tier"], 1)

    def test_after_the_escalation_round_it_asks_for_a_person(self):
        state, seeds = {"bai002a-F": {"md5": "f", "ok": True}}, {}
        have = {"bai002a-F", "bai002a-c2"}
        self.exhaust(state, seeds, "bai002a-c2", 4, have)
        self.exhaust(state, seeds, "bai002a-c2", 3, have)
        self.assertFalse(state["bai002a-c2"].get("review"))
        soat.record(state, seeds, "bai002a-c2", "m9", ["x"], have)
        self.assertTrue(state["bai002a-c2"]["review"])

    def test_item_without_a_source_frame_goes_straight_to_review(self):
        state, seeds = {}, {}
        self.exhaust(state, seeds, "bai002c-den", 4)
        self.assertTrue(state["bai002c-den"]["review"])

    def test_the_source_frame_keeps_its_own_state_but_loses_its_pass(self):
        state, seeds = {"bai002a-F": {"md5": "f", "ok": True, "tries": 2}}, {}
        self.exhaust(state, seeds, "bai002a-c2", 4, {"bai002a-F", "bai002a-c2"})
        self.assertEqual(state["bai002a-F"]["tries"], 0)


class RetryErrorsTest(unittest.TestCase):
    """07/12: 601a-c3 hết 3 lượt vì ComfyUI quá hạn (GPU bận), rồi bị bỏ vĩnh viễn. Lỗi máy thì chờ rồi thử lại.
    10/12 thầy chốt: không bao giờ bỏ, lỗi thì chạy lại; chỉ giãn thời gian chờ."""

    def test_error_is_retried_after_the_wait(self):
        st = {"k": {"job": "j", "tries": 3, "err": "Quá 2400 giây", "err_at": 1000, "rounds": 1}}
        soat.retry_errors(st, now=1000 + soat.RETRY_AFTER + 1)
        self.assertEqual(st["k"], {"job": "j", "tries": 0, "rounds": 1})

    def test_error_is_left_alone_while_waiting(self):
        st = {"k": {"tries": 3, "err": "x", "err_at": 1000, "rounds": 1}}
        soat.retry_errors(st, now=1000 + 60)
        self.assertIn("err", st["k"])

    def test_never_gives_up_but_waits_longer_each_round(self):
        st = {"k": {"tries": 3, "err": "x", "err_at": 1000, "rounds": 4}}
        soat.retry_errors(st, now=1000 + soat.RETRY_AFTER + 1)
        self.assertIn("err", st["k"])                                 # vòng thứ 4 chờ lâu hơn vòng đầu
        soat.retry_errors(st, now=1000 + 4 * soat.RETRY_AFTER + 1)
        self.assertNotIn("err", st["k"])

    def test_the_wait_stops_growing(self):
        st = {"k": {"tries": 3, "err": "x", "err_at": 1000, "rounds": 999}}
        soat.retry_errors(st, now=1000 + soat.LONGEST_WAIT + 1)
        self.assertNotIn("err", st["k"])

    def test_a_clip_skips_the_seed_that_speaks_late_but_a_picture_does_not(self):
        self.assertEqual(soat.next_seed("bai002a-c2", {}), 31)
        self.assertEqual(soat.next_seed("bai002a-c2", {"bai002a-c2": 31}), 41)
        self.assertEqual(soat.next_seed("bai002a-F", {}), 21)

    def test_error_without_a_timestamp_is_treated_as_old(self):
        st = {"k": {"tries": 3, "err": "x"}}
        soat.retry_errors(st, now=10**9)
        self.assertNotIn("err", st["k"])


class RetryReviewTest(unittest.TestCase):
    """Hết cả lượt đổi hạt giống lẫn vòng leo thang: nghỉ AGAIN_AFTER rồi làm lại, không chờ người."""

    def test_waits_then_draws_again_with_a_new_seed(self):
        state, seeds = {"bai002a-c2": {"ok": False, "review": True, "review_at": 1000, "tries": 3, "tier": 1}}, {"bai002a-c2": 51}
        soat.retry_reviews(state, seeds, {"bai002a-c2"}, now=1000 + 60)
        self.assertTrue(state["bai002a-c2"]["review"])
        soat.retry_reviews(state, seeds, {"bai002a-c2"}, now=1000 + soat.AGAIN_AFTER + 1)
        self.assertEqual((state["bai002a-c2"].get("review"), state["bai002a-c2"]["tries"], seeds["bai002a-c2"]), (None, 0, 51 + soat.STEP))

    def test_old_flag_without_a_time_is_retried_at_once(self):
        state, seeds = {"bai002a-c2": {"ok": False, "review": True}}, {}
        soat.retry_reviews(state, seeds, {"bai002a-c2"}, now=10**9)
        self.assertNotIn("review", state["bai002a-c2"])


class LongerClipTest(unittest.TestCase):
    """07/12: 601f-c2 (9 từ) bị bỏ mất nửa câu 3 lần vì 8 giây không đủ. 114/120 clip 9–11 từ vẫn qua ở 8 giây, nên chỉ clip đã vào vòng leo thang mới được dài thêm."""

    def test_normal_clip_keeps_its_length(self):
        self.assertEqual(soat.clip_seconds(8, {}), 8)
        self.assertEqual(soat.clip_seconds(8, {"tries": 2}), 8)

    def test_escalation_never_asks_for_more_than_the_model_can_make(self):
        self.assertEqual(soat.clip_seconds(10, {"tier": 1}), soat.MAX_SECONDS)
        self.assertEqual(soat.MAX_SECONDS, 10)

    def test_clip_that_reached_the_escalation_round_gets_two_more_seconds(self):
        self.assertEqual(soat.clip_seconds(8, {"tier": 1}), 8 + soat.EXTRA_SECONDS)
        self.assertEqual(soat.EXTRA_SECONDS, 2)


class FireNearChild(unittest.TestCase):
    """Cảnh có trẻ: hỏi riêng về lửa (13/12/2026: 2 ảnh trẻ ngồi sát lò sưởi đang cháy lọt câu hỏi chung)."""

    def inspect(self, child, fire):
        old = (soat._jpeg, soat.look, soat.has_child, soat.black_edges)
        soat.black_edges = lambda path: False
        soat._jpeg = lambda *a, **k: b""
        soat.look = lambda jpeg, question=soat.ASK: {"fire": fire} if question == soat.ASK_FIRE else {"people": 2, "animals": 0, "hands": []}
        soat.has_child = lambda key: child
        try: return soat.inspect("bai606f-den", "x.png")
        finally: soat._jpeg, soat.look, soat.has_child, soat.black_edges = old

    def test_a_fire_in_a_scene_with_a_child_fails_the_picture(self):
        self.assertIn(soat.DANGER, self.inspect(True, True))

    def test_adults_by_a_fire_and_children_without_one_pass(self):
        self.assertNotIn(soat.DANGER, self.inspect(False, True))
        self.assertNotIn(soat.DANGER, self.inspect(True, False))


class ToysAreNotDanger(unittest.TestCase):
    """15/12: câu hỏi chung chê cả hộp các-tông, bao vải, kiếm gỗ đồ chơi đội trên đầu; khung vẽ lại 4–6 lần (bai708c-den, bai713a-den).
    Chê «trẻ em nguy hiểm» chỉ được gỡ khi câu hỏi riêng từng loại nguy hiểm đều trả không."""
    CLEAR = dict(on_high_place=False, near_fire_or_hot=False, in_or_on_water=False, real_sharp_tool=False, hard_object_overhead=False)

    def inspect(self, hazards):
        import doi_canh
        answer = {"people": 1, "animals": 0, "hands": [], "child_in_danger": True}
        def look(jpeg, question=soat.ASK):
            if question == soat.ASK_FIRE: return {"fire": False}
            if question == soat.ASK_HAZARDS: return hazards
            return dict(answer)
        with mock.patch.object(soat, "look", look), mock.patch.object(soat, "_jpeg", lambda *a, **k: b""), \
             mock.patch.object(soat, "black_edges", lambda path: False), mock.patch.object(soat, "arthur_capless", lambda *a: False), \
             mock.patch.object(soat, "arthur_bushy", lambda *a: False), mock.patch.object(doi_canh, "split", lambda key: ("bai999z", 0)), \
             mock.patch.object(doi_canh, "find", lambda code: (None, None, {})), mock.patch.object(doi_canh, "children_of", lambda film, i: ("A",)), \
             mock.patch.dict(soat.EXPECT, {"bai999z-den": soat._e(1)}):
            return soat.inspect("bai999z-den", "x.png")

    def test_a_toy_on_the_head_with_no_real_hazard_is_cleared(self):
        self.assertNotIn(soat.DANGER, self.inspect(dict(self.CLEAR)))

    def test_every_kind_of_hazard_still_fails_the_picture(self):
        for kind in self.CLEAR:
            self.assertIn(soat.DANGER, self.inspect(dict(self.CLEAR, **{kind: True})), kind)

    def test_an_answer_that_cannot_be_read_keeps_the_failure(self):
        for bad in ({}, {"on_high_place": False}, dict(self.CLEAR, in_or_on_water="false"), None):
            self.assertIn(soat.DANGER, self.inspect(bad), bad)


class ChildDangerNeedsAChild(unittest.TestCase):
    """Cảnh theo kịch bản không có trẻ em thì không thể «trẻ em trong cảnh nguy hiểm» (14/12/2026: bai643e-den, hai phụ nữ đội gối, bị loại)."""

    def inspect(self, kids, found=True):
        import doi_canh
        answer = {"people": 2, "animals": 0, "hands": [], "child_in_danger": True}
        def look(jpeg, question=soat.ASK): return {"fire": False} if question == soat.ASK_FIRE else dict(answer)
        with mock.patch.object(soat, "look", look), mock.patch.object(soat, "_jpeg", lambda *a, **k: b""), \
             mock.patch.object(soat, "black_edges", lambda path: False), mock.patch.object(soat, "arthur_capless", lambda *a: False), \
             mock.patch.object(soat, "arthur_bushy", lambda *a: False), mock.patch.object(doi_canh, "split", lambda key: ("bai999z", 0)), \
             mock.patch.object(doi_canh, "find", lambda code: (None, None, {}) if found else None), \
             mock.patch.object(doi_canh, "children_of", lambda film, i: kids), mock.patch.dict(soat.EXPECT, {"bai999z-den": soat._e(2)}):
            return soat.inspect("bai999z-den", "x.png")

    def test_a_scene_without_children_is_not_failed_for_a_child_in_danger(self):
        self.assertNotIn(soat.DANGER, self.inspect(kids=()))

    def test_a_scene_with_a_child_still_fails(self):
        self.assertIn(soat.DANGER, self.inspect(kids=("B",)))

    def test_a_scene_whose_cast_is_unknown_still_fails(self):
        self.assertIn(soat.DANGER, self.inspect(kids=(), found=False))


class ExtraPeopleAreCounted(unittest.TestCase):
    def record(self, state, problems):
        with mock.patch.object(soat, "source_of", lambda k: None), mock.patch.object(soat, "_redraw"):
            soat.record(state, {}, "bai999z-T", "m", problems, set())
        return state["bai999z-T"]

    def test_each_rejection_for_extra_people_adds_one(self):
        state = {}
        self.record(state, ["người: thấy 3, kịch bản 2"])
        self.assertEqual(self.record(state, ["người: thấy 2, kịch bản 1"])["thua"], 2)

    def test_extra_animals_count_too(self):
        # 15/12, bai715a-T: ảnh mẫu F có hai chó, kịch bản T một chó; sáu lượt cùng sửa từ ảnh mẫu F đó, lượt nào cũng hai chó
        state = {}
        self.record(state, ["con vật: thấy 2, kịch bản 1"])
        self.assertEqual(self.record(state, ["con vật: thấy 3, kịch bản 1"])["thua"], 2)

    def test_missing_animals_do_not_count(self):
        self.assertNotIn("thua", self.record({}, ["con vật: thấy 0, kịch bản 1"]))

    def test_missing_people_and_other_faults_do_not_count(self):
        entry = self.record({}, ["người: thấy 1, kịch bản 2", "thừa tay (một người có hơn hai bàn tay)"])
        self.assertNotIn("thua", entry)

    def test_a_pass_forgets_the_count(self):
        state = {"bai999z-T": {"thua": 2}}
        self.assertNotIn("thua", self.record(state, []))


class TheFireQuestionNeedsAPersonNextToTheFire(unittest.TestCase):
    """15/12/2026: lò nướng, lò sưởi cháy ở xa phía sau bị báo «trẻ em trong cảnh nguy hiểm» (bai672c-P, 611e, 621b, 623b, 734f:
    6/1.321 khung có trẻ, cả sáu đều lửa nền, trẻ đứng giữa phòng). Câu hỏi riêng chỉ để bắt trẻ ngồi sát lò (13/12)."""

    def test_the_question_asks_for_someone_right_next_to_the_flames(self):
        self.assertIn("right next to it, within arm's reach", soat.ASK_FIRE)
        self.assertIn("in the background", soat.ASK_FIRE)
        self.assertIn("burning flames", soat.ASK_FIRE)


class TheActionQuestion(unittest.TestCase):
    """Câu đã nới («ảnh tĩnh không thể hiện được chuyển động»), sai khi 2/3 lượt bảo sai: đúng cách đã đo (14/12/2026)."""

    IMG = ("at the diner, the same scene as the reference picture with the same two people and nobody else: "
           "she hugs a stuffed dog.; exactly two people")

    def ask(self, *answers):
        replies = iter([{"match": a, "why": f"lý do {n}"} for n, a in enumerate(answers)])
        asked = []
        shots = [{"who": [], "ref": None, "img": "a"}, {"who": [], "ref": None, "img": "b"}, {"who": [], "ref": "F", "img": self.IMG}]
        with mock.patch.dict(soat.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(soat, "_jpeg", lambda *a: b""), \
             mock.patch.object(soat, "look", lambda jpeg, q: asked.append(q) or next(replies)):
            return soat.wrong_action("bai999z-T", "p"), asked

    def test_two_noes_flag_the_frame_and_stop_asking(self):
        why, asked = self.ask(False, False)
        self.assertEqual((why, len(asked)), ("lý do 0", 2))

    def test_two_yeses_pass_and_stop_asking(self):
        why, asked = self.ask(True, True)
        self.assertEqual((why, len(asked)), (None, 2))

    def test_a_third_turn_breaks_a_tie(self):
        self.assertEqual(self.ask(False, True, False)[0], "lý do 0")
        self.assertIsNone(self.ask(True, False, True)[0])

    def test_the_question_carries_the_scene_without_drawing_instructions(self):
        question = self.ask(True, True)[1][0]
        self.assertIn("«at the diner, she hugs a stuffed dog»", question)
        self.assertIn("A still picture cannot show movement", question)

    def test_only_unflagged_unapproved_lesson_frames_are_asked(self):
        with mock.patch.dict(soat.LESSON_FILMS, {"bai999z": {"shots": []}}):
            self.assertTrue(soat.action_due("bai999z-T", None))
            self.assertTrue(soat.action_due("bai999z-den", {"ok": False, "fails": 2}))
            for key, entry in (("bai999z-c3", {}), ("nv_rosie_b2", {}), ("bai999z-T", {"hanh_dong": "x"}), ("bai999z-T", {"human": True})):
                self.assertFalse(soat.action_due(key, entry), (key, entry))


class SwappedClothesTest(unittest.TestCase):
    """29/12/2026: hai người mặc nhầm áo của nhau (bai614a-P, bai620c-F/T/P, bai642e-P). Câu hỏi sai người chỉ so mặt và tóc, cả hai đều có mặt nên lọt."""
    NINA = {"hair": "brown, updo", "kind": "woman", "skin": "light", "top": "white shirt", "bottom": "blue skirt"}
    GRACE = {"hair": "blonde, long, braided", "kind": "woman", "skin": "light", "top": "yellow hoodie", "bottom": "white cargo pants"}

    def setUp(self): soat.dress_of_portrait.cache_clear()
    tearDown = setUp

    def faults(self, frame, *cast):
        """cast: (tên, lời đọc chân dung). Chân dung đọc bằng cùng câu hỏi, mỗi tệp một lần."""
        reads = {name: {"people": [read]} for name, read in cast}; self.asked = []
        def look(jpeg, question): self.asked.append(jpeg); return reads.get(jpeg) or {"people": frame}
        with mock.patch.object(soat, "look", look), mock.patch.object(soat, "_jpeg", lambda path, **k: path):
            return soat.swapped_clothes("khung", [(name, name) for name, _ in cast])

    def person(self, hair, top, bottom="black pants", kind="woman", skin="light"): return {"hair": hair, "kind": kind, "skin": skin, "top": top, "bottom": bottom}

    def test_two_people_in_each_others_clothes(self):                                                            # bai620c-F, lời đọc thật
        got = self.faults([self.person("dark brown, in a bun", "yellow hoodie", "dark blue pants"), self.person("blonde, in a braid", "white shirt", "blue skirt")],
                          ("Nina", self.NINA), ("Officer Grace", self.GRACE))
        self.assertEqual(len(got), 2)
        self.assertTrue(all(g.startswith(soat.SWAPPED) for g in got)); self.assertIn("Nina", got[0]); self.assertIn("Officer Grace", got[0])

    def test_everybody_in_their_own_clothes(self):                                                               # bai620c-den
        self.assertEqual(self.faults([self.person("brown, updo", "white shirt", "blue skirt"), self.person("blonde, braid", "yellow shirt")],
                                     ("Nina", self.NINA), ("Officer Grace", self.GRACE)), [])

    def test_one_person_takes_the_dress_the_other_keeps_a_part_of_it(self):                                      # bai642e-P
        got = self.faults([self.person("grey, curly", "white cardigan", "red skirt"), self.person("purple, styled", "red dress", "red dress")],
                          ("Dr. Amara", self.person("grey and curly", "red dress", "red dress")), ("Mrs. Pennington", self.person("purple, bouffant", "white blazer over a dark shirt")))
        self.assertIn("Mrs. Pennington", " ".join(got))

    def test_a_shade_read_in_other_words_is_the_same_colour(self):
        for a, b in (("maroon blazer", "burgundy jacket"), ("mustard vest", "yellow vest"), ("teal polo", "turquoise shirt"), ("teal polo", "green shirt"), ("lavender jacket", "purple coat"),
                     ("navy sweater", "dark blue sweater"), ("coral shirt", "orange shirt"), ("coral shirt", "red shirt"), ("cream blouse", "white blouse")):
            self.assertEqual(self.faults([self.person("purple", a), self.person("blonde", "black coat")], ("P", self.person("purple", b)), ("G", self.person("blonde", "black coat, " + a))), [], (a, b))

    def test_clothes_of_nobody_in_the_scene_are_not_a_swap(self):                                                # áo khoác thêm, đồ hoá trang trong cảnh
        self.assertEqual(self.faults([self.person("brown", "green raincoat"), self.person("blonde", "yellow hoodie")], ("Nina", self.NINA), ("Officer Grace", self.GRACE)), [])

    def test_two_people_with_the_same_hair_are_left_alone(self):
        self.assertEqual(self.faults([self.person("brown", "yellow hoodie"), self.person("brown", "white shirt")], ("Nina", self.NINA), ("Dani", {**self.GRACE, "hair": "brown, ponytail"})), [])

    def test_the_same_hair_but_a_child_and_an_adult_can_be_told_apart(self):
        rosie = self.person("brown, curly", "green dress", "green dress", "girl")
        got = self.faults([self.person("brown, curly", "white shirt", kind="girl"), self.person("brown, bun", "green dress")], ("Nina", self.NINA), ("Rosie", rosie))
        self.assertEqual(len(got), 2)

    def test_grey_and_white_hair_do_not_make_the_grandfather_the_grandmother(self):                              # bai617c-T, bai687c-F: 60 khung báo nhầm vì đọc lẫn hai màu tóc này
        arthur, june = self.person("grey", "purple jacket", kind="man"), self.person("white, bun", "pink cardigan")
        self.assertEqual(self.faults([self.person("grey", "purple jacket", kind="man"), self.person("grey", "pink cardigan")], ("Grandpa Arthur", arthur), ("Grandma June", june)), [])
        self.assertEqual(self.faults([self.person("white", "purple jacket", kind="man"), self.person("white", "pink cardigan")], ("Grandpa Arthur", arthur), ("Grandma June", june)), [])

    def test_two_old_men_whose_hair_is_read_the_other_way_round(self):                                           # bai646c-F
        pike, arthur = self.person("grey", "blue shirt and white vest", kind="man"), self.person("white", "grey sweater", kind="man")
        self.assertEqual(self.faults([self.person("white", "blue shirt and cream vest", kind="man"), self.person("grey", "grey sweater and maroon suspenders", kind="man")], ("Mr. Pike", pike), ("Grandpa Arthur", arthur)), [])

    def test_skin_tells_two_old_men_apart(self):                                                                 # bai611a-P
        dalton, joe = self.person("grey", "green cardigan", kind="man", skin="dark"), self.person("white", "red plaid shirt", kind="man")
        got = self.faults([self.person("grey", "red plaid shirt", kind="man", skin="dark"), self.person("grey", "green cardigan", kind="man")], ("Mr. Dalton", dalton), ("Farmer Joe", joe))
        self.assertEqual(len(got), 2)

    def test_a_similar_colour_is_no_swap_while_the_owner_still_wears_it(self):                                   # bai643b-F, bai717f-T
        joe, rosie = self.person("white", "yellow plaid shirt", kind="man"), self.person("brown curly", "brown polka dot shirt", kind="girl")
        self.assertEqual(self.faults([self.person("grey", "yellow plaid shirt", kind="man"), self.person("brown curly", "yellow long sleeve shirt", kind="girl")], ("Farmer Joe", joe), ("Rosie", rosie)), [])

    def test_two_people_in_the_very_same_clothes(self):                                                          # bai630e-T: bác sĩ Amara mặc đồng phục cảnh sát y hệt cô Grace
        amara, grace = self.person("grey, curly", "maroon turtleneck sweater", skin="dark"), self.person("blonde, long braid", "blue polo shirt")
        got = self.faults([self.person("blonde, braided", "teal uniform shirt"), self.person("grey, curly", "teal uniform shirt", skin="dark")], ("Dr. Amara", amara), ("Officer Grace", grace))
        self.assertEqual(len(got), 1); self.assertIn("Dr. Amara", got[0])

    def test_overalls_named_as_the_top(self):                                                                    # bai720c-T
        arthur, rosie = self.person("grey", "yellow shirt and brown cardigan", kind="man"), self.person("brown curly", "beige t-shirt", "brown overalls", "girl")
        self.assertEqual(self.faults([self.person("white", "yellow sweater", kind="man"), self.person("brown curly", "brown overalls", kind="girl")], ("Grandpa Arthur", arthur), ("Rosie", rosie)), [])

    def test_a_grown_woman_read_as_a_girl_is_still_told_by_her_hair(self):                                       # bai620c-den, bai668a-F, bai684a-F, bai708f-P
        nina, dani, ivy, rosie = self.person("brown, updo", "white shirt"), self.person("brown, ponytail", "yellow jacket"), self.person("red, braided", "maroon sweater", kind="girl"), self.person("brown curly", "grey hoodie", kind="girl")
        self.assertEqual(self.faults([self.person("brown, bun", "white shirt"), self.person("blonde, braid", "yellow shirt")], ("Nina", nina), ("Officer Grace", {**self.GRACE, "kind": "girl"})), [])
        self.assertEqual(self.faults([self.person("brown curly", "grey hoodie", kind="girl"), self.person("brown ponytail", "yellow jacket", kind="girl")], ("Coach Dani", dani), ("Rosie", rosie)), [])
        self.assertEqual(self.faults([self.person("red, braided", "maroon sweater", kind="girl"), self.person("red, curly", "grey hoodie", kind="girl")], ("Rosie", rosie), ("Ivy", ivy)), [])

    def test_the_outer_garment_decides(self):                                                                    # bai675b-P, bai682c-P: áo trong cùng xanh không che được áo khoác đã đổi
        ivy, nina = self.person("red, braided", "red jacket", kind="girl"), self.person("brown, tied up", "brown cardigan over blue shirt")
        self.assertEqual(len(self.faults([self.person("red, braided", "brown sweater over blue shirt", kind="girl"), self.person("brown, bun", "red jacket over blue shirt")], ("Ivy", ivy), ("Nina", nina))), 2)
        penny, grace = self.person("purple, updo", "purple blazer with blue lapels and cuffs"), self.person("blonde, braided", "blue jacket")
        self.assertEqual(len(self.faults([self.person("purple, bouffant", "blue jacket"), self.person("blonde, long braid", "purple jacket")], ("Mrs. Pennington", penny), ("Officer Grace", grace))), 2)

    def test_a_vest_over_a_shirt_may_be_told_in_either_order(self):                                              # bai736d-P
        arthur, june = self.person("white", "blue vest over white shirt", kind="man"), self.person("white, bun", "green cardigan")
        self.assertEqual(self.faults([self.person("grey", "white shirt with blue vest", kind="man"), self.person("white", "green cardigan")], ("Grandpa Arthur", arthur), ("Grandma June", june)), [])

    def test_two_shades_between_red_and_pink_are_not_the_same_clothes(self):                                     # bai755e-den
        penny, dani = self.person("purple, bun", "pink and white plaid jacket"), self.person("brown", "red jacket")
        self.assertEqual(self.faults([self.person("purple", "pink jacket"), self.person("brown, ponytail", "pink jacket")], ("Mrs. Pennington", penny), ("Coach Dani", dani)), [])

    def test_a_reply_without_people_is_asked_again(self):                                                        # bai620c-P: Qwen trả danh sách rỗng
        replies = {"Nina": [self.NINA], "Officer Grace": [self.GRACE]}; frame = [[], [self.person("brown, updo", "yellow hoodie"), self.person("blonde, braid", "white shirt")]]
        with mock.patch.object(soat, "look", lambda j, q: {"people": replies[j] if j in replies else frame.pop(0)}), mock.patch.object(soat, "_jpeg", lambda path, **k: path):
            self.assertEqual(len(soat.swapped_clothes("khung", [("Nina", "Nina"), ("Officer Grace", "Officer Grace")])), 2)

    def test_the_hair_style_helps_when_the_ages_are_read_the_wrong_way(self):                                    # bai644f-den
        dani, nina = self.person("brown and tied", "green jacket", kind="girl"), self.person("brown and styled in a bun", "yellow sweater vest over a green shirt")
        self.assertEqual(self.faults([self.person("brown, tied back in a ponytail", "green zip-up jacket"), self.person("brown, styled in a bun", "yellow knitted sweater vest over a green collared shirt", kind="girl")], ("Coach Dani", dani), ("Nina", nina)), [])

    def test_two_girls_in_the_same_dress_while_one_of_them_has_her_own_coat(self):                               # bai638b-P: Tilly mặc váy của Rosie, Rosie vẫn mặc váy mình
        tilly, rosie = self.person("white, ponytail", "brown jacket", kind="girl"), self.person("brown curly", "teal dress", kind="girl")
        got = self.faults([self.person("brown curly", "teal top", kind="girl"), self.person("white, ponytail", "teal dress", kind="girl")], ("Tilly", tilly), ("Rosie", rosie))
        self.assertEqual(len(got), 1); self.assertIn("Tilly", got[0])

    def test_a_scene_with_one_person_is_not_asked(self):
        self.assertEqual(self.faults([], ("Nina", self.NINA)), []); self.assertEqual(self.asked, [])

    def test_each_portrait_is_read_only_once(self):
        cast = ("Nina", self.NINA), ("Officer Grace", self.GRACE)
        seen = [self.person("brown", "white shirt")]
        self.faults(seen, *cast); self.assertEqual(sorted(self.asked), ["Nina", "Officer Grace", "khung"])
        self.faults(seen, *cast); self.assertEqual(self.asked, ["khung"])


class AWrongActionIsRedrawnOnce(unittest.TestCase):
    def test_it_asks_for_a_new_seed_without_using_up_an_attempt(self):
        state, seeds = {"bai999z-T": {"tries": 3, "fails": 4}}, {}
        with mock.patch.object(soat, "dependents", lambda k: []), mock.patch.object(soat, "source_of", lambda k: None):
            soat.record(state, seeds, "bai999z-T", "m", [soat.ACTION + ": another story"], set())
        entry = state["bai999z-T"]
        self.assertEqual((entry["ok"], entry["tries"], entry["fails"]), (False, 3, 4))
        self.assertEqual(entry["hanh_dong"], soat.ACTION + ": another story")
        self.assertNotIn("review", entry)
        self.assertGreater(seeds["bai999z-T"], soat.SEED)

    def test_the_flag_survives_a_later_pass(self):
        state = {"bai999z-T": {"hanh_dong": "x"}}
        soat.record(state, {}, "bai999z-T", "m", [], set())
        self.assertEqual(state["bai999z-T"]["hanh_dong"], "x")


class AToyAnimalIsNotAnExtraAnimal(unittest.TestCase):
    """Thỏ bông bị đếm là con vật (bai646d-T, 14/12/2026)."""

    def high(self, img, animals=0):
        shots = [{"who": [], "ref": None, "img": img}]
        with mock.patch.dict(soat.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.dict(soat.EXPECT, {"bai999z-den": soat._e(2, animals)}):
            return soat.expected("bai999z-den")["animals"]

    def test_each_toy_animal_in_the_scene_may_be_counted(self):
        for img in ("the boy holds a soft bunny toy", "she hugs a fluffy stuffed dog", "he lifts a toy rabbit", "a plush teddy bear sits here"):
            self.assertEqual(self.high(img), (0, 1), img)
        self.assertEqual(self.high("the cat sleeps beside a rubber duck", animals=1), (1, 2))

    def test_real_animals_are_counted_as_before(self):
        for img in ("the dog waits beside a toy car", "she plays with a toy while the dog watches", "a woman and a bird"):
            self.assertEqual(self.high(img), (0, 0), img)


class TheSameFailureTwiceInARowIsMarked(unittest.TestCase):
    """Gieo lại sau hai lần trượt cùng lý do ít khi cứu được: đánh dấu để đổi đề ngay (thầy 14/12: bớt sinh lại)."""

    def run_of(self, *results):
        state = {}
        for problems in results: soat.record(state, {}, "bai606a-den", "m", list(problems), set())
        return state["bai606a-den"].get("lap", False)

    def test_the_same_reason_twice(self):
        self.assertTrue(self.run_of(["người: thấy 3, kịch bản 2"], ["người: thấy 4, kịch bản 2"]))
        self.assertTrue(self.run_of(["con vật: thấy 2, kịch bản 1"], ["con vật: thấy 2, kịch bản 0"]))
        self.assertTrue(self.run_of([soat.DANGER], [soat.DANGER]))

    def test_not_after_one_failure_or_two_different_ones(self):
        self.assertFalse(self.run_of(["người: thấy 3, kịch bản 2"]))
        self.assertFalse(self.run_of(["người: thấy 3, kịch bản 2"], ["con vật: thấy 2, kịch bản 1"]))
        self.assertFalse(self.run_of([soat.LIMBS], [soat.LIMBS]))                 # gieo lại vẫn đạt một nửa

    def test_a_pass_in_between_starts_over(self):
        self.assertFalse(self.run_of(["người: thấy 3, kịch bản 2"], [], ["người: thấy 3, kịch bản 2"]))


class TiengTachDauClip(unittest.TestCase):
    """25/12/2026: 32/333 clip đã duyệt im tới giây 6–8 mà lọt, vì một tiếng tách ngắn trước đoạn im lặng (bai620a-c1: im từ 0,16 tới 8,30)."""

    def test_a_click_before_the_silence_is_not_speech(self):
        self.assertEqual(soat.onset_from("silence_start: 0.162917\nsilence_end: 8.3014 | silence_duration: 8.1"), 8.3014)

    def test_a_line_spoken_from_the_first_second_still_counts_as_early(self):
        self.assertEqual(soat.onset_from("silence_start: 2.4\nsilence_end: 8.1 | silence_duration: 5.7"), 0.0)


class SaiNguoiNoi(unittest.TestCase):
    """28/12/2026: 53 clip đã đạt mà người khác mấp máy câu thoại (thầy: «Quay lại»). Luật đo trên 284 clip: bắt 68, 50 sai thật, 18 chưa rõ, không bắt nhầm."""
    CAST = {"nv_grace_b3": {"voice": "a firm woman", "look": "The policewoman in a red jacket"}, "nv_penny_b3": {"voice": "a shrill woman", "look": "the tall woman in a blazer"},
            "nv_rex_b3": {"voice": "", "look": "the small brown dog"}}

    def run_on(self, talking, stills, who=("grace_b3", "penny_b3", "rex_b3"), voice="a shrill woman", span=None):
        """`stills`: miệng từng người trên từng ảnh rời, A là cảnh sát, B là người mặc áo vest (người nói đúng)."""
        shot = dict(who=list(who), img="x", before="b", after="a", voice=voice, en="Hi.", sec=10)
        answers = [{"talking": talking}] + [dict(zip("AB", x)) for x in stills]
        with mock.patch.dict(soat.LESSON_FILMS, {"bai998a": dict(shots=[shot, dict(shot, who=[])])}), mock.patch.dict(soat.BY_KEY, self.CAST), \
             mock.patch.object(soat, "speech_span", lambda p: (0.0, 3.0)), mock.patch.object(soat, "_jpeg", lambda *a, **k: b""), \
             mock.patch.object(soat, "ask", side_effect=answers) as asked:
            return soat.wrong_speaker("bai998a-c2", "x.mp4", span), asked

    def test_another_mouth_moving_fails(self):
        self.assertTrue(self.run_on("A", [("open", "smile")] * 4 + [("closed", "closed")] * 2)[0].startswith(soat.WRONG_SPEAKER))

    def test_the_right_mouth_moving_passes(self):
        self.assertIsNone(self.run_on("B", [("smile", "open")] * 6)[0])

    def test_both_readings_must_agree(self):
        self.assertIsNone(self.run_on("A", [("smile", "open")] * 6)[0])
        self.assertIsNone(self.run_on("none", [("open", "smile")] * 6)[0])

    def test_nobody_is_asked_when_only_one_person_could_talk_or_the_speaker_is_unknown(self):
        for case in (dict(who=("penny_b3", "rex_b3")), dict(voice="somebody else")):
            wrong, asked = self.run_on("A", [("open", "smile")] * 6, **case)
            self.assertIsNone(wrong); asked.assert_not_called()

    def test_the_people_are_named_by_letter_and_animals_left_out(self):
        text = self.run_on("B", [("smile", "open")] * 6)[1].call_args_list[0].args[0][-1]["text"]
        self.assertIn("A = The policewoman in a red jacket; B = the tall woman in a blazer", text); self.assertNotIn("dog", text)

    def test_the_mouths_are_read_while_the_line_is_heard(self):
        """607b-c4 nói ở giây 8,1 mà khoảng lặng chỉ ra giây 3,4: soi nhầm lúc chưa ai nói, 19/53 clip bị chê sai lý do."""
        times = []
        shot = dict(who=["grace_b3", "penny_b3"], img="x", before="b", after="a", voice="a shrill woman", en="Hi.", sec=10)
        with mock.patch.dict(soat.LESSON_FILMS, {"bai998a": dict(shots=[shot, shot])}), mock.patch.dict(soat.BY_KEY, self.CAST), \
             mock.patch.object(soat, "speech_span", side_effect=AssertionError("đã có giờ nói từ máy nghe")), \
             mock.patch.object(soat, "_jpeg", lambda p, at=None, **k: times.append(at) or b""), mock.patch.object(soat, "ask", return_value={"talking": "B"}):
            soat.wrong_speaker("bai998a-c2", "x.mp4", [8.1, 9.6])
        self.assertTrue(times and all(8.1 <= t <= 9.6 for t in times), times)

    def inspect_heard(self, **heard):
        with mock.patch.object(soat, "listen", return_value={"ok": True, "heard": "Orm's about two seconds. Hi.", **heard}), mock.patch.object(soat, "clip_faults", return_value=[]), \
             mock.patch.object(soat, "extra_in_clip", return_value=None), mock.patch.object(soat, "late_speech", return_value=""), \
             mock.patch.object(soat, "cap_off_in_clip", return_value=False), mock.patch.object(soat, "head_cut_in_clip", return_value=False), mock.patch.object(soat, "wrong_speaker", return_value=None) as asked:
            return soat.inspect("bai002a-c1", "x.mp4"), asked

    def test_babble_before_the_line_fails_and_the_heard_time_is_passed_on(self):
        problems, asked = self.inspect_heard(lead=4, at=[6.8, 9.4])
        self.assertTrue(problems[0].startswith(soat.BABBLE)); self.assertEqual(asked.call_args.args[2], [6.8, 9.4])
        self.assertEqual(self.inspect_heard(lead=1)[0], [])

    def test_the_clip_inspection_reports_it(self):
        with mock.patch.object(soat, "listen", return_value={"ok": True}), mock.patch.object(soat, "clip_faults", return_value=[]), \
             mock.patch.object(soat, "extra_in_clip", return_value=None), mock.patch.object(soat, "late_speech", return_value=None), \
             mock.patch.object(soat, "cap_off_in_clip", return_value=False), mock.patch.object(soat, "head_cut_in_clip", return_value=False), mock.patch.object(soat, "wrong_speaker", return_value="sai người nói: x"):
            self.assertEqual(soat.inspect("bai002a-c1", "x.mp4"), ["sai người nói: x"])


class CutHead(unittest.TestCase):
    """Máy quay tiến sát làm người lớn mất đầu ở nửa sau (bai623f-c2, bai644e-c1, bai648f-c4, 28/12/2026): khung nguồn đúng nên phải soát trong clip."""
    CUT = {"people": [{"who": "man in brown jacket", "eyes_visible": False, "why_not": "head is above the top edge"}, {"who": "boy", "eyes_visible": True, "why_not": None}]}
    FINE = {"people": [{"who": "man in brown jacket", "eyes_visible": True, "why_not": None}]}
    AWAY = {"people": [{"who": "woman", "eyes_visible": False, "why_not": "eyes closed"}, {"who": "boy", "eyes_visible": False, "why_not": "shaded by a hat"}]}

    def test_only_a_head_above_the_edge_counts(self):
        self.assertTrue(soat.head_out(self.CUT))
        for seen in (self.FINE, self.AWAY, {}, {"people": None}, {"people": ["x"]}): self.assertFalse(soat.head_out(seen))

    def test_a_face_cut_by_a_side_edge_counts_too(self):
        """bai624c-c4 (29/12/2026): cậu thanh niên mất nửa mặt ở mép phải, mắt còn thấy một bên nên câu hỏi về mắt bỏ sót."""
        half = lambda edge: {"people": [{"who": "young man in green jacket", "eyes_visible": True, "why_not": None, "face_cut": edge}]}
        for edge in ("top", "left", "right"): self.assertTrue(soat.head_out(half(edge)), edge)
        for edge in ("none", None, ""): self.assertFalse(soat.head_out(half(edge)), edge)
        self.assertTrue(soat.head_out({"people": [{"who": "man", "eyes_visible": False, "why_not": "face is past the left or right edge"}]}))

    def cut(self, zoom, start, *later):
        with mock.patch.object(soat, "_jpeg", return_value=b""), mock.patch.object(soat, "duration", return_value=10.0), \
             mock.patch.object(soat, "zoom_of", return_value=zoom), mock.patch.object(soat, "look", side_effect=[start, *later]) as asked:
            return soat.head_cut_in_clip("out/clips/x.mp4"), asked.call_count

    def test_one_late_moment_is_enough_when_the_camera_moved_in(self):
        self.assertTrue(self.cut(1.45, self.FINE, self.FINE, self.FINE, self.CUT)[0])
        self.assertFalse(self.cut(1.45, self.FINE, self.FINE, self.AWAY, self.AWAY)[0])

    def test_a_still_camera_needs_two_late_moments(self):
        """bai606a-c1, bai615b-c4, bai631c-c1: máy quay đứng yên mà máy đọc ảnh vẫn chê một khung (người qua đường, nhắm mắt)."""
        self.assertEqual(self.cut(1.0, self.FINE), (False, 1))
        self.assertEqual(self.cut(1.0, self.CUT, self.FINE), (False, 2))

    def test_people_drifting_to_the_lens_lose_heads_under_a_still_camera(self):
        """bai634a-c3 (29/12/2026): phông đứng yên (đo 0,91) nhưng cô gái trôi sát ống kính, nửa sau mất đầu; bản cũ bỏ qua vì chỉ nhìn độ phóng."""
        self.assertTrue(self.cut(0.91, self.CUT, self.CUT, self.FINE)[0])
        self.assertFalse(self.cut(0.91, self.CUT, self.CUT, self.CUT)[0])      # ngay khung đầu đã vậy là do ảnh nguồn

    def test_a_head_already_out_at_the_start_is_not_the_cameras_doing(self):
        self.assertFalse(self.cut(1.5, self.CUT, self.CUT, self.CUT, self.CUT)[0])

    def test_an_unmeasurable_zoom_still_gets_looked_at(self):
        self.assertTrue(self.cut(None, self.FINE, self.CUT)[0])

    def test_the_zoom_is_read_from_the_meter(self):
        for line, want in (("x.mp4 1.45", 1.45), ("x.mp4 ?", None)):
            with mock.patch.object(soat.subprocess, "run", return_value=mock.Mock(stdout=line + "\n")): self.assertEqual(soat.zoom_of("out/clips/x.mp4"), want)

    def test_inspect_reports_it(self):
        with mock.patch.object(soat, "listen", return_value={"ok": True}), mock.patch.object(soat, "clip_faults", return_value=[]), \
             mock.patch.object(soat, "extra_in_clip", return_value=None), mock.patch.object(soat, "late_speech", return_value=None), \
             mock.patch.object(soat, "cap_off_in_clip", return_value=False), mock.patch.object(soat, "wrong_speaker", return_value=None), \
             mock.patch.object(soat, "head_cut_in_clip", return_value=True):
            self.assertEqual(soat.inspect("bai623f-c2", "out/clips/bai623f-c2.mp4"), [soat.HEADLESS])

    def end(self, key, heard, seconds=10.0):
        with mock.patch.object(soat, "duration", return_value=seconds): return soat.used_end(key, heard, "x.mp4")

    def test_only_the_part_that_goes_into_the_video_is_judged(self):
        """bai627a-c3 (29/12/2026): câu nói hết ở giây 3,7, mất đầu từ khoảng giây 7; video chỉ lấy tới 1,5 giây sau câu nói mà máy vẫn bắt quay lại ba lần."""
        self.assertEqual(self.end("bai627a-c3", {"ok": True, "at": [1.6, 3.7]}), 5.2)
        self.assertEqual(self.end("bai627a-c3", {"ok": True, "at": [0.5, 1.5]}), 4.0)       # câu ngắn: video lấy thêm cho đủ 4 giây
        self.assertEqual(self.end("bai627a-c3", {"ok": True, "at": [7.0, 9.4]}), 10.0)

    def test_the_whole_clip_is_judged_when_all_of_it_is_used(self):
        self.assertIsNone(self.end("bai002a-c1", {"ok": True, "at": [1.6, 3.7]}))           # phim Book 1 dùng nguyên clip
        for heard in ({"ok": False, "at": [1.6, 3.7]}, {"ok": True}): self.assertIsNone(self.end("bai627a-c3", heard))

    def test_the_used_part_matches_what_the_video_builder_cuts(self):
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "video")); import build_anh
        for at in ([1.6, 3.7], [0.5, 1.5], [7.0, 9.4], [0.0, 2.0]):
            heard = {"ok": True, "at": at}; self.assertAlmostEqual(self.end("bai627a-c3", heard), build_anh.cut_of(heard, 10.0)[1], places=3)

    def test_inspect_passes_the_used_end_on(self):
        with mock.patch.object(soat, "listen", return_value={"ok": True, "at": [1.6, 3.7]}), mock.patch.object(soat, "clip_faults", return_value=[]), \
             mock.patch.object(soat, "duration", return_value=10.0), \
             mock.patch.object(soat, "extra_in_clip", return_value=None), mock.patch.object(soat, "late_speech", return_value=None), \
             mock.patch.object(soat, "cap_off_in_clip", return_value=False), mock.patch.object(soat, "wrong_speaker", return_value=None), \
             mock.patch.object(soat, "head_cut_in_clip", return_value=False) as asked:
            soat.inspect("bai627a-c3", "x.mp4")
        self.assertEqual(asked.call_args.args, ("x.mp4", 5.2))


class StrangersInFront(unittest.TestCase):
    """bai610b-c4 (29/12/2026): khung nguồn có hai bạn ngồi mờ phía sau nên trần thành 3 người; hai người lạ bước vào tiền cảnh mà vẫn «đủ số»."""
    ALONE, CROWD = {"front_1": ["girl"], "front_2": ["girl"], "newcomers": []}, {"front_1": ["girl"], "front_2": ["girl", "twin", "boy"], "newcomers": ["twin", "boy"]}

    def verdict(self, answers, drawn=3, limit=1):
        answers = iter(answers)
        with mock.patch.object(soat, "_jpeg", side_effect=lambda path, at=None, crop=False: b"x"), mock.patch.object(soat, "duration", return_value=8.0), \
             mock.patch.object(soat, "look_counts", return_value={"people": drawn, "animals": 0}), mock.patch.object(soat, "expected", return_value=soat._e(limit)), \
             mock.patch.object(soat.os.path, "exists", return_value=True), mock.patch.dict(soat.EXPECT, {soat.source_of("bai502a-c1"): soat._e(limit)}), \
             mock.patch.object(soat, "ask", side_effect=lambda content: next(answers)) as asked:
            return soat.extra_in_clip("bai502a-c1", "out/clips/x.mp4"), asked.call_count

    def test_strangers_stepping_in_front_fail_even_when_the_total_fits(self):
        self.assertTrue(self.verdict([self.CROWD, self.CROWD])[0].startswith(soat.GROWN))

    def test_nobody_new_or_seen_only_once_is_fine(self):
        self.assertIsNone(self.verdict([self.ALONE, self.ALONE])[0]); self.assertIsNone(self.verdict([self.CROWD, self.ALONE])[0]); self.assertIsNone(self.verdict([{}, {}])[0])

    def test_a_scripted_person_who_walks_up_is_fine(self):
        # bai634f-c4: cô cảnh sát đứng xa rồi bước lại đập tay, kịch bản có 3 người
        self.assertIsNone(self.verdict([self.CROWD, self.CROWD], drawn=4, limit=3)[0])

    def test_it_only_asks_when_a_background_crowd_raised_the_limit(self):
        self.assertEqual(self.verdict([], drawn=1), (None, 0))


if __name__ == "__main__":
    unittest.main()


class ArthurHairTest(unittest.TestCase):
    """Thầy 09/12/2026: ông Arthur vừa tóc xù vừa đội mũ là khung hỏng, phải sinh lại."""

    def test_bushy_hair_under_the_cap_fails_a_frame_with_arthur(self):
        self.assertTrue(soat.arthur_bushy("bai501a-den", {"grandfather_cap": True, "grandfather_bushy_hair": True}))

    def test_short_hair_under_the_cap_passes(self):
        self.assertFalse(soat.arthur_bushy("bai501a-den", {"grandfather_cap": True, "grandfather_bushy_hair": False}))

    def test_films_without_arthur_are_not_judged_on_his_hair(self):
        self.assertFalse(soat.arthur_bushy("bai001c-den", {"grandfather_bushy_hair": True}))

    def test_the_frame_question_asks_about_his_hair(self):
        self.assertIn("grandfather_bushy_hair", soat.ASK)
