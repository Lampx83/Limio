"""Chạy thử sách lật trong Chromium (trên server có Playwright): lật, kéo dở, bìa, phim, mục trang, quiz, màn điện thoại.

    python3 try_reader.py <thư mục sách lật> <thư mục ảnh chụp>
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

book, shots = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
shots.mkdir(parents=True, exist_ok=True)
problems = []


def check(ok, what):
    print(("ĐẠT  " if ok else "HỎNG ") + what)
    if not ok:
        problems.append(what)


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])

    def open_book(width, height, touch=False):
        page = browser.new_page(viewport={"width": width, "height": height}, has_touch=touch)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.goto((book / "xem.html").as_uri(), wait_until="networkidle")
        page.wait_for_timeout(600)
        return page, errors

    where = lambda page: page.inner_text("#where")
    page, errors = open_book(1440, 860)
    page.screenshot(path=str(shots / "1-bia.png"))
    check(where(page) == "Cover", "mở ra thấy bìa")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(330)
    page.screenshot(path=str(shots / "2-mo-bia.png"))
    page.wait_for_timeout(900)
    check(where(page) == "Pages 2–3 of 36", "phím phải mở bìa")
    for _ in range(5):
        page.click("#next")
        page.wait_for_timeout(1100)
    check(where(page) == "Pages 12–13 of 36", "bấm nút tới trang 12–13")
    page.screenshot(path=str(shots / "3-trang-12.png"))

    box = page.locator("#book").bounding_box()
    x, y = box["x"] + box["width"] - 12, box["y"] + box["height"] - 30
    page.mouse.move(x, y)
    page.mouse.down()
    for share, name in ((0.28, "4-keo-it"), (0.52, "5-keo-nua"), (0.85, "6-keo-nhieu")):
        page.mouse.move(x - box["width"] * share, y - 20, steps=8)
        page.wait_for_timeout(250)
        page.screenshot(path=str(shots / f"{name}.png"))
    page.mouse.up()
    page.wait_for_timeout(1000)
    check(where(page) == "Pages 14–15 of 36", "kéo quá nửa thì lật sang")
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 60, y, steps=10)
    page.wait_for_timeout(300)
    page.mouse.up()
    page.wait_for_timeout(900)
    check(where(page) == "Pages 14–15 of 36", "kéo ít rồi thả thì trang nằm lại")
    page.mouse.click(box["x"] + 20, box["y"] + box["height"] / 2 + 40)
    page.wait_for_timeout(1100)
    check(where(page) == "Pages 12–13 of 36", "bấm nửa trái thì lật lùi")
    page.click("#next")
    page.wait_for_timeout(1100)

    page.locator("#left .hot").first.click()
    page.wait_for_timeout(1500)
    state = page.evaluate("() => { const v = document.querySelector('#sheet video'); return v && { ready: v.readyState, t: v.currentTime, w: v.videoWidth, src: v.getAttribute('src') }; }")
    check(bool(state) and state["w"] > 0 and state["src"] == "videos/bai001a.mp4", f"bấm khung phim thì phát đúng phim ({state})")
    page.screenshot(path=str(shots / "7-phim.png"))
    page.keyboard.press("Escape")
    check(page.is_hidden("#sheet") and where(page) == "Pages 14–15 of 36", "Esc đóng phim, vẫn ở trang cũ")

    page.click("#contents-open")
    page.wait_for_timeout(700)
    page.screenshot(path=str(shots / "8-muc-trang.png"))
    page.locator(".thumbs .pair").nth(10).click()
    page.wait_for_timeout(1300)
    check(where(page) == "Pages 20–21 of 36", "chọn trong mục trang thì nhảy tới")
    page.keyboard.press("End")
    page.wait_for_timeout(1300)
    check(where(page) == "Back cover", "End tới bìa sau")
    page.screenshot(path=str(shots / "9-bia-sau.png"))

    page.click("#quiz-open")
    page.wait_for_timeout(300)
    answers = page.evaluate("() => ({ guess: BOOK.guess.map(c => c.idiom), quiz: BOOK.quiz })")
    for meaning, idiom in enumerate(answers["guess"]):
        page.locator(".match .col").nth(0).locator("button").nth(idiom).click()
        page.locator(".match .col").nth(1).locator("button").nth(meaning).click()
    page.get_by_role("button", name="Check").click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(shots / "10-quiz-noi.png"))
    page.get_by_role("button", name="Next question").click()
    for item in answers["quiz"]["situations"] + answers["quiz"]["pictures"]:
        page.locator(".options button").nth(item["answer"]).click()
        if item is answers["quiz"]["pictures"][0]:
            page.wait_for_timeout(300)
            page.screenshot(path=str(shots / "11-quiz-tranh.png"))
        page.get_by_role("button", name="Next question").click()
    for i, fill in enumerate(answers["quiz"]["fills"]):
        page.locator(".fill input").fill(fill["answer"].upper() if i else "wrong")
        page.get_by_role("button", name="Check").click()
        page.locator(".actions .primary").last.click()
    score = page.inner_text(".score")
    check(score == "12 / 13", f"quiz chấm đúng 12/13 khi cố ý sai một câu (ra {score})")
    page.keyboard.press("Escape")
    page.click("#zoom")
    page.mouse.move(400, 300)
    page.wait_for_timeout(500)
    page.screenshot(path=str(shots / "12-phong-to.png"))
    check(not errors, f"không lỗi trên máy tính: {errors[:4]}")
    page.close()

    page, errors = open_book(390, 780, touch=True)
    page.evaluate("() => { localStorage.clear(); location.hash = ''; }")
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(500)
    page.screenshot(path=str(shots / "13-dien-thoai-bia.png"))
    for _ in range(12):
        page.click("#next")
        page.wait_for_timeout(120)
    page.wait_for_timeout(1200)
    check(where(page) == "Page 13 of 36", f"bấm nhanh liên tiếp vẫn đúng trang ({where(page)})")
    page.screenshot(path=str(shots / "14-dien-thoai-trang.png"))
    page.click("#next")
    page.wait_for_timeout(420)
    page.screenshot(path=str(shots / "15-dien-thoai-dang-lat.png"))
    page.wait_for_timeout(900)
    wide = page.evaluate("() => document.documentElement.scrollWidth")
    check(wide <= 390, f"không tràn ngang trên điện thoại ({wide})")
    check(not errors, f"không lỗi trên điện thoại: {errors[:4]}")
    browser.close()

sys.exit(1 if problems else 0)
