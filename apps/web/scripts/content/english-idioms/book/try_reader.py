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

    film = lambda: page.evaluate("""() => { const n = document.querySelector('#book .screen'), v = n?.querySelector('video'); if (!v) return null;
        const s = n.getBoundingClientRect(), r = v.getBoundingClientRect(), cue = n.querySelector('.cue');
        return { src: v.getAttribute('src'), t: v.currentTime, long: v.duration, w: v.videoWidth, paused: v.paused, controls: v.controls, same: v.dataset.mark === '1',
          state: n.dataset.state, cue: cue.hidden ? '' : cue.textContent, box: [s.left, s.top, s.right, s.bottom], video: [r.left, r.top, r.right, r.bottom] }; }""")
    art = lambda side: page.evaluate("""(side) => { const n = Number(document.getElementById(side).getAttribute('aria-label').split(' ')[1]);
        const a = BOOK.pages[n - 1].hot.find(h => h.view).art, p = document.getElementById(side).getBoundingClientRect();
        return [p.left + a.x * p.width, p.top + a.y * p.height, p.left + (a.x + a.w) * p.width, p.top + (a.y + a.h) * p.height]; }""", side)
    near = lambda a, b: all(abs(x - y) <= 2 for x, y in zip(a, b))
    seek = lambda t: page.evaluate("t => { document.querySelector('#book .screen video').currentTime = t; }", t)
    check(page.locator("#left .hot").count() == 1, "trang tranh chỉ có một ô phim")
    page.locator("#left .hot").click()
    page.wait_for_timeout(3200)
    state = film()
    check(bool(state) and state["w"] > 0 and state["src"].startswith("videos/bai001a.mp4?v=") and 1 < state["t"] < 6 and not state["controls"] and page.is_hidden("#sheet"), f"bấm tranh thì phim chạy ngay trong trang ({state})")
    check(bool(state) and near(state["box"], art("left")), f"khung phim trùng khít bức tranh ({state and state['box']} / {art('left')})")
    box, video = state["box"], state["video"]
    check(video[1] < box[1] - 10 and video[3] > box[3] + 10, "dải chữ trên dưới của phim nằm ngoài khung tranh")
    check("Grandpa" in state["cue"], f"câu thoại hiện thành phụ đề ({state['cue']})")
    page.screenshot(path=str(shots / "7-phim.png"))
    middle = ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
    page.mouse.click(*middle)
    page.wait_for_timeout(500)
    state = film()
    check(state["paused"] and state["state"] == "paused" and where(page) == "Pages 14–15 of 36", "chạm vào hình thì dừng, không lật trang")
    page.screenshot(path=str(shots / "7b-phim-dung.png"))
    page.mouse.click(*middle)
    page.wait_for_timeout(500)
    check(not film()["paused"], "chạm lần nữa thì chạy tiếp")
    cues = page.evaluate("() => BOOK.captions.bai001a")
    seek(cues[2][0] + 0.5)
    page.wait_for_timeout(900)
    check("Guess the meaning" in film()["cue"], f"lúc đếm ngược có lời mời đoán ({film()['cue']})")
    page.screenshot(path=str(shots / "7c-phim-doan.png"))
    page.mouse.click(*middle)
    for share, name in ((-1.6, "7d-chuyen-canh"), (-0.3, "7e-sang-canh")):
        seek(cues[4][0] - 2.0 + (share + 1.9 if share < -1 else 2.2))
        page.wait_for_timeout(700)
        page.screenshot(path=str(shots / f"{name}.png"))
    seek(film()["long"] - 0.4)
    page.mouse.click(*middle)
    page.wait_for_timeout(1500)
    check(film()["state"] == "ended", f"hết phim thì hiện nút xem lại ({film()['state']})")
    page.screenshot(path=str(shots / "7f-het-phim.png"))
    low = page.evaluate("() => { const n = document.querySelector('#book .screen'); return (n.querySelector('.knob').getBoundingClientRect().top - n.getBoundingClientRect().top) / n.getBoundingClientRect().height; }")
    check(low > 0.7, f"nút xem lại nằm thấp, không đè chữ của thẻ khép ({low:.2f})")
    page.locator("#book .screen video").evaluate("v => v.dataset.mark = '1'")
    page.set_viewport_size({"width": 1300, "height": 820})
    page.wait_for_timeout(700)
    state = film()
    check(bool(state) and state["same"] and near(state["box"], art("left")), "đổi cỡ cửa sổ thì phim vẫn nằm đúng bức tranh")
    page.set_viewport_size({"width": 1440, "height": 860})
    page.wait_for_timeout(700)
    page.keyboard.press("Escape")
    check(not film() and where(page) == "Pages 14–15 of 36", "Esc tắt phim, vẫn ở trang cũ")
    page.locator("#left .hot").click()
    page.wait_for_timeout(600)
    page.locator("#right .hot").click()
    page.wait_for_timeout(2200)
    big = page.evaluate("""() => { const s = document.querySelector('#sheet'), v = s.querySelector('video'); if (!v) return null; const r = v.getBoundingClientRect();
        return { films: document.querySelectorAll('video').length, cinema: s.classList.contains('cinema'), shown: !s.hidden, controls: v.controls, t: v.currentTime, src: v.getAttribute('src'), left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }""")
    check(bool(big) and big["shown"] and big["cinema"] and big["controls"] and big["t"] > 0.5 and big["films"] == 1, f"nút Play film cạnh mã QR mở hộp phim, phim trong tranh tắt ({big})")
    check(bool(big) and big["right"] - big["left"] > 900 and abs((big["left"] + big["right"]) / 2 - 720) < 4 and abs((big["top"] + big["bottom"]) / 2 - 430) < 60 and big["top"] > 0 and big["bottom"] < 860, "hộp phim to, nằm giữa màn hình")
    page.screenshot(path=str(shots / "7g-hop-phim.png"))
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    check(page.is_hidden("#sheet") and page.evaluate("() => !document.querySelector('video')"), "Esc đóng hộp, phim tắt hẳn")
    page.locator("#left .hot").click()
    page.wait_for_timeout(600)
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(1300)
    check(not film() and page.evaluate("() => !document.querySelector('video')"), "lật trang thì phim tắt")
    page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(1300)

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
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(1300)
    page.locator("#right .hot").tap()
    page.wait_for_timeout(2600)
    got = page.evaluate("() => { const n = document.querySelector('#book .screen'); if (!n) return null; const r = n.getBoundingClientRect(); return { t: n.querySelector('video').currentTime, left: r.left, right: r.right, width: r.width }; }")
    check(bool(got) and got["t"] > 0.5 and got["left"] >= 0 and got["right"] <= 390 and got["width"] > 290 and where(page) == "Page 14 of 36" and page.is_hidden("#sheet"), f"điện thoại: chạm tranh là phim chạy trong tranh ({got})")
    page.screenshot(path=str(shots / "26-dien-thoai-phim.png"))
    page.locator(".screen .shut").tap()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(1300)
    page.locator("#right .hot").tap()
    page.wait_for_timeout(1800)
    got = page.evaluate("() => { const v = document.querySelector('#sheet video'); if (!v) return null; const r = v.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }")
    check(bool(got) and got["left"] >= 0 and got["right"] <= 390 and got["right"] - got["left"] > 320 and 150 < (got["top"] + got["bottom"]) / 2 < 630, f"điện thoại: hộp phim rộng gần hết màn, ở giữa ({got})")
    page.screenshot(path=str(shots / "26b-dien-thoai-hop.png"))
    page.locator("#sheet-close").tap()
    page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(1300)
    page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(1300)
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
    jump(15)
    page.locator("#reading .qr .go").click()
    page.wait_for_timeout(900)
    check(page.is_visible("#sheet.cinema video"), "đọc chữ lớn: nút Play film cạnh mã QR mở hộp phim")
    page.keyboard.press("Escape")
    jump(14)
    check(page.locator("#reading .go", has_text="Play film").count() == 1, "đọc chữ lớn: trang tranh có một nút phim")
    page.locator("#reading .go", has_text="Play film").click()
    page.wait_for_timeout(2600)
    got = page.evaluate("""() => { const n = document.querySelector('#reading .screen'); if (!n) return null; const r = n.getBoundingClientRect();
        return { t: n.querySelector('video').currentTime, left: r.left, right: r.right, shape: r.width / r.height, hid: n.closest('figure').querySelector('img').getBoundingClientRect().height }; }""")
    check(bool(got) and got["t"] > 0.5 and got["left"] >= 0 and got["right"] <= 390 and abs(got["shape"] - 1280 / 536) < 0.08 and got["hid"] == 0 and page.is_hidden("#sheet"), f"đọc chữ lớn: phim chạy đúng chỗ bức tranh ({got})")
    page.screenshot(path=str(shots / "25-doc-dang-chieu.png"))
    check(page.locator("#reading figure.top .go").is_hidden(), "đang chiếu trong tranh thì nút Play film của tranh ẩn đi")
    page.locator("#reading .shut").click()
    page.wait_for_timeout(300)
    check(page.evaluate("() => !document.querySelector('video') && document.querySelector('#reading figure.top img').getBoundingClientRect().height > 50"), "tắt phim thì hình trở lại")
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
    # điện thoại bật "trang web cho máy tính": trang dàn rộng 980 trên màn 412
    far = browser.new_context(viewport={"width": 980, "height": 2100}, screen={"width": 412, "height": 915}, is_mobile=True, has_touch=True).new_page()
    far.on("pageerror", lambda e: errors.append(str(e)))
    far.goto((book / "xem.html").as_uri() + "#page-14", wait_until="networkidle")
    far.wait_for_timeout(1500)
    size = lambda sel: far.evaluate("(s) => { const n = document.querySelector(s); const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }", sel)
    bar, button, foot, sheet = size(".bar"), size("#quiz-open"), size(".app > .foot"), size("#right")
    check(button[3] - button[1] > 80 and bar[2] <= 981 and size("#read-open")[2] <= 981 and size("#sound")[2] <= 981, f"màn thu nhỏ: nút trên đủ to, không tràn ({button[3] - button[1]:.0f})")
    check(foot[3] <= 2101 and size("#next")[2] <= 981 and sheet[2] <= 981 and sheet[2] - sheet[0] > 900, f"màn thu nhỏ: trang chiếm hết bề ngang, thanh dưới vừa màn ({sheet})")
    far.screenshot(path=str(shots / "27-thu-nho-trang.png"))
    far.locator("#right .hot").first.tap()
    far.wait_for_timeout(1800)
    box, shut = size(".screen"), size(".screen .shut")
    check(box[0] >= -1 and box[2] <= 981 and box[2] - box[0] > 700 and shut[2] - shut[0] > 55, f"màn thu nhỏ: phim phủ bức tranh, nút tắt đủ to ({box} {shut})")
    far.screenshot(path=str(shots / "28-thu-nho-phim.png"))
    far.locator(".screen .shut").tap()
    far.locator("#read-open").tap()
    far.wait_for_timeout(900)
    text = far.evaluate("() => { const n = document.querySelector('#reading figcaption'); return [n.getBoundingClientRect().height, document.querySelector('#reading').scrollWidth, document.querySelector('#reading').clientWidth, document.querySelector('#reading').getBoundingClientRect().right]; }")
    check(text[0] > 40 and text[1] <= text[2] + 1 and text[3] <= 981, f"màn thu nhỏ: đọc chữ lớn thật sự lớn, không cuộn ngang ({text})")
    far.screenshot(path=str(shots / "29-thu-nho-doc.png"))
    far.locator("#quiz-open").tap()
    far.wait_for_timeout(900)
    panel = size("#sheet .panel")
    check(panel[0] >= -1 and panel[2] <= 981 and panel[3] <= 2101, f"màn thu nhỏ: quiz vừa màn ({panel})")
    far.screenshot(path=str(shots / "30-thu-nho-quiz.png"))

    browser.close()

sys.exit(1 if problems else 0)
