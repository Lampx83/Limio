"""In sách mẫu (chạy trên server có Playwright, ví dụ trong image vidgen-render):

    python3 render.py <thư mục dựng bởi build-book.ts>          # bản đọc online cho sách lật (mặc định)
    python3 render.py <thư mục dựng bởi build-book.ts> --pdf    # chỉ bản in: book.pdf, print-pages/, khi có người yêu cầu

Hai bản từ một tệp: bản đọc online (lớp .online: nút vuông thay mã) ra pages/NN.jpg cho sách lật và book.json (vùng bấm, chỗ gõ chữ
theo tỉ lệ trang); bản in (còn mã QR) ra book.pdf, print-pages/NN.jpg để check.py giải mã thử. PDF chỉ sinh khi được yêu cầu
(thầy dặn 08/12/2026): mỗi lần dựng tự động mà in PDF thì tốn ~250 MB và vài phút cho một tệp không ai dùng.
Lượt nào cũng đo cả hai bản và ghi qr.json, nên trang in tràn chữ vẫn bị bắt ngay cả khi không in PDF.
Phông chưa tải được hay trang nào tràn chữ thì dừng với mã lỗi.
Chữ mồ côi (thầy 12/12/2026: «ko có chữ rơi xuống dòng sau, ko có dòng bị rơi sang trang sau»): đo dòng cuối của p, li, dd, .unit, figcaption nhiều dòng;
dòng cuối chỉ có một chữ thì nối với chữ trước bằng khoảng trắng không ngắt (tắt bằng --no-fix-orphans); chỗ không nối được ghi vào
typeset.json (cạnh qr.json) và in cảnh báo. Chỉ cảnh báo, không làm hỏng lượt dựng.
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

MM = 96 / 25.4
BLEED, TRIM_W, TRIM_H = 3 * MM, 190.5 * MM, 235 * MM

FONTS = ['Libre Caslon Display', 'Libre Caslon Text', 'Source Sans 3']  # sách khác khai phông của mình ở fonts.json cạnh book.html

# Dòng cuối của một đoạn nhiều dòng chỉ có một chữ = «mồ côi». Mỗi chữ đo bằng Range.getClientRects, gom theo dòng; đoạn chứa đoạn con thì để đoạn con tự đo.
PROBE = """([fonts, fix]) => {
  const lone = (page, fix) => {
    const out = [], fixed = [];
    for (const el of page.querySelectorAll('p, li, dd, .unit, figcaption')) {
      if (el.querySelector('p, li, dd, .unit, figcaption') || !el.getBoundingClientRect().width) continue;
      const words = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode());) {
        const re = /\\S+/g;
        for (let m; (m = re.exec(node.nodeValue));) {
          const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
          const q = r.getClientRects();
          if (q.length) words.push({ text: m[0], node, at: m.index, mid: (q[0].top + q[0].bottom) / 2, h: q[0].height });
        }
      }
      while (words.length && /^\\d+$/.test(words[words.length - 1].text)) words.pop();      // số trang dưới tên thành ngữ ở mục lục: có chủ ý nằm riêng một dòng
      const lines = [];
      for (const w of words) {
        const last = lines[lines.length - 1];
        if (last && Math.abs(w.mid - last.mid) < 0.6 * Math.max(w.h, 1)) last.words.push(w.text);
        else lines.push({ mid: w.mid, words: [w.text] });
      }
      const tail = lines[lines.length - 1];
      if (lines.length >= 2 && tail.words.length === 1) {
        const w = words[words.length - 1];
        // sửa: nối chữ cuối với chữ liền trước bằng khoảng trắng không ngắt (không đổi chữ nghĩa); khác nút chữ thì để người sửa
        if (fix && w.at > 0 && /[ \\t\\n]/.test(w.node.nodeValue[w.at - 1])) {
          w.node.nodeValue = w.node.nodeValue.slice(0, w.at - 1) + '\\u00a0' + w.node.nodeValue.slice(w.at);
          fixed.push({ word: w.text, text: words.slice(0, 7).map(x => x.text).join(' ') });
          continue;
        }
        out.push({ tag: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : ''),
                   word: tail.words[0], short: tail.words[0].replace(/\\W/g, '').length < 4, lines: lines.length, text: words.slice(0, 7).map(w => w.text).join(' ') });
      }
    }
    return { out, fixed };
  };
  const missing = fonts
    .filter(f => ![...document.fonts].some(x => x.family.replace(/["']/g,'') === f && x.status === 'loaded'));
  const broken = [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src'));
  const pages = [...document.querySelectorAll('.page')].map(page => {
    const fixes = lone(page, fix), orphans = fixes.fixed.length ? lone(page, false).out : fixes.out;   // sửa trước khi đo khung và vùng bấm
    const box = page.getBoundingClientRect();
    const body = page.querySelector('.body');
    const rect = (e) => { const q = e.getBoundingClientRect(); return { x: q.left - box.left, y: q.top - box.top, w: q.width, h: q.height }; };
    return {
      n: +page.dataset.page, x: box.left + scrollX, y: box.top + scrollY,
      over: body ? body.scrollHeight - body.clientHeight : 0,
      orphans, fixed: fixes.fixed,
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


def main(folder, pdf=False, fixing=True):
    base = Path(folder).resolve()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 760, "height": 940}, device_scale_factor=2)
        page.goto((base / "book.html").as_uri(), wait_until="networkidle")
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load())); await document.fonts.ready; }")
        fonts = json.loads((base / 'fonts.json').read_text()) if (base / 'fonts.json').exists() else FONTS
        page.evaluate(PRINT_WORDS, False)
        printed = page.evaluate(PROBE, [fonts, fixing])
        if pdf:
            shoot(page, printed["pages"], base / "print-pages")
            page.pdf(path=str(base / "book.pdf"), prefer_css_page_size=True, print_background=True)
        page.evaluate(PRINT_WORDS, True)
        page.evaluate("() => document.documentElement.classList.add('online')")
        online = page.evaluate(PROBE, [fonts, fixing])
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
    typeset = {kind: [{"n": s["n"], **o} for s in info["pages"] for o in s["orphans"]] for kind, info in (("in", printed), ("online", online))}
    typeset["fixed"] = {kind: [{"n": s["n"], **o} for s in info["pages"] for o in s["fixed"]] for kind, info in (("in", printed), ("online", online))}
    (base / "typeset.json").write_text(json.dumps(typeset, ensure_ascii=False, indent=1))
    for kind, found in (("in", typeset["in"]), ("online", typeset["online"])):
        for o in found:
            print(f"mồ côi ({kind}) trang {o['n']}: «{o['word']}» một mình ở dòng cuối của {o['tag']} ({o['lines']} dòng) «{o['text']} …»", file=sys.stderr)
    over = [(kind, s["n"], s["over"]) for kind, info in (("in", printed), ("online", online)) for s in info["pages"] if s["over"] > 1]
    missing, broken = printed["missing"], printed["broken"]
    print(f"{len(out)} trang{' (bản in, ra book.pdf)' if pdf else ''}; tràn chữ: {over or 'không'}; chữ mồ côi còn lại: {len(typeset['in'])} bản in, {len(typeset['online'])} bản online (đã nối bằng khoảng trắng không ngắt: {len(typeset['fixed']['in'])}, {len(typeset['fixed']['online'])}); phông thiếu: {missing or 'không'}; ảnh hỏng: {broken or 'không'}")
    sys.exit(1 if over or missing or broken else 0)


if __name__ == "__main__":
    main(sys.argv[1], pdf="--pdf" in sys.argv[2:], fixing="--no-fix-orphans" not in sys.argv[2:])
