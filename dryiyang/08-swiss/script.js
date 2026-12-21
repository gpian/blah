(function () {
  const D = window.DRYY, IMG = "../assets/img/";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* Boston clock */
  const clock = document.getElementById("clock");
  const tick = () => {
    const t = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
    clock.textContent = "Eastern Time " + t;
  };
  tick(); setInterval(tick, 30000);

  /* services index accordion */
  document.querySelectorAll("#svc-list button").forEach(b => b.addEventListener("click", () => {
    const li = b.parentElement, open = !li.classList.contains("open");
    li.classList.toggle("open", open); b.setAttribute("aria-expanded", open);
  }));

  /* writing list */
  const rows = [
    ...D.posts.map(p => ({ type: "post", date: p.date, title: p.title, sub: p.sub, url: p.url, img: p.img, kind: p.cats.join(" / ") })),
    ...D.videos.map(v => ({ type: "video", date: "", title: v.title, sub: "", url: v.url, img: v.img, kind: "Video" })),
    ...D.wechatPosts.map(w => ({ type: "wechat", date: "", title: w.title, sub: "", url: w.url, img: "", kind: "WeChat" }))
  ];
  const list = document.getElementById("writing-list");
  function render(f) {
    list.innerHTML = rows.filter(r => f === "all" || r.type === f).map(r => `<li><a href="${r.url}" data-img="${r.img}">
      <span class="d mono">${r.date ? r.date.replace(/-/g, ".") : "—"}</span>
      <span class="t">${esc(r.title)}${r.sub ? `<small>${esc(r.sub)}</small>` : ""}</span>
      <span class="k mono">${esc(r.kind)}</span></a></li>`).join("");
  }
  render("all");
  document.querySelectorAll(".filter button").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".filter button").forEach(x => x.setAttribute("aria-pressed", x === b));
    render(b.dataset.f);
  }));

  /* cursor-follow image preview */
  const peek = document.querySelector(".peek"), pimg = peek.querySelector("img");
  list.addEventListener("mouseover", e => {
    const a = e.target.closest("a[data-img]");
    if (a && a.dataset.img) { pimg.src = IMG + a.dataset.img; peek.classList.add("on"); }
  });
  list.addEventListener("mouseleave", () => peek.classList.remove("on"));
  list.addEventListener("mouseout", e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest("a[data-img]")) peek.classList.remove("on"); });
  addEventListener("mousemove", e => { peek.style.left = e.clientX + 150 + "px"; peek.style.top = e.clientY + "px"; }, { passive: true });

  /* active section in header */
  const links = [...document.querySelectorAll(".hdr nav a")];
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) links.forEach(a => a.classList.toggle("is-active", a.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-40% 0px -55% 0px" });
  links.forEach(a => { const s = document.querySelector(a.getAttribute("href")); if (s) io.observe(s); });

  document.getElementById("stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)} ↗</a>`)).join("");
  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
