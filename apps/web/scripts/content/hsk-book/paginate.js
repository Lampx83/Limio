/* Xếp các "đơn vị" của #flow vào từng trang (khổ cố định, đo bằng trình duyệt thật). Chạy trong render.py; xong thì đặt
   window.__paginated = true, window.__read = chữ từng trang cho bản đọc chữ lớn, window.__over = trang tràn (phải rỗng). */
(async () => {
  const pagesEl = document.getElementById("pages");
  const flow = document.getElementById("flow");
  const level = document.body.dataset.level;
  const volume = document.body.dataset.volume;
  const topic = document.body.dataset.topic;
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
  const lessonPage = {};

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

  for (const lesson of flow.querySelectorAll("section.lesson")) {
    const head = `HSK ${level} · Quyển ${volume} · ${lesson.dataset.vi}`;
    let page = newPage(head, "opening");
    lessonPage[lesson.id] = count;
    let body = page.querySelector(".body");
    const opener = document.createElement("div");
    opener.className = "unit opener";
    opener.innerHTML = `<p class="zhtitle">${lesson.dataset.zh}</p><h2>${lesson.dataset.vi}</h2>${lesson.dataset.desc ? `<p class="desc">${lesson.dataset.desc}</p>` : ""}`;
    body.appendChild(opener);
    for (const unit of [...lesson.children]) {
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
  }
  flow.remove();

  for (const [id, n] of Object.entries(lessonPage)) {
    const slot = document.querySelector(`[data-toc="${id}"]`);
    if (slot) slot.textContent = String(n);
  }

  const pages = [...pagesEl.querySelectorAll(".page")];
  window.__over = pages.filter((p) => { const b = p.querySelector(".body"); return b && b.scrollHeight > b.clientHeight + 1; }).map((p) => p.dataset.page);
  window.__read = pages.map((p) => {
    const body = p.querySelector(".body");
    return body ? body.innerHTML : "";
  });
  window.__paginated = true;
  void topic;
})();
