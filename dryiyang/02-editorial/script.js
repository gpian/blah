(function () {
  const D = window.DRYY, IMG = "../assets/img/";
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = d => new Date(d + "T00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  // current page in nav
  const page = document.body.dataset.page;
  document.querySelectorAll(".mainnav a").forEach(a => { if (a.dataset.p === page) a.setAttribute("aria-current", "page"); });

  const story = (p, lead) => `<a class="story${lead ? " story--lead" : ""}" href="${p.url}">
      <div class="story__img"><img loading="lazy" src="${IMG + p.img}" alt=""></div>
      <div class="meta"><b>${p.cats.map(esc).join(" · ")}</b><span>${fmt(p.date)}</span></div>
      <h3>${esc(p.title)}</h3>${p.sub ? `<p>${esc(p.sub)}</p>` : ""}</a>`;

  // home
  const hs = $("#home-stories");
  if (hs) hs.innerHTML = D.posts.slice(0, 3).map((p, i) => story(p, i === 0)).join("");
  const sl = $("#storelinks");
  if (sl) sl.innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)} <small>(${r.regionEn})</small></a>`)).join("");

  // journal
  const grid = $("#grid-posts");
  if (grid) {
    const present = new Set(D.posts.flatMap(p => p.cats));
    const cats = ["全部 All", ...D.categories.map(c => c[1]).filter(c => present.has(c))];
    let active = cats[0], q = "";
    const filters = $("#filters");
    filters.innerHTML = cats.map(c => `<button type="button" aria-pressed="${c === active}">${c}</button>`).join("");
    filters.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      active = b.textContent;
      filters.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
      render();
    });
    $("#q").addEventListener("input", e => { q = e.target.value.trim(); render(); });
    function render() {
      const list = D.posts.filter(p => (active === cats[0] || p.cats.includes(active)) && (!q || (p.title + p.sub + p.cats.join("")).includes(q)));
      grid.innerHTML = list.length ? list.map(p => story(p)).join("") : `<p class="empty">No articles match. 没有找到相关文章。</p>`;
    }
    render();
    $("#videos-row").innerHTML = D.videos.map(v => `<a class="story video" href="${v.url}">
      <div class="story__img"><img loading="lazy" src="${IMG + v.img}" alt=""></div>
      <h3>${esc(v.title)}</h3><p>${esc(v.desc)}</p></a>`).join("");
    $("#wechat-list").innerHTML = D.wechatPosts.map(w => `<li><h3 style="font-family:'Noto Serif SC',serif;font-size:1.3rem"><a href="${w.url}">${esc(w.title)}</a></h3><p>杨意谈心 · WeChat</p></li>`).join("");
  }

  // contact form → mailto
  const form = $("#contact-form");
  if (form) form.addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(form), st = form.querySelector(".status");
    if (!f.get("name") || !/^\S+@\S+\.\S+$/.test(f.get("email"))) { st.textContent = "Please add your name and a valid email."; return; }
    const body = `Name: ${f.get("name")}\nEmail: ${f.get("email")}\nPreferred language: ${f.get("lang")}\nInterested in: ${f.get("topic")}\n\n${f.get("message")}`;
    location.href = `mailto:${D.contact.emails[0]}?subject=${encodeURIComponent("Inquiry: " + f.get("topic"))}&body=${encodeURIComponent(body)}`;
    st.textContent = "Opening your email app…";
  });

  document.querySelectorAll(".js-newsletter").forEach(f => f.action = D.contact.newsletterAction);
  document.querySelectorAll(".js-year").forEach(n => n.textContent = new Date().getFullYear());
})();
