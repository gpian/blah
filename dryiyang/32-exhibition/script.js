(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  document.getElementById("prints").innerHTML = D.posts.slice(0, 6).map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><div class="mat"><img src="../assets/img/' + esc(p.img || "mark.png") + '" alt="" loading="lazy"></div><p class="cap"><span lang="zh-CN">' + esc(p.title) + '</span><small>' + esc(p.date) + ' · <span lang="zh-CN">' + esc(p.cats.join(" / ")) + '</span></small></p></a></li>';
  }).join("");
  document.getElementById("stores").innerHTML = D.bookStores.map(function (r) {
    return '<li><b>' + esc(r.regionEn) + '</b> — ' + r.stores.map(function (s) { return '<a href="' + esc(s[1]) + '" lang="zh-CN">' + esc(s[0]) + '</a>'; }).join(", ") + '</li>';
  }).join("") + '<li><b>Reviews</b> — <a href="' + esc(D.doubanUrl) + '" lang="zh-CN">豆瓣</a></li>';
  document.getElementById("nl").action = D.contact.newsletterAction;

  var hall = document.getElementById("hall");
  var track = document.getElementById("track");
  var walls = Array.prototype.slice.call(track.querySelectorAll(".wall"));
  var bar = document.getElementById("bar");
  var roomName = document.getElementById("room-name"), roomN = document.getElementById("room-n");
  document.getElementById("room-t").textContent = walls.length;
  var mq = window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
  var dist = 0;

  function horizontal() { return mq.matches; }

  function layout() {
    if (horizontal()) {
      dist = Math.max(0, track.scrollWidth - window.innerWidth);
      hall.style.height = (dist + window.innerHeight) + "px";
    } else {
      hall.style.height = "";
      track.style.transform = "";
    }
    update();
  }

  // Scroll position (vertical) -> offset along the hall (horizontal)
  function update() {
    var x;
    if (horizontal()) {
      var y = Math.min(Math.max(window.scrollY - hall.offsetTop, 0), dist);
      track.style.transform = "translate3d(" + (-y) + "px,0,0)";
      bar.style.width = (dist ? y / dist * 100 : 0) + "%";
      x = y + window.innerWidth / 2;
      var cur = walls[0];
      walls.forEach(function (w) { if (w.offsetLeft <= x) cur = w; });
      setRoom(cur);
    } else {
      var mid = window.innerHeight / 2, curV = walls[0];
      walls.forEach(function (w) { if (w.getBoundingClientRect().top <= mid) curV = w; });
      setRoom(curV);
    }
  }
  function setRoom(w) {
    roomName.textContent = w.dataset.room;
    roomN.textContent = walls.indexOf(w) + 1;
  }

  // Map a horizontal position in the hall to the vertical scroll that shows it
  function scrollToWall(el, smooth) {
    if (!horizontal()) { el.scrollIntoView({ behavior: smooth ? "smooth" : "auto" }); return; }
    var wall = el.closest(".wall") || el;
    var left = wall.offsetLeft;
    window.scrollTo({ top: hall.offsetTop + Math.min(left, dist), behavior: smooth ? "smooth" : "auto" });
  }

  // In-page links (header nav, brand, skip link)
  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || !horizontal()) return;
    var t = document.querySelector(a.getAttribute("href"));
    if (!t || !track.contains(t)) return;
    e.preventDefault();
    scrollToWall(t, true);
    history.replaceState(null, "", a.getAttribute("href"));
  });

  // Keyboard focus inside an off-screen part of the hall: bring it into view
  track.addEventListener("focusin", function (e) {
    if (!horizontal()) return;
    var r = e.target.getBoundingClientRect();
    if (r.left < 0 || r.right > window.innerWidth) {
      var y = Math.min(Math.max(window.scrollY - hall.offsetTop, 0), dist);
      var target = y + r.left - window.innerWidth * 0.3;
      window.scrollTo({ top: hall.offsetTop + Math.min(Math.max(target, 0), dist) });
    }
  });

  window.addEventListener("scroll", function () { requestAnimationFrame(update); }, { passive: true });
  window.addEventListener("resize", layout);
  if (mq.addEventListener) mq.addEventListener("change", layout);
  window.addEventListener("load", function () {
    layout();
    if (location.hash) { var t = document.querySelector(location.hash); if (t) scrollToWall(t, false); }
  });
  layout();
})();
