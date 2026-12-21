(function () {
  var root = document.documentElement;
  root.classList.add("js");
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // Edition toggle
  var btns = document.querySelectorAll(".ed button");
  function setEd(ed, save) {
    if (ed === "zh") root.setAttribute("data-ed", "zh"); else root.removeAttribute("data-ed");
    root.lang = ed === "zh" ? "zh-CN" : "en";
    btns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.ed === ed ? "true" : "false"); });
    if (save) { try { localStorage.setItem("dryy-bs-ed", ed); } catch (e) {} }
    renderDate(ed);
  }
  btns.forEach(function (b) { b.addEventListener("click", function () { setEd(b.dataset.ed, true); }); });

  // Dateline: today's date in the chosen edition
  var today = document.getElementById("today");
  function renderDate(ed) {
    var d = new Date();
    try {
      today.textContent = ed === "zh"
        ? d.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" })
        : d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    } catch (e) { today.textContent = d.toDateString(); }
  }
  setEd(root.getAttribute("data-ed") === "zh" ? "zh" : "en", false);

  // Index of articles
  document.getElementById("idx").innerHTML = D.posts.map(function (p) {
    return '<li><a href="' + esc(p.url) + '"><span class="t" lang="zh-CN">' + esc(p.title) + '</span>' +
      '<span class="leader" aria-hidden="true"></span><span class="d">' + esc(p.date) + '</span></a>' +
      (p.sub ? '<span class="s" lang="zh-CN">' + esc(p.sub) + '</span>' : '') +
      '<span class="c" lang="zh-CN">' + esc(p.cats.join(" · ")) + '</span></li>';
  }).join("");

  // Where to buy
  var all = [];
  D.bookStores.forEach(function (r) { r.stores.forEach(function (s) { all.push('<a href="' + esc(s[1]) + '" lang="zh-CN">' + esc(s[0]) + '</a>'); }); });
  all.push('<a href="' + esc(D.doubanUrl) + '" lang="zh-CN">豆瓣</a>');
  document.getElementById("stores").innerHTML = all.join(" · ");

  document.getElementById("nl").action = D.contact.newsletterAction;
  document.getElementById("print").addEventListener("click", function () { window.print(); });
})();
