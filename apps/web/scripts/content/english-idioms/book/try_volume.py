"""Chạy thử sách lật của một Book (nhiều bài) trong Chromium (trên server có Playwright):
làm bài ngay trên trang, sổ câu sai, quiz đúng bài, nút luyện lại ở trang kết, màn điện thoại.

    python3 try_volume.py <thư mục sách lật> <thư mục ảnh chụp>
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

    def open_book(context, number, errors):
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.goto((book / "xem.html").as_uri() + f"#page-{number}", wait_until="networkidle")
        page.wait_for_timeout(900)
        return page

    errors = []
    desk = browser.new_context(viewport={"width": 1440, "height": 900})
    first = open_book(desk, 1, errors)
    pages = first.evaluate("() => ({ total: BOOK.pages.length, review: BOOK.review, writes: BOOK.pages.map((p) => (p.write ?? []).map((w) => w.key)) })")
    where = lambda key: next(i + 1 for i, keys in enumerate(pages["writes"]) if key in keys)
    judged, filled, second = where("l601.t1"), where("l601.f1"), where("l602.q1")
    answer = first.evaluate("() => BOOK.sets['601'].quiz.judgements.map((j) => j.correct)")
    first.close()

    page = open_book(desk, judged, errors)
    button = page.locator(".check-answers:visible")
    check(button.count() >= 1, f"trang {judged} có nút chấm bài")
    page.locator('.pen[data-key="l601.t1"]:visible').first.fill("right" if answer[0] else "wrong")
    page.locator('.pen[data-key="l601.t2"]:visible').first.fill("wrong" if answer[1] else "right")
    page.screenshot(path=str(shots / "1-go-tren-trang.png"))
    page.evaluate("(n) => [...document.querySelectorAll('.check-answers')].find((b) => b.parentElement.querySelector('.pen[data-key=\"l601.t1\"]')).click()", judged)
    page.wait_for_timeout(300)
    check(page.locator("#sheet-title").inner_text() == "Your answers", "bấm chấm thì mở bảng kết quả")
    check(page.locator("#sheet-body .score").inner_text() == "1 / 2", "chấm đúng một, sai một; ô trống không tính")
    check(page.locator('.pen[data-key="l601.t1"][data-mark="right"]').count() >= 1 and page.locator('.pen[data-key="l601.t2"][data-mark="wrong"]').count() >= 1, "ô đúng, ô sai được đánh dấu trên trang")
    page.screenshot(path=str(shots / "2-bang-ket-qua.png"))
    page.locator("#sheet-body button", has_text="Practice my mistakes (1)").click()
    check(page.locator("#sheet-title").inner_text() == "Your mistakes", "mở được vòng luyện câu sai")
    page.locator("#sheet-body .opt", has_text="Right" if answer[1] else "Wrong").first.click()
    page.locator("#sheet-body button", has_text="See my score").click()
    check(page.locator("#sheet-body .score").inner_text() == "1 / 1", "làm đúng câu sai thì được điểm")
    check(page.evaluate("() => localStorage.getItem('idioms-wrong')") == "[]", "câu đã làm đúng ra khỏi sổ")
    page.close()

    page = open_book(desk, second, errors)
    page.locator("#quiz-open").click()
    check(page.locator("#sheet-title").inner_text() == "Lesson 2 practice", "nút quiz ở thanh dưới mở đúng bài đang đọc")
    page.close()

    page = open_book(desk, filled, errors)
    page.locator('.pen[data-key="l601.f1"]:visible').first.fill("zzz")
    page.evaluate("() => [...document.querySelectorAll('.check-answers')].find((b) => b.parentElement.querySelector('.pen[data-key=\"l601.f1\"]')).click()")
    page.close()
    page = open_book(desk, pages["review"], errors)
    again = page.locator(".practise-missed:visible")
    check(again.count() == 1, f"trang kết ({pages['review']}) có nút luyện lại câu sai")
    page.screenshot(path=str(shots / "3-trang-ket.png"))
    page.close()
    desk.close()

    phone = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = open_book(phone, judged, errors)
    if not page.locator("#reading").is_visible():
        page.evaluate("() => localStorage.setItem('idioms-read', 'on')")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(900)
    check(page.locator("article button", has_text="Check my answers").count() == 1, "chế độ chữ lớn trên điện thoại cũng có nút chấm bài")
    page.locator('article [data-write="l601.t1"] .pen').fill("right" if answer[0] else "wrong")
    page.locator("article button", has_text="Check my answers").click()
    check(page.locator("#sheet-body .score").inner_text() == "1 / 1", "chấm được ở chế độ chữ lớn")
    page.screenshot(path=str(shots / "4-dien-thoai.png"))
    page.close()

    check(not errors, f"không có lỗi trong trang: {errors[:5]}")
    browser.close()

print(f"{len(problems)} chỗ hỏng")
sys.exit(1 if problems else 0)
