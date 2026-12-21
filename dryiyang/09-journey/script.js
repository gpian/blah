(function () {
  const D = window.DRYY, root = document.documentElement;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* scroll progress drives the sky (night → day) */
  let ticking = false;
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    root.style.setProperty("--p", max > 0 ? Math.min(1, scrollY / max).toFixed(4) : 0);
    ticking = false;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener("resize", update);
  update();

  /* chapter tracking */
  const chapters = [...document.querySelectorAll(".ch")];
  const rail = [...document.querySelectorAll(".rail a")];
  const word = document.getElementById("stage-word");
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const i = e.target.dataset.i;
      e.target.classList.add("in");
      document.body.dataset.chapter = i;
      rail.forEach(a => { const on = a.dataset.i === i; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
      word.style.opacity = 0;
      setTimeout(() => { word.textContent = e.target.dataset.word; word.style.opacity = 1; }, 250);
    });
  }, { rootMargin: "-45% 0px -45% 0px" });
  chapters.forEach(c => io.observe(c));
  chapters[0].classList.add("in");

  /* keyboard: PageDown / j and k jump chapters */
  addEventListener("keydown", e => {
    if (e.target.closest("input, textarea, summary, button")) return;
    if (e.key !== "j" && e.key !== "k") return;
    const cur = +document.body.dataset.chapter, next = Math.max(0, Math.min(chapters.length - 1, cur + (e.key === "j" ? 1 : -1)));
    chapters[next].scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  /* resources */
  document.getElementById("reads").innerHTML = D.posts.slice(0, 4).map(p => `<li><a href="${p.url}">${esc(p.title)}<small>${p.date} · ${p.cats.map(esc).join(" / ")}</small></a></li>`).join("");
  document.getElementById("stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join("");

  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
