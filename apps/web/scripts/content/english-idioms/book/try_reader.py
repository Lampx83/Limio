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

    def uncut(page, what):
        """Tờ đang lật nhô về phía người xem nên cao hơn cuốn sách: không khung nào được cắt mép của nó."""
        m = page.evaluate("""() => {
            const boxes = [...document.querySelectorAll('#leaf .face')].map(f => f.getBoundingClientRect());
            const stage = document.getElementById('stage');
            const frame = getComputedStyle(stage).overflow === 'visible' ? { top: 0, bottom: innerHeight } : stage.getBoundingClientRect();
            return { n: boxes.length, over: Math.round(Math.max(frame.top - Math.min(...boxes.map(b => b.top)), Math.max(...boxes.map(b => b.bottom)) - frame.bottom)) };
        }""")
        check(m["n"] > 0 and m["over"] <= 0, f"{what}: tờ đang lật không bị cắt mép (thò ra {m['over']} px)")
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
        uncut(page, name)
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

    for width, height in ((2000, 1030), (1280, 620)):
        page, errors = open_book(width, height)
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(1200)
        page.keyboard.press("ArrowRight")
        for moment in (300, 160, 160):
            page.wait_for_timeout(moment)
            uncut(page, f"màn {width}×{height}")
        page.screenshot(path=str(shots / f"16-man-{width}.png"))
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
    uncut(page, "điện thoại")
    page.wait_for_timeout(900)
    wide = page.evaluate("() => document.documentElement.scrollWidth")
    check(wide <= 390, f"không tràn ngang trên điện thoại ({wide})")

    # ngón tay thật (qua CDP): vuốt, chụm để phóng, kéo khi đang phóng
    touch = page.context.new_cdp_session(page)

    def fingers(kind, points):
        touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(points)]})

    def drag(starts, ends, steps=8):
        fingers("touchStart", starts[:1])
        if len(starts) > 1:
            fingers("touchStart", starts)
        for k in range(1, steps + 1):
            fingers("touchMove", [(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps) for a, b in zip(starts, ends)])
            page.wait_for_timeout(25)
        fingers("touchEnd", [])

    scale = lambda: page.evaluate("() => { const t = getComputedStyle(document.querySelector('#zoomer')).transform; if (t === 'none') return [1, 0, 0]; const m = new DOMMatrix(t); return [m.a, m.e, m.f]; }")
    start = where(page)
    drag([(340, 400)], [(40, 405)])
    page.wait_for_timeout(1300)
    check(where(page) != start, f"vuốt trên trang thì lật ({start} → {where(page)})")
    start = where(page)
    drag([(160, 380), (230, 420)], [(90, 320), (320, 520)])
    page.wait_for_timeout(400)
    zoom = scale()
    check(zoom[0] > 1.8 and where(page) == start, f"chụm hai ngón thì phóng to, không lật nhầm trang (x{zoom[0]:.2f}, {where(page)})")
    check(page.is_visible("#unzoom"), "đang phóng thì có nút thu về")
    page.screenshot(path=str(shots / "17-dien-thoai-phong.png"))
    drag([(200, 400)], [(320, 470)])
    page.wait_for_timeout(300)
    moved = scale()
    check(moved[1] > zoom[1] + 40 and where(page) == start, f"một ngón kéo trang đang phóng ({zoom[1]:.0f} → {moved[1]:.0f})")
    page.click("#unzoom")
    page.wait_for_timeout(500)
    check(scale()[0] == 1 and page.is_hidden("#unzoom"), "nút thu về trả trang như cũ")

    check(page.is_visible("#invite"), "điện thoại thấy lời mời đọc chữ lớn")
    page.screenshot(path=str(shots / "18-dien-thoai-moi.png"))
    page.click("#invite")
    page.wait_for_timeout(400)
    page.keyboard.press("Home")
    page.wait_for_timeout(300)
    bad, small = [], []
    for n in range(1, 37):
        page.wait_for_function("() => [...document.querySelectorAll('#reading img')].every(i => i.complete)")
        info = page.evaluate("""() => { const r = document.querySelector('#reading'); const a = r.querySelector('article');
            const over = [...a.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > r.getBoundingClientRect().right + 1).map(e => e.tagName + '.' + e.className).slice(0, 3);
            return { over, wide: r.scrollWidth - r.clientWidth, broken: [...a.querySelectorAll('img')].filter(i => !i.naturalWidth).map(i => i.getAttribute('src')),
              text: a.innerText.trim().length, size: parseFloat(getComputedStyle(r).fontSize), tall: r.scrollHeight }; }""")
        if info["over"] or info["wide"] > 0 or info["broken"] or not info["text"]:
            bad.append((n, info))
        if info["size"] < 17:
            small.append(n)
        page.screenshot(path=str(shots / f"doc-{n:02d}.png"))
        if n < 36:
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(120)
    check(not bad, f"36 trang đọc chữ lớn: không tràn ngang, không ảnh hỏng, không trang trống ({bad[:4]})")
    check(not small, f"chữ đọc từ 17px trở lên ({small[:4]})")

    def jump(n):
        page.keyboard.press("Home")
        for _ in range(n - 1):
            page.keyboard.press("ArrowRight")
        page.wait_for_timeout(500)

    jump(13)
    lefts = page.evaluate("() => [...document.querySelectorAll('#reading .match-row')].map(r => Math.round(r.getBoundingClientRect().left))")
    check(len(lefts) == 4 and len(set(lefts)) == 1, f"đoán trước: bốn dòng nối xếp dọc ({lefts})")
    page.screenshot(path=str(shots / "22-doc-doan.png"))
    jump(15)
    gap = page.evaluate("() => document.querySelector('#reading .qr .go').getBoundingClientRect().top - document.querySelector('#reading .qr-text').getBoundingClientRect().bottom")
    check(gap >= 0, f"nút Play film nằm dưới lời mời xem phim ({gap:.0f})")
    page.locator("#reading .qr").scroll_into_view_if_needed()
    page.screenshot(path=str(shots / "23-doc-phim.png"))
    jump(32)
    page.screenshot(path=str(shots / "24-doc-tranh.png"))
    jump(14)
    page.locator("#reading .go", has_text="Play film").click()
    page.wait_for_timeout(1200)
    film = page.evaluate("() => document.querySelector('#sheet video')?.getAttribute('src')")
    check(film == "videos/bai001a.mp4", f"đọc chữ lớn: nút Play film mở đúng phim ({film})")
    page.keyboard.press("Escape")
    jump(13)
    page.locator("#reading .go", has_text="Match them").click()
    page.wait_for_timeout(500)
    over = page.evaluate("() => document.querySelector('#sheet-body').scrollWidth - document.querySelector('#sheet-body').clientWidth")
    check(page.is_visible("#sheet .match") and over <= 0, f"quiz nối trên điện thoại vừa màn hình ({over})")
    page.screenshot(path=str(shots / "19-dien-thoai-quiz.png"))
    page.keyboard.press("Escape")
    jump(5)
    page.locator("#reading .contents li button").nth(4).click()
    page.wait_for_timeout(400)
    check(where(page) == "Page 12 of 36", f"mục lục ở chế độ đọc bấm được ({where(page)})")
    drag([(330, 500)], [(60, 505)])
    page.wait_for_timeout(500)
    check(where(page) == "Page 13 of 36", f"vuốt ngang khi đọc thì sang trang ({where(page)})")
    drag([(200, 600)], [(205, 300)])
    page.wait_for_timeout(600)
    down = page.evaluate("() => document.querySelector('#reading').scrollTop")
    check(down > 50 and where(page) == "Page 13 of 36", f"vuốt dọc là cuộn ({down})")
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(500)
    check(page.is_visible("#reading") and where(page) == "Page 13 of 36", "tải lại vẫn ở chế độ đọc, đúng trang")
    page.click("#read-open")
    page.wait_for_timeout(500)
    check(page.is_hidden("#reading") and where(page) == "Page 13 of 36", "tắt chữ lớn thì về trang sách đó")
    check(not errors, f"không lỗi trên điện thoại: {errors[:4]}")
    page.close()

    page, errors = open_book(844, 390, touch=True)
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(1300)
    page.screenshot(path=str(shots / "20-nam-ngang.png"))
    page.click("#read-open")
    page.wait_for_timeout(500)
    page.screenshot(path=str(shots / "21-nam-ngang-doc.png"))
    check(page.is_visible("#reading") and not errors, f"nằm ngang đọc được: {errors[:4]}")
    browser.close()

sys.exit(1 if problems else 0)
