(function () {
  var D = window.DRYY;
  var IMG = "../assets/img/";
  var root = document.documentElement;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // Invert toggle
  var inv = document.getElementById("inv");
  function syncInv() { inv.setAttribute("aria-pressed", root.classList.contains("inv") ? "true" : "false"); }
  syncInv();
  inv.addEventListener("click", function () {
    root.classList.toggle("inv");
    try { localStorage.setItem("dryy-brut-inv", root.classList.contains("inv") ? "1" : "0"); } catch (e) {}
    syncInv();
  });

  // Posts and videos
  function row(item, sub, meta) {
    var img = item.img ? IMG + item.img : IMG + "mark.png";
    return '<li><a href="' + esc(item.url) + '" data-img="' + esc(img) + '">' +
      '<span><span class="pt" lang="zh-CN">' + esc(item.title) + '</span>' +
      (sub ? '<span class="ps" lang="zh-CN">' + esc(sub) + '</span>' : '') + '</span>' +
      '<span class="pd">' + esc(meta) + '</span>' +
      '<img class="thumb" src="' + esc(img) + '" alt="" loading="lazy" width="320" height="180"></a></li>';
  }
  document.getElementById("posts").innerHTML = D.posts.map(function (p) {
    return row(p, p.sub, p.date + " · " + p.cats.join(" / "));
  }).join("");
  document.getElementById("videos").innerHTML = D.videos.map(function (v) {
    return row(v, "", "Video");
  }).join("");

  // Book stores
  document.getElementById("stores").innerHTML = D.bookStores.map(function (r) {
    return '<div><h3>' + esc(r.regionEn) + ' / <span lang="zh-CN">' + esc(r.region) + '</span></h3><ul>' +
      r.stores.map(function (s) { return '<li><a href="' + esc(s[1]) + '">' + esc(s[0]) + '</a></li>'; }).join("") +
      '</ul></div>';
  }).join("") + '<div><h3>Reviews</h3><ul><li><a href="' + esc(D.doubanUrl) + '">Douban <span lang="zh-CN">豆瓣</span></a></li></ul></div>';

  // Cursor-following preview (fine pointers only)
  var peek = document.getElementById("peek");
  var fine = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 861px)");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var x = 0, y = 0, raf = 0;
  function place() { raf = 0; peek.style.transform = "translate(" + (x + 24) + "px," + (y - 90) + "px)" + (reduce.matches ? "" : " rotate(-3deg)"); }
  document.querySelectorAll(".posts a").forEach(function (a) {
    a.addEventListener("mouseenter", function () {
      if (!fine.matches) return;
      peek.src = a.getAttribute("data-img");
      peek.classList.add("on");
    });
    a.addEventListener("mouseleave", function () { peek.classList.remove("on"); });
    a.addEventListener("mousemove", function (e) {
      x = e.clientX; y = e.clientY;
      if (!raf) raf = requestAnimationFrame(place);
    });
  });

  // Newsletter
  var nl = document.getElementById("nl");
  nl.action = D.contact.newsletterAction;

  // Copy WeChat ID
  var toast = document.getElementById("toast"), tt;
  function say(msg) {
    toast.textContent = msg; toast.classList.add("on");
    clearTimeout(tt); tt = setTimeout(function () { toast.classList.remove("on"); }, 2200);
  }
  document.querySelectorAll(".copy").forEach(function (b) {
    b.addEventListener("click", function () {
      var v = b.getAttribute("data-copy");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(v).then(function () { say("Copied WeChat ID: " + v); }, function () { say("WeChat ID: " + v); });
      } else { say("WeChat ID: " + v); }
    });
  });
})();
