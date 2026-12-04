"""In sách mẫu (chạy trên server có Playwright, ví dụ trong image vidgen-render):

    python3 render.py <thư mục dựng bởi build-book.ts>

Ra book.pdf (khổ có tràn lề 3 mm), pages/NN.jpg (đúng khổ xén, cho sách lật) và book.json (vùng bấm theo tỉ lệ trang).
Phông chưa tải được hay trang nào tràn chữ thì dừng với mã lỗi.
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

MM = 96 / 25.4
BLEED, TRIM_W, TRIM_H = 3 * MM, 190.5 * MM, 235 * MM

PROBE = """() => {
  const missing = ['Libre Caslon Display','Libre Caslon Text','Source Sans 3']
    .filter(f => ![...document.fonts].some(x => x.family.replace(/["']/g,'') === f && x.status === 'loaded'));
  const broken = [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src'));
  const pages = [...document.querySelectorAll('.page')].map(page => {
    const box = page.getBoundingClientRect();
    const body = page.querySelector('.body');
    return {
      n: +page.dataset.page, x: box.left + scrollX, y: box.top + scrollY,
      over: body ? body.scrollHeight - body.clientHeight : 0,
      hot: [...page.querySelectorAll('[data-video],[data-quiz]')].map(el => {
        const r = el.getBoundingClientRect();
        const rect = (e) => { const q = e.getBoundingClientRect(); return { x: q.left - box.left, y: q.top - box.top, w: q.width, h: q.height }; };
        const view = el.dataset.view ? el.dataset.view.split(' ').map(Number) : null;
        return { video: el.dataset.video || null, quiz: !!el.dataset.quiz, view, art: view ? rect(el.querySelector(':scope > img')) : null, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      }),
    };
  });
  return { missing, broken, pages };
}"""


def clamp(v):
    return round(min(1.0, max(0.0, v)), 4)


def fractions(r):
    """Hình chữ nhật trên trang in thành tỉ lệ của trang đã xén."""
    return {"x": clamp((r["x"] - BLEED) / TRIM_W), "y": clamp((r["y"] - BLEED) / TRIM_H),
            "w": clamp(min(r["w"], TRIM_W) / TRIM_W),
            "h": clamp((min(r["y"] + r["h"], BLEED + TRIM_H) - max(r["y"], BLEED)) / TRIM_H)}


def main(folder):
    base = Path(folder).resolve()
    (base / "pages").mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 760, "height": 940}, device_scale_factor=2)
        page.goto((base / "book.html").as_uri(), wait_until="networkidle")
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load())); await document.fonts.ready; }")
        info = page.evaluate(PROBE)
        out = []
        for s in info["pages"]:
            page.screenshot(path=str(base / "pages" / f"{s['n']:02d}.jpg"), type="jpeg", quality=86, full_page=True,
                            clip={"x": s["x"] + BLEED, "y": s["y"] + BLEED, "width": TRIM_W, "height": TRIM_H})
            out.append({"n": s["n"], "hot": [
                {"video": h["video"], "quiz": h["quiz"], **fractions(h),
                 **({"view": h["view"], "art": fractions(h["art"])} if h["view"] else {})}
                for h in s["hot"]]})
        page.pdf(path=str(base / "book.pdf"), prefer_css_page_size=True, print_background=True)
        browser.close()
    (base / "book.json").write_text(json.dumps({"width": 1440, "height": 1776, "pages": out}))
    over = [(s["n"], s["over"]) for s in info["pages"] if s["over"] > 1]
    print(f"{len(out)} trang; tràn chữ: {over or 'không'}; phông thiếu: {info['missing'] or 'không'}; ảnh hỏng: {info['broken'] or 'không'}")
    sys.exit(1 if over or info["missing"] or info["broken"] else 0)


if __name__ == "__main__":
    main(sys.argv[1])
