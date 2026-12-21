(function () {
  const D = window.DRYY, IMG = "../assets/img/";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("js");

  /* header + overlay menu */
  const top = document.querySelector(".top"), btn = document.querySelector(".top__menu"), ov = document.getElementById("overlay");
  addEventListener("scroll", () => top.classList.toggle("is-solid", scrollY > 40), { passive: true });
  const setMenu = open => {
    ov.hidden = !open; btn.setAttribute("aria-expanded", open);
    btn.firstChild.textContent = open ? "Close " : "Menu ";
    document.body.style.overflow = open ? "hidden" : "";
    if (open) ov.querySelector("a").focus();
  };
  btn.addEventListener("click", () => setMenu(ov.hidden));
  ov.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !ov.hidden) { setMenu(false); btn.focus(); } });

  /* breathing exercise: 4s in, 4s hold, 6s out, ~1 minute */
  const br = document.getElementById("breathe"), word = br.querySelector(".breathe__word"), label = document.getElementById("breathe-label");
  const defaultLabel = label.textContent;
  let running = false, timers = [];
  const phases = [["inhale", "Breathe in", "吸气", 4000], ["hold", "Hold", "屏息", 4000], ["exhale", "Breathe out", "呼气", 6000]];
  function stop(msg) {
    timers.forEach(clearTimeout); timers = []; running = false;
    br.className = "breathe"; word.textContent = "Begin"; label.textContent = msg || defaultLabel;
  }
  br.querySelector("button").addEventListener("click", () => {
    if (running) return stop();
    running = true; br.classList.add("is-running");
    let t = 0;
    for (let cycle = 0; cycle < 4; cycle++) {
      phases.forEach(([cls, en, zh, ms]) => {
        timers.push(setTimeout(() => {
          br.className = "breathe is-running " + cls;
          word.textContent = en; label.textContent = `${en} · ${zh} — cycle ${cycle + 1} of 4 (tap to stop)`;
        }, t));
        t += ms;
      });
    }
    timers.push(setTimeout(() => stop("Thank you for pausing. 感谢你停下来，照顾自己。"), t));
  });

  /* testimonial stack */
  const cards = [...document.querySelectorAll(".stack__card")];
  let i = 0;
  function layout() {
    cards.forEach((c, k) => {
      const d = (k - i + cards.length) % cards.length;
      c.style.zIndex = cards.length - d;
      c.style.opacity = d > 2 ? 0 : 1 - d * 0.25;
      c.style.transform = `translateY(${d * 18}px) scale(${1 - d * 0.05})`;
      c.setAttribute("aria-hidden", d !== 0);
    });
    document.getElementById("stack-count").textContent = `${i + 1} / ${cards.length}`;
  }
  const go = n => { i = (n + cards.length) % cards.length; layout(); };
  document.getElementById("stack-next").onclick = () => go(i + 1);
  document.getElementById("stack-prev").onclick = () => go(i - 1);
  const stack = document.getElementById("stack");
  stack.addEventListener("keydown", e => { if (e.key === "ArrowRight") go(i + 1); if (e.key === "ArrowLeft") go(i - 1); });
  let sx = null;
  stack.addEventListener("pointerdown", e => sx = e.clientX);
  stack.addEventListener("pointerup", e => { if (sx !== null && Math.abs(e.clientX - sx) > 40) go(i + (e.clientX < sx ? 1 : -1)); sx = null; });
  layout();

  /* content */
  document.getElementById("mosaic").innerHTML = D.posts.slice(0, 8).map(p => `<a class="tile reveal" href="${p.url}">
    <img loading="lazy" src="${IMG + p.img}" alt=""><div><small>${p.date} · ${p.cats.map(esc).join(" / ")}</small><h3>${esc(p.title)}</h3></div></a>`).join("");
  document.getElementById("videos").innerHTML = D.videos.map(v => `<a class="vid reveal" href="${v.url}">
    <img loading="lazy" src="${IMG + v.img}" alt=""><div><small>▶ VIDEO</small><h4>${esc(v.title)}</h4></div></a>`).join("");
  document.getElementById("stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join("");

  /* reveal + counters */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add("is-visible"); io.unobserve(e.target);
    e.target.querySelectorAll("[data-count]").forEach(n => {
      if (reduced) return;
      const end = +n.dataset.count, t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / 1400); n.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }), { threshold: 0.15 });
  document.querySelectorAll(".reveal").forEach(n => io.observe(n));

  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
