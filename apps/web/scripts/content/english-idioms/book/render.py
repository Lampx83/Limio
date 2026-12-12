"""In sách mẫu (chạy trên server có Playwright, ví dụ trong image vidgen-render):

    python3 render.py <thư mục dựng bởi build-book.ts>          # bản đọc online cho sách lật (mặc định)
    python3 render.py <thư mục dựng bởi build-book.ts> --pdf    # chỉ bản in: book.pdf, print-pages/, khi có người yêu cầu

Hai bản từ một tệp: bản đọc online (lớp .online: nút vuông thay mã) ra pages/NN.jpg cho sách lật và book.json (vùng bấm, chỗ gõ chữ
theo tỉ lệ trang); bản in (còn mã QR) ra book.pdf, print-pages/NN.jpg để check.py giải mã thử. PDF chỉ sinh khi được yêu cầu
(thầy dặn 08/12/2026): mỗi lần dựng tự động mà in PDF thì tốn ~250 MB và vài phút cho một tệp không ai dùng.
Lượt nào cũng đo cả hai bản và ghi qr.json, nên trang in tràn chữ vẫn bị bắt ngay cả khi không in PDF.
Phông chưa tải được hay trang nào tràn chữ thì dừng với mã lỗi.
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

MM = 96 / 25.4
BLEED, TRIM_W, TRIM_H = 3 * MM, 190.5 * MM, 235 * MM

FONTS = ['Libre Caslon Display', 'Libre Caslon Text', 'Source Sans 3']  # sách khác khai phông của mình ở fonts.json cạnh book.html

PROBE = """(fonts) => {
  const missing = fonts
    .filter(f => ![...document.fonts].some(x => x.family.replace(/["']/g,'') === f && x.status === 'loaded'));
  const broken = [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src'));
  const pages = [...document.querySelectorAll('.page')].map(page => {
    const box = page.getBoundingClientRect();
    const body = page.querySelector('.body');
    const rect = (e) => { const q = e.getBoundingClientRect(); return { x: q.left - box.left, y: q.top - box.top, w: q.width, h: q.height }; };
    return {
      n: +page.dataset.page, x: box.left + scrollX, y: box.top + scrollY,
      over: body ? body.scrollHeight - body.clientHeight : 0,
      hot: [...page.querySelectorAll('[data-video],[data-quiz],[data-link],[data-audio]')].filter(el => el.getBoundingClientRect().width > 0).map(el => {
        return { audio: el.dataset.audio || null, video: el.dataset.video || null, quiz: el.dataset.quiz ? (el.dataset.quiz === '1' ? true : el.dataset.quiz) : false, link: el.dataset.link || null, tile: el.classList.contains('qr'), art: el.hasAttribute('data-onpage') ? rect(el.querySelector(':scope > img')) : null, ...rect(el) };
      }),
      write: [...page.querySelectorAll('[data-write]')].map(el => {
        const r = rect(el), first = el.querySelector(':scope > i');
        // dòng kẻ: cao bằng một <i>; ô trống kẻ bằng nền: 8,45 mm một dòng; chỗ điền một từ: cả ô là một dòng
        const pitch = first ? first.getBoundingClientRect().height : el.tagName === 'U' ? r.h : 8.45 * 96 / 25.4;
        const lines = Math.max(1, Math.floor(r.h / pitch + 0.05));
        return { key: el.dataset.write, lines, ...r, h: lines * pitch };
      }),
      speak: [...page.querySelectorAll('[data-speak]')].filter(el => el.getBoundingClientRect().width > 0).map(el => ({ key: el.dataset.speak, ...rect(el) })),
      live: [...page.querySelectorAll('[data-live]')].filter(el => el.getBoundingClientRect().width > 0).map(el => ({ id: el.dataset.live, ...rect(el) })),
      match: [...page.querySelectorAll('[data-match]')].filter(el => el.getBoundingClientRect().width > 0).map(el => ({
        key: el.dataset.match,
        rows: [...el.querySelectorAll('.match-row')].map(row => { const [l, r] = [...row.querySelectorAll(':scope > i')].map(rect); return { l, r }; }),
      })),
      drift: [...page.querySelectorAll('[data-drift]')].filter(el => el.getBoundingClientRect().width > 0).map(rect),
      codes: [...page.querySelectorAll('.qr-code')].filter(el => el.getBoundingClientRect().width > 0).map(rect),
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


def shoot(page, pages, folder):
    folder.mkdir(exist_ok=True)
    for s in pages:
        page.screenshot(path=str(folder / f"{s['n']:02d}.jpg"), type="jpeg", quality=86, full_page=True,
                        clip={"x": s["x"] + BLEED, "y": s["y"] + BLEED, "width": TRIM_W, "height": TRIM_H})


def spot(h):
    """Một vùng bấm trên ảnh trang của sách lật."""
    out = {"video": h["video"], "quiz": h["quiz"], **fractions(h)}
    if h.get("audio"):
        out["audio"] = h["audio"]
    if h["link"] and not h["video"] and not h["quiz"] and not h.get("audio"):
        out["link"] = h["link"]
    if h["tile"]:
        out["tile"] = True
    if h["art"]:
        out["art"] = fractions(h["art"])
    return out


# Bản in nói «book», bản online nói «course» (thầy 09/12/2026: «trên sách in thì thay course bằng book»). Đổi chữ trong DOM rồi trả lại
# trước khi đo bản online. Giữ nguyên thành ngữ có chữ «course»: of course, in due course, par for the course, matter of course.
PRINT_WORDS = r"""(back) => {
  window.__swapped = window.__swapped || [];
  if (back) { for (const [node, text] of window.__swapped) node.nodeValue = text; window.__swapped = []; return 0; }
  const keep = /(?:\bof|\bdue|\bfor the|\bmatter of) $/i;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const text = node.nodeValue;
    if (!/course/i.test(text)) continue;
    const next = text.replace(/\b(course|Course)\b/g, (word, _w, at) => (keep.test(text.slice(0, at)) ? word : word === "Course" ? "Book" : "book"));
    if (next !== text) { window.__swapped.push([node, text]); node.nodeValue = next; }
  }
  return window.__swapped.length;
}"""


def main(folder, pdf=False):
    base = Path(folder).resolve()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 760, "height": 940}, device_scale_factor=2)
        page.goto((base / "book.html").as_uri(), wait_until="networkidle")
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load())); await document.fonts.ready; }")
        fonts = json.loads((base / 'fonts.json').read_text()) if (base / 'fonts.json').exists() else FONTS
        page.evaluate(PRINT_WORDS, False)
        printed = page.evaluate(PROBE, fonts)
        if pdf:
            shoot(page, printed["pages"], base / "print-pages")
            page.pdf(path=str(base / "book.pdf"), prefer_css_page_size=True, print_background=True)
        page.evaluate(PRINT_WORDS, True)
        page.evaluate("() => document.documentElement.classList.add('online')")
        online = page.evaluate(PROBE, fonts)
        if not pdf:
            shoot(page, online["pages"], base / "pages")
        browser.close()
    out = [{"n": s["n"], "hot": [spot(h) for h in s["hot"]],
            "write": [{"key": w["key"], "lines": w["lines"], **fractions(w)} for w in s["write"]]} for s in online["pages"]]
    # chân dung sống: ảnh vòm có clip live-<id>.mp4 cắt khớp (live_faces.py) thì sách lật cho nhân vật cử động
    for page, s in zip(out, online["pages"]):
        live = [{"id": l["id"], **fractions(l)} for l in s["live"] if (base / "assets" / f"live-{l['id']}.mp4").exists()]
        if live:
            page["live"] = live
        if s.get("speak"):                                           # luyện nói «Say it with Rosie»: cả hàng là nút micro (reader.js)
            page["speak"] = [{"key": k["key"], **fractions(k)} for k in s["speak"]]
        if s.get("match"):                                           # «Guess first»: nối thành ngữ với nghĩa, tâm từng vòng tròn (reader.js)
            page["match"] = [{"key": m["key"], "rows": [{side: {"x": clamp((r[side]["x"] + r[side]["w"] / 2 - BLEED) / TRIM_W),
                                                               "y": clamp((r[side]["y"] + r[side]["h"] / 2 - BLEED) / TRIM_H)} for side in ("l", "r")}
                                                       for r in m["rows"]]} for m in s["match"]]
        if s["drift"]:                                               # tranh mở đầu Lesson: rê chuột thì tranh trôi chậm (reader.js)
            page["drift"] = [fractions(d) for d in s["drift"]]
    if not pdf:
        (base / "book.json").write_text(json.dumps({"width": 1440, "height": 1776, "pages": out}))
    (base / "qr.json").write_text(json.dumps({s["n"]: [fractions(c) for c in s["codes"]] for s in printed["pages"] if s["codes"]}))
    over = [(kind, s["n"], s["over"]) for kind, info in (("in", printed), ("online", online)) for s in info["pages"] if s["over"] > 1]
    missing, broken = printed["missing"], printed["broken"]
    print(f"{len(out)} trang{' (bản in, ra book.pdf)' if pdf else ''}; tràn chữ: {over or 'không'}; phông thiếu: {missing or 'không'}; ảnh hỏng: {broken or 'không'}")
    sys.exit(1 if over or missing or broken else 0)


if __name__ == "__main__":
    main(sys.argv[1], pdf="--pdf" in sys.argv[2:])
