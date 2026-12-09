"""Chụp trang sách lật HSK (chạy trên server có Playwright, ví dụ mcr.microsoft.com/playwright/python):

    python3 render.py <thư mục dựng bởi build-book.ts>

book.html tự xếp trang (paginate.js). Ở đây chờ xếp xong, chụp từng trang thành pages/NN.jpg (bản đọc online, lớp .online),
ghi book.json (vùng bấm theo tỉ lệ trang, cùng khuôn với sách English Idioms), read.json (chữ từng trang cho chế độ chữ lớn)
và book.pdf (bản in). Phông chưa tải được, ảnh hỏng hay trang tràn chữ thì thoát với mã lỗi.
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

MM = 96 / 25.4
BLEED, TRIM_W, TRIM_H = 3 * MM, 190.5 * MM, 235 * MM

PROBE = """(fonts) => {
  const missing = fonts
    .filter(f => ![...document.fonts].some(x => x.family.replace(/["']/g,'') === f && x.status === 'loaded'));
  const broken = [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src'));
  const pages = [...document.querySelectorAll('.page')].map(page => {
    const box = page.getBoundingClientRect();
    const rect = (e) => { const q = e.getBoundingClientRect(); return { x: q.left - box.left, y: q.top - box.top, w: q.width, h: q.height }; };
    return {
      n: +page.dataset.page, x: box.left + scrollX, y: box.top + scrollY,
      hot: [...page.querySelectorAll('[data-link],[data-audio],[data-video]')].filter(el => el.getBoundingClientRect().width > 0)
        .map(el => ({ link: el.dataset.link || null, audio: el.dataset.audio || null, video: el.dataset.video || null, tile: el.classList.contains('qr'), ...rect(el) })),
      write: [...page.querySelectorAll('[data-write]')].map(el => {
        const r = rect(el), first = el.querySelector(':scope > i');
        // dòng kẻ: cao bằng một <i>; số dòng = chiều cao / một dòng
        const pitch = first ? first.getBoundingClientRect().height : r.h;
        const lines = Math.max(1, Math.floor(r.h / pitch + 0.05));
        return { key: el.dataset.write, lines, ...r, h: lines * pitch };
      }),
    };
  });
  return { missing, broken, pages, over: window.__over, read: window.__read };
}"""


def clamp(v):
    return round(min(1.0, max(0.0, v)), 4)


def fractions(r):
    """Hình chữ nhật trên trang in thành tỉ lệ của trang đã xén."""
    return {"x": clamp((r["x"] - BLEED) / TRIM_W), "y": clamp((r["y"] - BLEED) / TRIM_H),
            "w": clamp(min(r["w"], TRIM_W) / TRIM_W),
            "h": clamp((min(r["y"] + r["h"], BLEED + TRIM_H) - max(r["y"], BLEED)) / TRIM_H)}


def spot(h):
    """Một vùng bấm trên ảnh trang: phim (video), nút Nghe (audio), ô mở liên kết (QR là `tile`, bản in có mã, bản online là nút)."""
    out = {"video": h.get("video"), "quiz": False, **fractions(h)}
    if h.get("audio"):
        out["audio"] = h["audio"]
    elif h["link"] and not h.get("video"):
        out["link"] = h["link"]
        if h["tile"]:
            out["tile"] = True
    return out


def main(folder):
    base = Path(folder).resolve()
    fonts = json.loads((base / "fonts.json").read_text())
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 760, "height": 940}, device_scale_factor=2)
        page.goto((base / "book.html").as_uri(), wait_until="networkidle")
        page.wait_for_function("window.__paginated === true", timeout=120000)
        page.evaluate("async () => { await document.fonts.ready; }")
        page.pdf(path=str(base / "book.pdf"), prefer_css_page_size=True, print_background=True)
        page.evaluate("() => document.documentElement.classList.add('online')")
        info = page.evaluate(PROBE, fonts)
        (base / "pages").mkdir(exist_ok=True)
        for s in info["pages"]:
            page.screenshot(path=str(base / "pages" / f"{s['n']:02d}.jpg"), type="jpeg", quality=86, full_page=True,
                            clip={"x": s["x"] + BLEED, "y": s["y"] + BLEED, "width": TRIM_W, "height": TRIM_H})
        browser.close()
    out = [{"n": s["n"], "hot": [spot(h) for h in s["hot"]],
            "write": [{"key": w["key"], "lines": w["lines"], **fractions(w)} for w in s["write"]]} for s in info["pages"]]
    (base / "book.json").write_text(json.dumps({"width": 1440, "height": 1776, "pages": out}))
    (base / "read.json").write_text(json.dumps(info["read"], ensure_ascii=False))
    over, missing, broken = info["over"], info["missing"], info["broken"]
    print(f"{len(out)} trang; tràn chữ: {over or 'không'}; phông thiếu: {missing or 'không'}; ảnh hỏng: {broken or 'không'}")
    sys.exit(1 if over or missing or broken else 0)


if __name__ == "__main__":
    main(sys.argv[1])
