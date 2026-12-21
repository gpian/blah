(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.getElementById("posts").innerHTML = D.posts.slice(0, 5).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a></li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));

  // Panels pop in as they enter the viewport
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove("pre"); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    panels.forEach(function (p, i) {
      if (p.getBoundingClientRect().top > window.innerHeight) { p.classList.add("pre"); p.style.transitionDelay = (i % 3) * 80 + "ms"; io.observe(p); }
    });
  }

  // Guided, panel-by-panel reading
  var guideBtn = document.getElementById("guide");
  var bar = document.getElementById("reader");
  var count = document.getElementById("count");
  var idx = 0;
  panels.forEach(function (p, i) { p.setAttribute("tabindex", "-1"); p.setAttribute("aria-label", "Panel " + (i + 1) + " of " + panels.length); });

  function show(i) {
    idx = Math.max(0, Math.min(panels.length - 1, i));
    panels.forEach(function (p, j) { p.classList.toggle("on", j === idx); p.classList.remove("pre"); });
    var p = panels[idx];
    p.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    p.focus({ preventScroll: true });
    count.textContent = (idx + 1) + " / " + panels.length;
  }
  function start() {
    root.classList.add("guided");
    bar.hidden = false;
    guideBtn.setAttribute("aria-pressed", "true");
    show(0);
  }
  function stop() {
    root.classList.remove("guided");
    panels.forEach(function (p) { p.classList.remove("on"); });
    bar.hidden = true;
    guideBtn.setAttribute("aria-pressed", "false");
    guideBtn.focus();
  }
  guideBtn.addEventListener("click", function () { if (root.classList.contains("guided")) stop(); else start(); });
  document.getElementById("prev").addEventListener("click", function () { show(idx - 1); });
  document.getElementById("next").addEventListener("click", function () { if (idx === panels.length - 1) stop(); else show(idx + 1); });
  document.getElementById("close").addEventListener("click", stop);
  document.addEventListener("keydown", function (e) {
    if (!root.classList.contains("guided")) return;
    if (e.target.closest && e.target.closest("input, textarea")) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " ") { e.preventDefault(); if (idx === panels.length - 1) stop(); else show(idx + 1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); show(idx - 1); }
    else if (e.key === "Escape") stop();
  });
  // Clicking a panel while guided jumps to it
  panels.forEach(function (p, i) { p.addEventListener("click", function (e) { if (root.classList.contains("guided") && !e.target.closest("a")) show(i); }); });
})();
