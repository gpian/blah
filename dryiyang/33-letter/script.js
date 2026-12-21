(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.getElementById("date").textContent = "Boston, " + new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  document.getElementById("clips").innerHTML = D.posts.slice(0, 6).map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a>' + (p.sub ? ' <small lang="zh-CN">— ' + esc(p.sub) + '</small>' : '') + '</li>';
  }).join("");
  document.getElementById("stores").innerHTML = D.bookStores.map(function (r) {
    return '<li>' + esc(r.regionEn) + ': ' + r.stores.map(function (s) { return '<a href="' + esc(s[1]) + '" lang="zh-CN">' + esc(s[0]) + '</a>'; }).join(" · ") + '</li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  var letter = document.getElementById("letter");
  function show(focus) {
    root.classList.remove("opening");
    root.classList.add("opened");
    try { sessionStorage.setItem("dryy-letter-open", "1"); } catch (e) {}
    if (focus) letter.focus();
  }
  function open(focus) {
    if (root.classList.contains("opened") || root.classList.contains("opening")) return;
    if (reduce) { show(focus); return; }
    root.classList.add("opening");
    setTimeout(function () { show(focus); }, 1150);
  }
  document.getElementById("open").addEventListener("click", function () { open(true); });
  document.getElementById("envelope").addEventListener("click", function (e) { if (e.target.id !== "open") open(true); });

  // Skip link and returning visitors go straight to the letter
  document.querySelector(".skip").addEventListener("click", function (e) { e.preventDefault(); show(true); });
  var seen = false;
  try { seen = sessionStorage.getItem("dryy-letter-open") === "1"; } catch (e) {}
  if (seen || location.hash === "#letter") show(false);
})();
