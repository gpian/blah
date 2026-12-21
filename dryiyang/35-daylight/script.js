(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  document.getElementById("posts").innerHTML = D.posts.slice(0, 6).map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><img src="../assets/img/' + esc(p.img || "mark.png") + '" alt="" loading="lazy"><span><b lang="zh-CN">' + esc(p.title) + '</b><small>' + esc(p.date) + '</small></span></a></li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  // Colour stops across the day: [progress, skyTop, skyBottom, orb, hill, stars]
  var stops = [
    [0.00, "#f2b8a2", "#fde3c8", "#ffcf86", "#b98f78", 0],
    [0.20, "#8ec5ea", "#e6f3fb", "#fff3c4", "#8fae86", 0],
    [0.40, "#5aa9e6", "#cfe8f7", "#fffbe8", "#7fa577", 0],
    [0.60, "#7fb1dc", "#f6dcb4", "#ffd98a", "#8c9a6c", 0],
    [0.78, "#3b3a6b", "#e88a6b", "#ff9e6b", "#4a3e52", .4],
    [1.00, "#060a1f", "#1b2350", "#e8ecff", "#0d1126", 1]
  ];
  function hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function mix(a, b, t) { var x = hex(a), y = hex(b); return "rgb(" + x.map(function (v, i) { return Math.round(v + (y[i] - v) * t); }).join(",") + ")"; }
  var sky = document.getElementById("sky"), orb = document.getElementById("orb"), path = document.getElementById("arcpath");
  var len = path.getTotalLength();

  function paint(p) {
    var i = 0;
    while (i < stops.length - 2 && p > stops[i + 1][0]) i++;
    var a = stops[i], b = stops[i + 1], t = Math.min(1, Math.max(0, (p - a[0]) / (b[0] - a[0])));
    var s = sky.style;
    s.setProperty("--sky-top", mix(a[1], b[1], t));
    s.setProperty("--sky-bot", mix(a[2], b[2], t));
    s.setProperty("--orb", mix(a[3], b[3], t));
    s.setProperty("--hill", mix(a[4], b[4], t));
    s.setProperty("--star", (a[5] + (b[5] - a[5]) * t).toFixed(3));
    // Sun crosses the arc from dawn to dusk (0 → 0.8); the moon rises for the night
    var arcP = p < 0.8 ? p / 0.8 : (p - 0.8) / 0.2 * 0.35;
    var pt = path.getPointAtLength(len * (0.06 + arcP * 0.88));
    var w = window.innerWidth, h = window.innerHeight;
    orb.style.transform = "translate(" + (pt.x / 1000 * w) + "px," + (pt.y / 500 * h) + "px)";
    document.body.style.background = mix(a[2], b[2], t);
  }

  // Track which hour is in view for the header clock
  var links = document.querySelectorAll(".clock a");
  var hours = document.querySelectorAll(".hour");
  function current() {
    var mid = window.innerHeight * 0.45, id = hours[0].id;
    hours.forEach(function (s) { if (s.getBoundingClientRect().top <= mid) id = s.id; });
    links.forEach(function (a) { if (a.dataset.t === id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      paint(max > 0 ? window.scrollY / max : 0);
      current();
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();
})();
