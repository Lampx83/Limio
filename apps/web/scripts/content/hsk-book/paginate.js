/* Xếp các "đơn vị" của #flow vào từng trang (khổ cố định, đo bằng trình duyệt thật). Chạy trong render.py; xong thì đặt
   window.__paginated = true, window.__read = chữ từng trang cho bản đọc chữ lớn, window.__over = trang tràn (phải rỗng).
   Trình tự: bài (mỗi bài một trang mở đầu, đơn vị có data-newpage thì sang trang mới), chỉ mục từ theo pinyin, trang kết, bìa sau. */
(async () => {
  const pagesEl = document.getElementById("pages");
  const flow = document.getElementById("flow");
  const level = document.body.dataset.level;
  const volume = document.body.dataset.volume;
  const folio = (page) => {
    const n = Number(page.dataset.page);
    page.classList.add(n % 2 ? "right" : "left");
    return n;
  };
  [...pagesEl.querySelectorAll(".page")].forEach(folio);

  // phông chỉ tải khi có phần tử dùng chúng: cho trình duyệt dàn trang một lần rồi mới đo
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await document.fonts.ready;
  await Promise.all([...flow.querySelectorAll("img")].map((img) => (img.complete ? 0 : new Promise((r) => { img.onload = img.onerror = r; }))));

  let count = pagesEl.querySelectorAll(".page").length;
  const tocPage = {};

  function newPage(head, className = "") {
    count += 1;
    const page = document.createElement("div");
    page.className = `page flowpage ${className}`;
    page.dataset.page = String(count);
    page.innerHTML = `<div class="frame"></div><div class="runhead"></div><div class="body"></div><div class="folio"></div>`;
    page.querySelector(".runhead").textContent = head;
    page.querySelector(".folio").textContent = String(count);
    page.classList.add(count % 2 ? "right" : "left");
    pagesEl.appendChild(page);
    return page;
  }
  const full = (body) => body.scrollHeight > body.clientHeight + 1;

  /** Xếp các đơn vị vào trang `page` (đã có sẵn), sang trang mới khi tràn; trả về trang cuối. */
  function place(units, head, startPage) {
    let page = startPage;
    let body = page.querySelector(".body");
    for (const unit of units) {
      if (unit.dataset.newpage && body.children.length > 1) {
        page = newPage(head, "review");
        body = page.querySelector(".body");
      } else if (unit.dataset.newpage) {
        page.classList.add("review");
      }
      body.appendChild(unit);
      // ảnh: thu nhỏ dần cho vừa chỗ còn lại của trang trước khi đẩy sang trang sau
      const img = unit.querySelector("img");
      if (full(body) && img) {
        for (const h of [84, 74, 64, 54]) { img.style.maxHeight = h + "mm"; if (!full(body)) break; }
        if (full(body)) img.style.maxHeight = "";
      }
      if (full(body)) {
        // một tiêu đề mục không được đứng cuối trang: kéo nó sang trang sau cùng đơn vị đang tràn
        const prev = unit.previousElementSibling;
        const carry = prev && prev.classList.contains("sec") && prev !== body.firstElementChild ? [prev, unit] : [unit];
        page = newPage(head);
        body = page.querySelector(".body");
        for (const u of carry) body.appendChild(u);
      }
    }
    return page;
  }

  for (const lesson of flow.querySelectorAll("section.lesson")) {
    const head = `HSK ${level} · Quyển ${volume} · ${lesson.dataset.vi}`;
    const page = newPage(head, "opening");
    tocPage[lesson.id] = count;
    const opener = document.createElement("div");
    opener.className = "unit opener";
    opener.innerHTML = `<p class="zhtitle">${lesson.dataset.zh}</p><h2>${lesson.dataset.vi}</h2>${lesson.dataset.desc ? `<p class="desc">${lesson.dataset.desc}</p>` : ""}`;
    page.querySelector(".body").appendChild(opener);
    place([...lesson.children], head, page);
  }
  flow.remove();

  // chỉ mục từ: mỗi từ một dòng, xếp theo pinyin không dấu, kèm số trang nơi từ xuất hiện lần đầu
  const plain = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "").toLowerCase();
  const seen = new Map();
  for (const u of pagesEl.querySelectorAll(".unit.word[data-term]")) {
    if (!seen.has(u.dataset.term)) seen.set(u.dataset.term, { term: u.dataset.term, py: u.dataset.py || "", page: Number(u.closest(".page").dataset.page) });
  }
  const entries = [...seen.values()].sort((a, b) => plain(a.py).localeCompare(plain(b.py)) || a.term.localeCompare(b.term, "zh"));
  if (entries.length) {
    const head = `HSK ${level} · Quyển ${volume} · Chỉ mục từ`;
    const page = newPage(head, "index");
    tocPage.index = count;
    const units = [`<div class="unit sec"><h3 class="sec"><b>索引</b> Chỉ mục từ</h3><p class="how">Từ mới của quyển, xếp theo pinyin. Số bên phải là trang có từ đó.</p></div>`,
      ...entries.map((e) => `<div class="unit ix"><b class="t">${e.term}</b><span class="r">${e.py}</span><i></i><span class="p">${e.page}</span></div>`)]
      .map((html) => { const d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; });
    place(units, head, page);
  }

  for (const [id, n] of Object.entries(tocPage)) {
    const slot = document.querySelector(`[data-toc="${id}"]`);
    if (slot) slot.textContent = String(n);
  }

  // trang kết và bìa sau (khuôn trong <template>): đánh số tiếp theo
  for (const id of ["tail-closing", "tail-back"]) {
    const tpl = document.getElementById(id);
    if (!tpl) continue;
    count += 1;
    const page = tpl.content.firstElementChild.cloneNode(true);
    page.dataset.page = String(count);
    page.classList.add(count % 2 ? "right" : "left");
    const fol = page.querySelector(".folio");
    if (fol) fol.textContent = String(count);
    pagesEl.appendChild(page);
    tpl.remove();
  }

  const pages = [...pagesEl.querySelectorAll(".page")];
  window.__over = pages.filter((p) => { const b = p.querySelector(".body"); return b && b.scrollHeight > b.clientHeight + 1; }).map((p) => p.dataset.page);
  window.__read = pages.map((p) => {
    const body = p.querySelector(".body");
    if (!body) return "";
    const copy = body.cloneNode(true);      // bản chữ lớn: nút Nghe và nút mở không bấm được ở đó
    copy.querySelectorAll(".hear, .qr-play").forEach((e) => e.remove());
    return copy.innerHTML;
  });
  window.__paginated = true;
})();
