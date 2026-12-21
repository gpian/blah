(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var secs = Array.prototype.slice.call(document.querySelectorAll(".sec"));
  var panels = document.querySelectorAll(".panel");
  var dots = document.getElementById("dots");
  var navLinks = document.querySelectorAll(".hdr nav a");
  dots.innerHTML = secs.map(function () { return "<li></li>"; }).join("");
  var dotEls = dots.querySelectorAll("li");

  function show(k) {
    panels.forEach(function (p) { p.classList.toggle("on", p.dataset.k === k); });
    secs.forEach(function (s, i) { dotEls[i].classList.toggle("on", s.dataset.k === k); });
    navLinks.forEach(function (a) { a.setAttribute("aria-current", a.getAttribute("href") === "#" + k ? "true" : "false"); });
  }
  // The section crossing the middle of the viewport decides the panel
  function pick() {
    var mid = window.innerHeight / 2, best = secs[0];
    secs.forEach(function (s) { var r = s.getBoundingClientRect(); if (r.top <= mid) best = s; });
    show(best.dataset.k);
  }
  var t = false;
  window.addEventListener("scroll", function () { if (!t) { t = true; requestAnimationFrame(function () { t = false; pick(); }); } }, { passive: true });
  window.addEventListener("resize", pick);
  pick();

  document.getElementById("posts").innerHTML = D.posts.slice(0, 6).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a><small>' + esc(p.date) + (p.sub ? ' · <span lang="zh-CN">' + esc(p.sub) + '</span>' : '') + '</small></li>';
  }).join("") + '<li><a href="https://www.dryiyang.com/blog/">All ' + D.postCount + ' articles →</a></li>';
  document.getElementById("nl").action = D.contact.newsletterAction;
})();
