(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var root = document.documentElement;

  // Mark each language span so assistive tech pronounces it correctly
  document.querySelectorAll(".zh").forEach(function (n) { if (!n.hasAttribute("lang")) n.setAttribute("lang", "zh-CN"); });
  document.querySelectorAll(".en").forEach(function (n) { if (!n.hasAttribute("lang")) n.setAttribute("lang", "en"); });

  document.getElementById("posts").innerHTML = D.posts.slice(0, 5).map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><img src="../assets/img/' + esc(p.img || "mark.png") + '" alt="" loading="lazy"><span><b lang="zh-CN">' + esc(p.title) + '</b><small>' + esc(p.date) + '</small></span></a></li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;

  // Language toggle
  var langBtn = document.getElementById("lang");
  function setLang(l) {
    if (l === "zh") { root.dataset.lang = "zh"; root.lang = "zh-CN"; } else { delete root.dataset.lang; root.lang = "en"; }
    document.querySelector('#nl input[name="locale"]').value = l === "zh" ? "zh" : "en";
    try { localStorage.setItem("dryy-soft-lang", l); } catch (e) {}
    updateStatus();
  }
  langBtn.addEventListener("click", function () { setLang(root.dataset.lang === "zh" ? "en" : "zh"); });

  // Audience filter
  var seg = document.getElementById("seg");
  var items = Array.prototype.slice.call(document.querySelectorAll("#svc li"));
  var status = document.getElementById("for-status");
  var current = "all";
  function updateStatus() {
    if (current === "all") { status.textContent = ""; return; }
    var n = items.filter(function (li) { return li.classList.contains("match"); }).length;
    status.textContent = root.dataset.lang === "zh" ? n + " 项服务适合你" : n + " services highlighted for you";
  }
  function pick(aud) {
    current = aud;
    seg.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.aud === aud)); });
    items.forEach(function (li) {
      var on = aud === "all" || li.dataset.aud.split(" ").indexOf(aud) > -1;
      li.classList.toggle("match", aud !== "all" && on);
      li.classList.toggle("dim", !on);
    });
    updateStatus();
  }
  seg.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-aud]");
    if (b) pick(b.dataset.aud);
  });
})();
