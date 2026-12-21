(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.getElementById("posts").innerHTML = D.posts.slice(0, 5).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a><small>' + esc(p.date) + '</small></li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  var secs = {};
  document.querySelectorAll(".sec").forEach(function (s) { secs[s.id] = s; });
  var objs = document.querySelectorAll(".obj");
  var chips = document.querySelectorAll(".objlist a");
  var cap = document.getElementById("cap");
  var back = document.getElementById("back");
  var defaultCap = cap.textContent;

  function open(id, focus) {
    if (!secs[id]) id = "welcome";
    Object.keys(secs).forEach(function (k) { secs[k].classList.toggle("show", k === id); });
    objs.forEach(function (o) { o.classList.toggle("active", o.dataset.sec === id); });
    chips.forEach(function (c) { if (c.getAttribute("href") === "#" + id) c.setAttribute("aria-current", "true"); else c.removeAttribute("aria-current"); });
    back.parentNode.hidden = id === "welcome";
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
    if (focus) {
      var h = secs[id].querySelector("h2");
      h.focus({ preventScroll: true });
      // On narrow screens the panel sits below the room: bring it into view
      if (window.matchMedia("(max-width: 900px)").matches) secs[id].scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute("href").slice(1);
    if (!secs[id]) return;
    e.preventDefault();
    open(id, true);
  });

  // Hover / focus caption over the room
  objs.forEach(function (o) {
    function on() { cap.textContent = o.getAttribute("aria-label"); }
    function off() { cap.textContent = defaultCap; }
    o.addEventListener("mouseenter", on); o.addEventListener("focus", on);
    o.addEventListener("mouseleave", off); o.addEventListener("blur", off);
  });

  open((location.hash || "#welcome").slice(1), false);
})();
