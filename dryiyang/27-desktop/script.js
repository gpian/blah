(function () {
  var root = document.documentElement;
  root.classList.add("js");
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var narrow = window.matchMedia("(max-width: 860px)");
  var desk = document.getElementById("desk"), dock = document.getElementById("dock"), live = document.getElementById("live");
  var wins = Array.prototype.slice.call(document.querySelectorAll(".win"));
  var z = 10, opener = {};

  function iconFor(id) { return document.querySelector('.icon[data-open="' + id + '"]'); }
  function title(w) { return w.querySelector(".bar h2").textContent.trim(); }

  function front(w) {
    wins.forEach(function (o) { o.classList.toggle("front", o === w); });
    w.style.zIndex = ++z;
    renderDock();
  }
  function open(id, focus) {
    var w = document.getElementById(id); if (!w) return;
    if (narrow.matches) wins.forEach(function (o) { if (o !== w) o.classList.remove("open"); });
    w.classList.add("open");
    if (!narrow.matches) {
      var maxL = desk.clientWidth - w.offsetWidth - 12, maxT = Math.max(8, window.innerHeight - 32 - w.offsetHeight - 80);
      if (w.offsetLeft > maxL) w.style.left = Math.max(110, maxL) + "px";
      if (w.offsetTop > maxT) w.style.top = maxT + "px";
    }
    front(w);
    if (focus) { w.querySelector(".close").focus(); live.textContent = title(w) + " opened"; }
  }
  function close(w) {
    w.classList.remove("open", "front");
    var top = wins.filter(function (o) { return o.classList.contains("open"); }).sort(function (a, b) { return (+b.style.zIndex || 0) - (+a.style.zIndex || 0); })[0];
    if (top) front(top); else renderDock();
    live.textContent = title(w) + " closed";
    var back = opener[w.id] || iconFor(w.id);
    if (back && back.isConnected) back.focus();
  }
  function renderDock() {
    var openWins = wins.filter(function (w) { return w.classList.contains("open"); });
    dock.innerHTML = openWins.map(function (w) {
      var ic = iconFor(w.id).querySelector(".ic").className;
      return '<button type="button" data-id="' + w.id + '" aria-current="' + (w.classList.contains("front") ? "true" : "false") + '"><span class="' + ic + '" aria-hidden="true"></span><span>' + esc(iconFor(w.id).textContent.trim()) + '</span></button>';
    }).join("");
  }

  document.querySelectorAll(".icon").forEach(function (b) {
    b.addEventListener("click", function () { opener[b.dataset.open] = b; open(b.dataset.open, true); });
  });
  dock.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var w = document.getElementById(b.dataset.id); front(w); w.querySelector(".close").focus();
  });
  wins.forEach(function (w) {
    w.querySelector(".close").addEventListener("click", function () { close(w); });
    w.addEventListener("pointerdown", function () { if (!w.classList.contains("front")) front(w); });
    w.addEventListener("focusin", function () { if (!w.classList.contains("front")) front(w); });
    w.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); close(w); } });

    // Drag by the title bar (wide screens)
    var bar = w.querySelector(".bar"), sx, sy, ox, oy, dragging = false;
    bar.addEventListener("pointerdown", function (e) {
      if (narrow.matches || e.target.closest("button") || e.button !== 0) return;
      dragging = true; w.classList.add("dragging");
      bar.setPointerCapture(e.pointerId);
      sx = e.clientX; sy = e.clientY; ox = w.offsetLeft; oy = w.offsetTop;
    });
    bar.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var maxX = desk.clientWidth - 80, maxY = desk.clientHeight - 40;
      var nx = Math.max(-w.offsetWidth + 120, Math.min(maxX, ox + e.clientX - sx));
      var ny = Math.max(0, Math.min(maxY, oy + e.clientY - sy));
      w.style.left = nx + "px"; w.style.top = ny + "px";
    });
    function end() { dragging = false; w.classList.remove("dragging"); }
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  });

  // Clock in the menu bar
  var clock = document.getElementById("clock");
  function tick() { clock.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  tick(); setInterval(tick, 30000);

  // Content
  document.getElementById("posts").innerHTML = D.posts.slice(0, 8).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a><small>' + esc(p.date) + ' · <span lang="zh-CN">' + esc(p.cats.join(" / ")) + '</span></small></li>';
  }).join("") + '<li><a href="https://www.dryiyang.com/blog/">All ' + D.postCount + ' articles →</a></li>';
  var st = [];
  D.bookStores.forEach(function (r) { r.stores.forEach(function (s) { st.push('<a href="' + esc(s[1]) + '" lang="zh-CN">' + esc(s[0]) + '</a>'); }); });
  document.getElementById("stores").innerHTML = st.join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  // Start with a couple of windows open on wide screens
  if (!narrow.matches) { open("w-services"); open("w-about"); }
})();
