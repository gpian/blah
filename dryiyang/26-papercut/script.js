(function () {
  var root = document.documentElement;
  root.classList.add("js");
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Parallax: --s goes 0 → 1 as the scene scrolls away
  var scene = document.getElementById("scene"), hdr = document.querySelector(".hdr");
  var ticking = false;
  function update() {
    ticking = false;
    var h = scene.offsetHeight, y = window.scrollY;
    var s = Math.max(0, Math.min(1, y / h));
    if (!reduce.matches) scene.style.setProperty("--s", s.toFixed(3));
    hdr.classList.toggle("solid", y > h * .25);
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();

  // Unfold cards as they enter
  var folds = document.querySelectorAll(".fold");
  if ("IntersectionObserver" in window && !reduce.matches) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    folds.forEach(function (el, i) { el.style.transitionDelay = (i % 3) * 90 + "ms"; io.observe(el); });
  } else {
    folds.forEach(function (el) { el.classList.add("in"); });
  }

  document.getElementById("posts").innerHTML = D.posts.slice(0, 6).map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><img src="../assets/img/' + esc(p.img || "mark.png") + '" alt="" width="84" height="64" loading="lazy"><span><b lang="zh-CN">' + esc(p.title) + '</b><small>' + esc(p.date) + '</small></span></a></li>';
  }).join("") + '<li><a href="https://www.dryiyang.com/blog/"><img src="../assets/img/mark.png" alt="" width="84" height="64"><span><b>All ' + D.postCount + ' articles</b><small>dryiyang.com/blog · WeChat <span lang="zh-CN">杨意谈心</span></small></span></a></li>';
  document.getElementById("nl").action = D.contact.newsletterAction;
})();
