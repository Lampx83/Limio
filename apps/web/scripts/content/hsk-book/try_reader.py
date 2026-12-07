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
        page.wait_for_timeout(900)
        return page

    desk = browser.new_context(viewport={"width": 1440, "height": 900})
    page = open_book(desk, 1)
    page.screenshot(path=str(shots / "1-bia.png"))
    where = page.locator("#where").inner_text()
    check(where == "Bìa", f"mở ở trang bìa ({where!r})")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(900)
    after = page.locator("#where").inner_text()
    check(after != where, f"phím mũi tên lật trang ({where!r} → {after!r})")
    page.screenshot(path=str(shots / "2-lat-trang.png"))
    page.close()

    page = open_book(desk, 17)
    check(page.locator("#quiz-open").is_hidden(), "nút Quiz của sách Idioms đã ẩn")
    page.screenshot(path=str(shots / "3-hoi-thoai.png"))
    page.locator("#read-open").click()
    page.wait_for_timeout(600)
    check(page.locator("#reading").is_visible(), "bật chữ lớn thì hiện bản đọc")
    check("阮梅" in page.locator("#reading").inner_text() or "你好" in page.locator("#reading").inner_text(), "bản chữ lớn có chữ Hán của trang")
    page.screenshot(path=str(shots / "4-chu-lon.png"))
    page.close()
    desk.close()

    phone = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = open_book(phone, 17)
    page.screenshot(path=str(shots / "5-dien-thoai.png"))
    page.close()
    phone.close()

    check(not errors, f"không có lỗi trong trang: {errors[:5]}")
    browser.close()

print(f"{len(problems)} chỗ hỏng")
sys.exit(1 if problems else 0)
