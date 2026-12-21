(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const wrap = $("#wrap"), track = $("#track"), bar = $("#bar");
  const panels = [...document.querySelectorAll(".panel")];
  const wide = matchMedia("(min-width: 900px) and (min-height: 560px)");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* content */
  $("#stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join(" · ");
  $("#strip").innerHTML = D.posts.slice(0, 5).map(p => `<a href="${p.url}"><img src="../assets/img/${p.img}" alt="" loading="lazy" width="300" height="200"><span lang="zh-CN">${esc(p.title)}</span></a>`).join("");
  $("#newsletter").action = D.contact.newsletterAction;
  $("#year").textContent = new Date().getFullYear();

  /* nav dots */
  $("#dots").innerHTML = panels.map((p, i) => `<a href="#${p.id}" data-i="${i}" aria-label="${p.dataset.label}"><span>${p.dataset.label}</span></a>`).join("");
  const dots = [...document.querySelectorAll("#dots a")];

  /* horizontal mode: vertical scroll distance == track overflow */
  let dist = 0, horizontal = false;
  function layout() {
    horizontal = wide.matches;
    document.body.classList.toggle("is-h", horizontal);
    if (horizontal) {
      dist = track.scrollWidth - innerWidth;
      wrap.style.height = (dist + innerHeight) + "px";
    } else { wrap.style.height = ""; track.style.transform = ""; }
    onScroll();
  }
  function onScroll() {
    let p, idx;
    if (horizontal) {
      const y = Math.min(Math.max(scrollY - wrap.offsetTop, 0), dist);
      track.style.transform = `translate3d(${-y}px,0,0)`;
      p = dist ? y / dist : 0;
      idx = panels.reduce((best, el, i) => (el.offsetLeft - y <= innerWidth * .8 ? i : best), 0);
    } else {
      const max = document.documentElement.scrollHeight - innerHeight;
      p = max > 0 ? scrollY / max : 0;
      idx = panels.reduce((best, el, i) => (el.getBoundingClientRect().top <= innerHeight * .5 ? i : best), 0);
    }
    bar.style.transform = `scaleX(${p})`;
    dots.forEach((d, i) => d.classList.toggle("on", i === idx));
    panels.forEach((el, i) => el.classList.toggle("seen", i <= idx));
  }
  let raf = 0;
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true });
  addEventListener("resize", layout);
  wide.addEventListener("change", layout);
  addEventListener("load", layout);
  layout();

  /* links to panels: map to the matching vertical scroll position */
  const go = (el) => {
    const top = horizontal ? wrap.offsetTop + Math.min(el.offsetLeft, dist) : el.getBoundingClientRect().top + scrollY - 70;
    scrollTo({ top, behavior: calm.matches ? "auto" : "smooth" });
  };
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#p"]'); if (!a) return;
    const el = document.querySelector(a.getAttribute("href")); if (!el) return;
    e.preventDefault(); go(el); history.replaceState(null, "", a.getAttribute("href"));
  });

  /* keyboard focus inside a panel: bring that panel into view */
  track.addEventListener("focusin", e => { if (!horizontal) return; const el = e.target.closest(".panel"); if (el) { const top = wrap.offsetTop + Math.min(el.offsetLeft, dist); if (Math.abs(scrollY - top) > 4) scrollTo({ top }); } });

  /* arrow keys step panels */
  addEventListener("keydown", e => {
    if (!horizontal || e.target.closest("input, textarea")) return;
    const cur = dots.findIndex(d => d.classList.contains("on"));
    if (e.key === "ArrowRight" && cur < panels.length - 1) { e.preventDefault(); go(panels[cur + 1]); }
    if (e.key === "ArrowLeft" && cur > 0) { e.preventDefault(); go(panels[cur - 1]); }
  });
  if (location.hash) { const el = document.querySelector(location.hash); if (el && el.classList.contains("panel")) setTimeout(() => go(el), 50); }
})();
