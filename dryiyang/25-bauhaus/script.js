(function () {
  document.documentElement.classList.add("js");
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Shapes: one open at a time
  var shapes = Array.prototype.slice.call(document.querySelectorAll(".shape"));
  function setOpen(target) {
    shapes.forEach(function (s) {
      var open = s === target;
      s.classList.toggle("open", open);
      var b = s.querySelector("button"), p = s.querySelector(".panel");
      b.setAttribute("aria-expanded", open ? "true" : "false");
      p.hidden = !open;
    });
  }
  shapes.forEach(function (s) {
    s.querySelector("button").addEventListener("click", function () {
      var willOpen = !s.classList.contains("open");
      setOpen(willOpen ? s : null);
      if (willOpen && !reduce.matches) {
        var r = s.getBoundingClientRect();
        if (r.top < 70 || r.bottom > window.innerHeight) s.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    });
  });
  setOpen(shapes[0]);

  // Composition reacts to the pointer
  var comp = document.getElementById("comp");
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  comp.parentElement.addEventListener("pointermove", function (e) {
    if (!fine.matches || reduce.matches) return;
    var r = comp.getBoundingClientRect();
    comp.style.setProperty("--px", ((e.clientX - r.left) / r.width - .5).toFixed(3));
    comp.style.setProperty("--py", ((e.clientY - r.top) / r.height - .5).toFixed(3));
  });
  comp.parentElement.addEventListener("pointerleave", function () { comp.style.setProperty("--px", 0); comp.style.setProperty("--py", 0); });

  document.getElementById("posts").innerHTML = D.posts.slice(0, 8).map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><span class="mk" aria-hidden="true"></span><span><b lang="zh-CN">' + esc(p.title) + '</b><small>' + esc(p.date) + ' · <span lang="zh-CN">' + esc(p.cats.join(" / ")) + '</span></small></span></a></li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;
})();
