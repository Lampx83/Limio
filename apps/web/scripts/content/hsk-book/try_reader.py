"""Bấm thử sách lật HSK đã ráp (chạy trên server có Playwright): mở, lật trang, đổi chữ lớn, điện thoại; báo lỗi JS.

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
    browser = p.chromium.launch()
    errors = []

    def open_book(context, n):
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.goto((book / "xem.html").as_uri() + f"#page-{n}", wait_until="networkidle")
        page.wait_for_timeout(2200)
        return page

    desk = browser.new_context(viewport={"width": 1440, "height": 900})
    page = open_book(desk, 1)
    pages = page.evaluate("() => BOOK.pages.map((p) => ({ hot: p.hot, write: p.write ?? [] }))")
    first = lambda test: next((i + 1 for i, p in enumerate(pages) if test(p)), 1)
    P_EAR = first(lambda p: any(h.get("audio") for h in p["hot"]))
    P_FILM = first(lambda p: any(h.get("video") for h in p["hot"]))
    P_WRITE = first(lambda p: bool(p["write"]))
    page.screenshot(path=str(shots / "1-bia.png"))
    where = page.locator("#where").inner_text()
    check(where == "Bìa", f"mở ở trang bìa ({where!r})")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(2200)
    after = page.locator("#where").inner_text()
    check(after != where, f"phím mũi tên lật trang ({where!r} → {after!r})")
    page.screenshot(path=str(shots / "2-lat-trang.png"))
    page.close()

    page = open_book(desk, P_EAR)
    check(page.locator("#quiz-open").is_hidden(), "nút Quiz của sách Idioms đã ẩn")
    page.screenshot(path=str(shots / "3-hoi-thoai.png"))
    page.locator("#read-open").click()
    page.wait_for_timeout(600)
    check(page.locator("#reading").is_visible(), "bật chữ lớn thì hiện bản đọc")
    check(bool(__import__("re").search(r"[\u4e00-\u9fff]", page.locator("#reading").inner_text())), "bản chữ lớn có chữ Hán của trang")
    page.screenshot(path=str(shots / "4-chu-lon.png"))
    page.close()
    # nút Nghe: clic thật vào vùng «Nghe» thì máy đọc tạo Audio đúng tệp audio/<khoá>.mp4; ô viết ở trang ôn gõ được và còn sau khi tải lại
    fresh = browser.new_context(viewport={"width": 1440, "height": 900})      # chữ lớn ở lượt trước được nhớ trong localStorage: dùng ngữ cảnh mới
    ears_page = fresh.new_page()
    ears_page.add_init_script("window.__audio = []; const A = window.Audio; window.Audio = function (s) { window.__audio.push(s); return new A(s); };")
    ears_page.goto((book / "xem.html").as_uri() + f"#page-{P_EAR}", wait_until="networkidle")
    ears_page.wait_for_timeout(2200)
    ears = ears_page.locator('button.hot[title="Nghe"]')
    check(ears.count() >= 3, f"trang từ vựng có nút Nghe ({ears.count()})")
    if ears.count():
        box = ears_page.evaluate("() => { const r = document.querySelector('button.hot[title=\"Nghe\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
        ears_page.mouse.click(box[0], box[1])
        ears_page.wait_for_timeout(800)
        played = ears_page.evaluate("() => window.__audio")
        check(len(played) == 1 and played[0].startswith("audio/hskaudio-") and ".mp4" in played[0], f"bấm Nghe phát đúng tệp tiếng đọc ({played})")
    ears_page.close()
    # phim trong sách: trang bài khoá 1 có vùng phim; bấm vào thì mở khung chiếu với tệp videos/<mã>.mp4
    film_page = fresh.new_page()
    film_page.goto((book / "xem.html").as_uri() + f"#page-{P_FILM}", wait_until="networkidle")
    film_page.wait_for_timeout(2200)
    n_films = film_page.evaluate("() => BOOK.pages.flatMap((p) => p.hot).filter((h) => h.video).length")
    check(n_films >= 1, f"sách có vùng bấm phim ({n_films})")
    if n_films:
        film_page.evaluate("() => { const h = [...document.querySelectorAll('button.hot')].find((b) => !b.title || b.title.startsWith('Play')); if (h) h.click(); }")
        film_page.wait_for_timeout(1500)
        src = film_page.evaluate("() => document.querySelector('video')?.getAttribute('src') ?? ''")
        check(src.startswith("videos/hsk1q1l") and src.split("?")[0].endswith(".mp4"), f"bấm phim mở đúng tệp ({src!r})")
    film_page.close()
    page = open_book(fresh, P_WRITE)
    boxes = page.locator(".side textarea")
    check(boxes.count() >= 5, f"trang ôn có ô viết ({boxes.count()})")
    if boxes.count():
        boxes.first.fill("giáo viên")
        page.wait_for_timeout(500)
        page.screenshot(path=str(shots / "6-trang-on.png"))
        page.close()
        page = open_book(fresh, P_WRITE)
        check(page.locator(".side textarea").first.input_value() == "giáo viên", "chữ đã viết còn sau khi tải lại trang")
    check(page.evaluate("() => { const a = document.getElementById('pdf'); return !!a && a.getAttribute('download').startsWith('HSK-') }"), "nút PDF có tên tệp HSK")
    page.close()
    fresh.close()
    desk.close()

    phone = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = open_book(phone, P_EAR)
    page.screenshot(path=str(shots / "5-dien-thoai.png"))
    page.close()
    phone.close()

    check(not errors, f"không có lỗi trong trang: {errors[:5]}")
    browser.close()

print(f"{len(problems)} chỗ hỏng")
sys.exit(1 if problems else 0)
