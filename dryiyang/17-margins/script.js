(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  $("#reading").innerHTML = D.posts.slice(0, 5).map(p => `<li><a href="${p.url}" lang="zh-CN">${esc(p.title)}</a>${p.sub ? ` — <span lang="zh-CN">${esc(p.sub)}</span>` : ""} <small>(${p.date})</small></li>`).join("");
  $("#stores").innerHTML = "Available from " + D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join(", ") + ".";
  $("#newsletter").action = D.contact.newsletterAction;

  /* number sidenotes in reading order */
  document.querySelectorAll(".sn-ref").forEach((l, i) => {
    l.textContent = i + 1; l.setAttribute("aria-label", `Note ${i + 1}`);
    const note = document.getElementById(l.htmlFor).nextElementSibling;
    note.dataset.n = i + 1;
  });

  /* notes toggle (wide screens show them in the margin; this hides or shows all) */
  const btn = $("#notes");
  btn.addEventListener("click", () => {
    const on = btn.getAttribute("aria-pressed") !== "true";
    btn.setAttribute("aria-pressed", on);
    btn.textContent = on ? "Notes: shown" : (matchMedia("(max-width: 899px)").matches ? "Open all notes" : "Notes: hidden");
    document.body.classList.toggle("no-notes", !on);
    document.querySelectorAll(".sn-toggle").forEach(c => c.checked = on); /* narrow screens: open every note */
  });
  if (matchMedia("(max-width: 899px)").matches) { btn.setAttribute("aria-pressed", "false"); btn.textContent = "Open all notes"; }

  /* highlight the section being read */
  const links = [...document.querySelectorAll(".head nav a")];
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(a => a.classList.toggle("on", a.hash === "#" + e.target.id));
  }), { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll("#letter section").forEach(s => io.observe(s));
})();
