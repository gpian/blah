(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");

  // Split headings into letters for the rise-in (full text stays readable via aria-label on a span)
  document.querySelectorAll(".split").forEach(function (el) {
    var text = el.textContent, i = 0;
    el.innerHTML = '<span class="sr">' + esc(text) + '</span><span aria-hidden="true">' + text.split(" ").map(function (w) {
      return '<span class="wd">' + w.split("").map(function (c) { return '<span class="ch" style="--i:' + (i++) + '">' + esc(c) + '</span>'; }).join("") + '</span>';
    }).join(" ") + '</span>';
  });

  // Marquees: constant drift plus a boost from scroll velocity
  var rows = Array.prototype.slice.call(document.querySelectorAll(".mq")).map(function (mq) {
    var inner = mq.querySelector(".mq-in");
    inner.innerHTML += inner.innerHTML; // duplicate for a seamless loop
    return { inner: inner, dir: +mq.dataset.dir, x: 0 };
  });
  var lastY = window.scrollY, vel = 0;
  function loop() {
    var y = window.scrollY;
    vel = vel * 0.9 + (y - lastY) * 0.1; lastY = y;
    rows.forEach(function (r) {
      var half = r.inner.scrollWidth / 2;
      r.x -= r.dir * (0.6 + Math.min(12, Math.abs(vel) * 0.35));
      if (r.x <= -half) r.x += half;
      if (r.x > 0) r.x -= half;
      r.inner.style.transform = "translate3d(" + r.x + "px,0,0)";
    });
    raf = requestAnimationFrame(loop);
  }
  var raf = 0;
  function startStop() {
    cancelAnimationFrame(raf);
    if (reduce.matches) rows.forEach(function (r) { r.inner.style.transform = "none"; });
    else raf = requestAnimationFrame(loop);
  }
  startStop();
  if (reduce.addEventListener) reduce.addEventListener("change", startStop);

  // Magnetic button
  var mag = document.querySelector(".magnet");
  mag.addEventListener("pointermove", function (e) {
    if (!fine.matches || reduce.matches) return;
    var r = mag.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    mag.style.transform = "translate(" + dx * 0.3 + "px," + dy * 0.3 + "px)";
    mag.firstElementChild.style.transform = "translate(" + dx * 0.15 + "px," + dy * 0.15 + "px)";
  });
  mag.addEventListener("pointerleave", function () { mag.style.transform = ""; mag.firstElementChild.style.transform = ""; });

  // Posts with a floating image on hover
  document.getElementById("posts").innerHTML = D.posts.slice(0, 7).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" data-img="../assets/img/' + esc(p.img || "mark.png") + '"><b lang="zh-CN">' + esc(p.title) + '</b><small>' + esc(p.date) + '</small></a></li>';
  }).join("");
  var hi = document.getElementById("hover-img");
  document.querySelectorAll(".posts a").forEach(function (a) {
    a.addEventListener("mouseenter", function () { if (!fine.matches) return; hi.src = a.dataset.img; hi.classList.add("on"); });
    a.addEventListener("mouseleave", function () { hi.classList.remove("on"); });
    a.addEventListener("mousemove", function (e) {
      var tilt = reduce.matches ? "" : " rotate(" + Math.max(-8, Math.min(8, (e.movementX || 0))) + "deg)";
      hi.style.transform = "translate(" + (e.clientX + 30) + "px," + (e.clientY - 110) + "px)" + tilt;
    });
  });

  document.getElementById("nl").action = D.contact.newsletterAction;
})();
