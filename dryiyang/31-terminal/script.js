(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Fill the dynamic lists in the document sections
  document.getElementById("posts").innerHTML = D.posts.map(function (p) {
    return '<li><span class="d">' + esc(p.date) + '</span><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a></li>';
  }).join("");
  document.getElementById("videos").innerHTML = D.videos.map(function (v) {
    return '<li><span class="d">video</span><a href="' + esc(v.url) + '" lang="zh-CN">' + esc(v.title) + '</a></li>';
  }).join("");
  document.getElementById("stores").innerHTML = D.bookStores.map(function (r) {
    return '<div><b>' + esc(r.regionEn) + ':</b> ' + r.stores.map(function (s) { return '<a href="' + esc(s[1]) + '" lang="zh-CN">' + esc(s[0]) + '</a>'; }).join(" · ") + '</div>';
  }).join("") + '<div><b>Reviews:</b> <a href="' + esc(D.doubanUrl) + '" lang="zh-CN">豆瓣</a></div>';
  document.getElementById("nl").action = D.contact.newsletterAction;

  var docs = {};
  document.querySelectorAll("#docs section[data-cmd]").forEach(function (s) { docs[s.dataset.cmd] = s; });

  var out = document.getElementById("out");
  var input = document.getElementById("cmd");
  var form = document.getElementById("prompt");
  var status = document.createElement("p");
  status.className = "sr"; status.setAttribute("role", "status");
  document.body.appendChild(status);

  var help = [
    ["about", "who I am and how I work"],
    ["services", "what I offer"],
    ["groups", "groups I have run"],
    ["approach", "methods, and a supervisor’s words"],
    ["voices", "what clients have said"],
    ["blog", "recent articles (Chinese)"],
    ["videos", "talks and videos"],
    ["book", "《我的孩子抑郁了，我却以为他只是不开心》"],
    ["contact", "phone, email, WeChat"],
    ["subscribe", "newsletter sign-up"],
    ["lang zh", "中文简介"],
    ["clear", "clear the screen"]
  ];
  var names = help.map(function (h) { return h[0].split(" ")[0]; }).concat(["help", "lang"]);
  var aliases = { whoami: "about", ls: "services", mail: "contact", email: "contact", news: "subscribe", zh: "lang", "中文": "lang", "?": "help", man: "help" };

  // Command chips for people who would rather click
  var chips = document.getElementById("chips");
  chips.innerHTML = ["help"].concat(help.map(function (h) { return h[0]; })).map(function (c) {
    return '<button type="button" data-run="' + esc(c) + '">' + esc(c) + '</button>';
  }).join("");
  chips.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-run]");
    if (b) run(b.dataset.run, true);
  });

  var history = [], hIdx = 0;

  function block(cmd, html) {
    var div = document.createElement("div");
    div.className = "blk";
    div.setAttribute("tabindex", "-1");
    div.innerHTML = '<p class="echo"><span aria-hidden="true">$ </span><b>' + esc(cmd) + '</b></p>' + html;
    out.appendChild(div);
    return div;
  }

  function run(raw, fromClick) {
    var cmd = raw.trim();
    if (!cmd) return;
    history.push(cmd); hIdx = history.length;
    var key = cmd.toLowerCase().split(/\s+/)[0];
    key = aliases[key] || key;
    if (key === "clear" || key === "cls") { out.innerHTML = ""; status.textContent = "Screen cleared."; if (fromClick) input.focus(); return; }
    var html, label;
    if (key === "help") {
      html = '<table class="ls"><caption class="sr">Available commands</caption><tbody>' + help.map(function (h) {
        return '<tr><th scope="row"><button type="button" class="linkish" data-run="' + esc(h[0]) + '">' + esc(h[0]) + '</button></th><td' + (/[\u4e00-\u9fff]/.test(h[1]) ? ' lang="zh-CN"' : '') + '>' + esc(h[1]) + '</td></tr>';
      }).join("") + '</tbody></table><p class="muted">Tab completes, ↑ ↓ walk through history.</p>';
      label = "help";
    } else if (key === "sudo") {
      html = '<p>No special permission needed here. Everyone is welcome — try <code>contact</code>.</p>';
      label = "sudo";
    } else if (key === "lang" && /\ben\b/i.test(cmd)) {
      html = '<p>Already speaking English. For Chinese, run <code>lang zh</code>.</p>'; label = "lang";
    } else if (docs[key]) {
      var clone = docs[key].cloneNode(true);
      clone.removeAttribute("aria-labelledby");
      clone.querySelectorAll("[id]").forEach(function (n) { n.id = n.id + "-" + history.length; });
      var lbl = clone.querySelector("label[for]");
      if (lbl) lbl.htmlFor = lbl.htmlFor + "-" + history.length;
      html = clone.innerHTML; label = key;
    } else {
      var guess = names.filter(function (n) { return n.indexOf(key.slice(0, 2)) === 0; })[0];
      html = '<p class="err">command not found: ' + esc(cmd) + '</p><p class="muted">' + (guess ? 'Did you mean <code>' + esc(guess) + '</code>? ' : '') + 'Type <code>help</code> to see everything.</p>';
      label = "error";
    }
    var b = block(cmd, html);
    var f = b.querySelector("form.nl");
    if (f) f.action = D.contact.newsletterAction;
    status.textContent = label === "error" ? "Command not found. Type help." : "Showing " + label + ".";
    b.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    if (fromClick) b.focus({ preventScroll: true });
    if (key !== "help" && key !== "sudo" && label !== "error" && history.length) {
      try { window.history.replaceState(null, "", "#" + key); } catch (e) {}
    }
  }

  out.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-run]");
    if (b) run(b.dataset.run, true);
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var v = input.value; input.value = "";
    run(v, false);
    form.scrollIntoView({ block: "nearest" });
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowUp" && history.length) {
      e.preventDefault(); hIdx = Math.max(0, hIdx - 1); input.value = history[hIdx];
    } else if (e.key === "ArrowDown" && history.length) {
      e.preventDefault(); hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] || "";
    } else if (e.key === "Tab" && input.value.trim()) {
      var v = input.value.trim().toLowerCase();
      var m = names.filter(function (n) { return n.indexOf(v) === 0; });
      if (m.length === 1) { e.preventDefault(); input.value = m[0]; }
      else if (m.length > 1) { e.preventDefault(); status.textContent = "Options: " + m.join(", "); block(input.value, '<p class="muted">' + m.map(esc).join("   ") + '</p>'); }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault(); out.innerHTML = "";
    }
  });

  // Click anywhere empty in the terminal to focus the prompt (without stealing text selection)
  document.querySelector(".term").addEventListener("mouseup", function (e) {
    if (window.getSelection().toString()) return;
    if (e.target.closest("a, button, input, label, select, textarea")) return;
    input.focus({ preventScroll: true });
  });

  // Start: run the command in the URL hash, or show a short greeting
  var start = (location.hash || "").slice(1);
  if (start && docs[start]) run(start, false);
  else run("about", false);
  window.scrollTo(0, 0);
})();
