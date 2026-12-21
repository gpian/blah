(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Word-by-word reveal tied to scroll position
  var rv = document.getElementById("reveal");
  var text = rv.textContent;
  rv.innerHTML = '<span class="sr">' + esc(text) + '</span>' + text.split(/(\s+)/).map(function (t) {
    return /\s+/.test(t) ? t : '<span class="w" aria-hidden="true">' + esc(t) + '</span>';
  }).join("");
  var words = rv.querySelectorAll(".w");
  function lit() {
    if (reduce.matches) { words.forEach(function (w) { w.classList.add("lit"); }); return; }
    var r = rv.getBoundingClientRect(), vh = window.innerHeight;
    // 0 when the paragraph top hits 85% of the viewport, 1 when its bottom reaches 45%
    var start = vh * .85, end = vh * .45;
    var p = (start - r.top) / ((start - end) + r.height);
    p = Math.max(0, Math.min(1, p));
    var n = Math.round(p * words.length);
    words.forEach(function (w, i) { w.classList.toggle("lit", i < n); });
  }
  var ticking = false;
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; lit(); }); } }, { passive: true });
  window.addEventListener("resize", lit);
  lit();

  // Glass glow follows the pointer; tiles tilt slightly
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  document.querySelectorAll(".glass").forEach(function (el) {
    el.addEventListener("pointermove", function (e) {
      if (!fine.matches) return;
      var r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      el.style.setProperty("--mx", x + "px"); el.style.setProperty("--my", y + "px");
      if (el.classList.contains("tile") && !reduce.matches) {
        el.style.setProperty("--ry", ((x / r.width) - .5) * 6 + "deg");
        el.style.setProperty("--rx", (.5 - (y / r.height)) * 6 + "deg");
      }
    });
    el.addEventListener("pointerleave", function () {
      el.style.removeProperty("--mx"); el.style.removeProperty("--my");
      el.style.removeProperty("--rx"); el.style.removeProperty("--ry");
    });
  });

  document.getElementById("posts").innerHTML = D.wechatPosts.concat(D.posts.slice(0, 3)).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a></li>';
  }).join("") + '<li><a href="https://www.dryiyang.com/blog/">All ' + D.postCount + ' articles on the blog</a></li>';
  document.getElementById("nl").action = D.contact.newsletterAction;
})();
