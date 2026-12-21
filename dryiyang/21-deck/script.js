(function () {
  var D = window.DRYY, IMG = "../assets/img/";
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // Content
  document.getElementById("posts").innerHTML = D.posts.slice(0, 6).map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><img src="' + IMG + esc(p.img || "mark.png") + '" alt="" width="72" height="72" loading="lazy"><span><b lang="zh-CN">' +
      esc(p.title) + '</b><small>' + esc(p.date) + '</small></span></a></li>';
  }).join("") + '<li><a href="https://www.dryiyang.com/blog/"><span><b>All ' + D.postCount + ' posts →</b><small>dryiyang.com/blog</small></span></a></li>';
  document.getElementById("vids").innerHTML = D.videos.map(function (v) {
    return '<li><a href="' + esc(v.url) + '"><img src="' + IMG + esc(v.img) + '" alt="" width="320" height="180" loading="lazy"><b lang="zh-CN">' + esc(v.title) + '</b></a></li>';
  }).join("");
  document.getElementById("stores").innerHTML = D.bookStores.map(function (r) {
    return '<div><b>' + esc(r.regionEn) + '</b>' + r.stores.map(function (s) { return '<a href="' + esc(s[1]) + '">' + esc(s[0]) + '</a>'; }).join("") + '</div>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  // Deck
  var slides = Array.prototype.slice.call(document.querySelectorAll(".slide"));
  var N = slides.length, cur = -1;
  var count = document.getElementById("count"), fill = document.getElementById("fill");
  var prev = document.getElementById("prev"), next = document.getElementById("next");
  var live = document.getElementById("live");
  var titles = slides.map(function (s) {
    var h = s.querySelector("h1, h2");
    var t = h ? h.textContent.trim() : "";
    var eb = s.querySelector(".eyebrow");
    if (h && h.classList.contains("sr") && eb) t = eb.textContent.trim();
    return t;
  });
  slides.forEach(function (s, i) {
    s.setAttribute("aria-roledescription", "slide");
    s.setAttribute("aria-label", (i + 1) + " of " + N);
  });

  function parse() {
    var m = /^#\/(\d+)$/.exec(location.hash);
    return m ? Math.min(N, Math.max(1, +m[1])) - 1 : 0;
  }
  function go(i, announce) {
    i = Math.max(0, Math.min(N - 1, i));
    if (i === cur) return;
    slides.forEach(function (s, k) {
      s.classList.toggle("on", k === i);
      s.classList.toggle("prev", k !== i && (k < i));
      s.inert = k !== i;
      if (k === i) s.scrollTop = 0;
    });
    cur = i;
    count.textContent = String(i + 1).padStart(2, "0") + " / " + N;
    fill.style.width = ((i + 1) / N * 100) + "%";
    prev.disabled = i === 0;
    next.disabled = i === N - 1;
    if (location.hash !== "#/" + (i + 1)) history.replaceState(null, "", "#/" + (i + 1));
    if (announce) live.textContent = "Slide " + (i + 1) + " of " + N + ": " + titles[i];
  }
  prev.addEventListener("click", function () { go(cur - 1, true); });
  next.addEventListener("click", function () { go(cur + 1, true); });
  window.addEventListener("hashchange", function () { go(parse(), true); });

  // Overview
  var ov = document.getElementById("overview"), ovBtn = document.getElementById("ov-btn"), grid = document.getElementById("ov-grid");
  var outside = [document.getElementById("deck"), document.querySelector(".top"), document.querySelector(".ctrl")];
  grid.innerHTML = titles.map(function (t, i) {
    return '<li><button type="button" data-i="' + i + '"><span class="n">' + String(i + 1).padStart(2, "0") + '</span><span class="ttl">' + esc(t) + '</span></button></li>';
  }).join("");
  function openOv() {
    ov.hidden = false; ovBtn.setAttribute("aria-expanded", "true");
    outside.forEach(function (el) { el.inert = true; });
    grid.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-current", +b.dataset.i === cur ? "true" : "false"); });
    grid.querySelector('[data-i="' + cur + '"]').focus();
  }
  function closeOv() {
    if (ov.hidden) return;
    ov.hidden = true; ovBtn.setAttribute("aria-expanded", "false");
    outside.forEach(function (el) { el.inert = false; });
    slides.forEach(function (s, k) { s.inert = k !== cur; });
    ovBtn.focus();
  }
  ovBtn.addEventListener("click", function () { ov.hidden ? openOv() : closeOv(); });
  document.getElementById("ov-close").addEventListener("click", closeOv);
  grid.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    go(+b.dataset.i, true); closeOv();
  });

  // Keyboard
  document.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (!ov.hidden) { if (e.key === "Escape" || e.key === "o" || e.key === "O") { e.preventDefault(); closeOv(); } return; }
    switch (e.key) {
      case "ArrowRight": case "PageDown": go(cur + 1, true); break;
      case " ": if (tag === "button" || tag === "a") return; go(cur + (e.shiftKey ? -1 : 1), true); break;
      case "ArrowLeft": case "PageUp": go(cur - 1, true); break;
      case "Home": go(0, true); break;
      case "End": go(N - 1, true); break;
      case "o": case "O": openOv(); break;
      default: return;
    }
    e.preventDefault();
  });

  // Swipe
  var sx = 0, sy = 0, tracking = false;
  var deck = document.getElementById("deck");
  deck.addEventListener("touchstart", function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; tracking = true; }, { passive: true });
  deck.addEventListener("touchend", function (e) {
    if (!tracking) return; tracking = false;
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(cur + (dx < 0 ? 1 : -1), true);
  }, { passive: true });

  go(parse(), false);
})();
