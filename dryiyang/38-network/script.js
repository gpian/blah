(function () {
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("nl").action = D.contact.newsletterAction;

  var en = {};
  D.categories.forEach(function (c) { en[c[1]] = c[0]; });
  var colours = ["#2f6f8f", "#c2554a", "#6a8f3f", "#8a5aa8", "#c78a1c", "#2f8f7f", "#b54a85"];

  // Topics actually used by these posts, most common first
  var counts = {};
  D.posts.forEach(function (p) { p.cats.forEach(function (c) { counts[c] = (counts[c] || 0) + 1; }); });
  var cats = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
  var colourOf = {};
  cats.forEach(function (c, i) { colourOf[c] = colours[i % colours.length]; });

  // ---- List + filter buttons (also the non-graph way in) ----
  var list = document.getElementById("list");
  list.innerHTML = D.posts.map(function (p, i) {
    return '<li data-i="' + i + '"><a href="' + esc(p.url) + '"><img src="../assets/img/' + esc(p.img || "mark.png") + '" alt="" loading="lazy"><span><b lang="zh-CN">' + esc(p.title) + '</b><small>' + esc(p.date) + ' · <span lang="zh-CN">' + esc(p.cats.join(" · ")) + '</span></small></span></a></li>';
  }).join("");
  var topics = document.getElementById("topics");
  topics.innerHTML = '<button type="button" aria-pressed="true" data-cat="">All topics</button>' + cats.map(function (c) {
    return '<button type="button" aria-pressed="false" data-cat="' + esc(c) + '" style="--cc:' + colourOf[c] + '"><span lang="zh-CN">' + esc(c) + '</span> ' + esc(en[c] || "") + ' <small>(' + counts[c] + ')</small></button>';
  }).join("");

  // ---- Force-directed layout (computed once, deterministic) ----
  var W = 800, H = 560;
  var nodes = [], edges = [];
  cats.forEach(function (c, i) {
    var a = i / cats.length * Math.PI * 2;
    nodes.push({ type: "cat", id: c, r: Math.round(24 + Math.sqrt(counts[c]) * 7), x: W / 2 + Math.cos(a) * 160, y: H / 2 + Math.sin(a) * 120 });
  });
  D.posts.forEach(function (p, i) {
    var a = i / D.posts.length * Math.PI * 2 + 0.3;
    nodes.push({ type: "post", id: i, r: 20, x: W / 2 + Math.cos(a) * 260, y: H / 2 + Math.sin(a) * 200 });
    p.cats.forEach(function (c) { edges.push([cats.length + i, cats.indexOf(c)]); });
  });
  for (var it = 0; it < 400; it++) {
    var k = 1 - it / 400;
    nodes.forEach(function (n) { n.vx = 0; n.vy = 0; });
    for (var i = 0; i < nodes.length; i++) for (var j = i + 1; j < nodes.length; j++) {
      var a = nodes[i], b = nodes[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy + 0.01, d = Math.sqrt(d2);
      var min = a.r + b.r + 18, f = 2600 / d2 + (d < min ? (min - d) * 0.5 : 0);
      a.vx -= dx / d * f; a.vy -= dy / d * f; b.vx += dx / d * f; b.vy += dy / d * f;
    }
    edges.forEach(function (e) {
      var a = nodes[e[0]], b = nodes[e[1]], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 110) * 0.04;
      a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
    });
    nodes.forEach(function (n) {
      n.vx += (W / 2 - n.x) * 0.006; n.vy += (H / 2 - n.y) * 0.008;
      n.x += Math.max(-20, Math.min(20, n.vx)) * k; n.y += Math.max(-20, Math.min(20, n.vy)) * k;
      n.x = Math.max(n.r + 6, Math.min(W - n.r - 6, n.x)); n.y = Math.max(n.r + 6, Math.min(H - n.r - 6, n.y));
    });
  }

  // Stretch the settled layout to fill the canvas
  (function fit() {
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, pad = 56;
    nodes.forEach(function (n) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); });
    var sx = (W - pad * 2) / Math.max(1, x1 - x0), sy = (H - pad * 2) / Math.max(1, y1 - y0);
    nodes.forEach(function (n) { n.x = pad + (n.x - x0) * sx; n.y = pad + (n.y - y0) * sy; });
  })();

  // ---- Render SVG ----
  var svg = document.getElementById("graph");
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  var gE = el("g", {}, svg), gN = el("g", {}, svg), gT = el("g", {}, svg);
  var edgeEls = edges.map(function (e) {
    return el("line", { class: "edge", x1: nodes[e[0]].x, y1: nodes[e[0]].y, x2: nodes[e[1]].x, y2: nodes[e[1]].y }, gE);
  });
  var nodeEls = nodes.map(function (n, idx) {
    var g = el("g", { class: n.type, transform: "translate(" + n.x.toFixed(1) + "," + n.y.toFixed(1) + ")" }, gN);
    if (n.type === "cat") {
      g.style.setProperty("--cc", colourOf[n.id]);
      el("circle", { r: n.r }, g);
      el("text", { y: 0 }, g).textContent = n.id;
      el("text", { y: n.r + 14, class: "en" }, g).textContent = en[n.id] || "";
    } else {
      var p = D.posts[n.id];
      el("circle", { r: n.r }, g);
      el("image", { href: "../assets/img/" + (p.img || "mark.png"), x: -n.r + 3, y: -n.r + 3, width: (n.r - 3) * 2, height: (n.r - 3) * 2, preserveAspectRatio: "xMidYMid slice" }, g);
    }
    return g;
  });

  // Tooltip for post titles
  var tipBg = el("rect", { class: "tip-bg", rx: 6, ry: 6, visibility: "hidden" }, gT);
  var tip = el("text", { class: "tip", visibility: "hidden" }, gT);
  function showTip(n) {
    tip.textContent = D.posts[n.id].title;
    var x = Math.min(Math.max(n.x, 120), W - 120), y = n.y - n.r - 14;
    if (y < 24) y = n.y + n.r + 24;
    tip.setAttribute("x", x); tip.setAttribute("y", y); tip.setAttribute("text-anchor", "middle");
    tip.setAttribute("visibility", "visible");
    var bb = tip.getBBox();
    tipBg.setAttribute("x", bb.x - 8); tipBg.setAttribute("y", bb.y - 5); tipBg.setAttribute("width", bb.width + 16); tipBg.setAttribute("height", bb.height + 10);
    tipBg.setAttribute("visibility", "visible");
  }
  function hideTip() { tip.setAttribute("visibility", "hidden"); tipBg.setAttribute("visibility", "hidden"); }

  // ---- Filtering ----
  var status = document.getElementById("status");
  var current = "";
  function filter(cat) {
    current = cat;
    topics.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.cat === cat)); });
    svg.classList.toggle("filtered", !!cat);
    var hc = cat ? colourOf[cat] : "";
    svg.style.setProperty("--hc", hc);
    var n = 0;
    D.posts.forEach(function (p, i) {
      var hot = !!cat && p.cats.indexOf(cat) > -1;
      if (hot) n++;
      nodeEls[cats.length + i].classList.toggle("hot", hot);
      var li = list.children[i];
      li.classList.toggle("hot", hot);
      li.hidden = !!cat && !hot;
    });
    cats.forEach(function (c, i) { nodeEls[i].classList.toggle("on", c === cat); });
    edges.forEach(function (e, i) { edgeEls[i].classList.toggle("hot", !!cat && cats[e[1]] === cat); });
    status.textContent = cat ? n + " articles about " + (en[cat] || cat) : "Showing all " + D.posts.length + " articles";
  }
  topics.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (b) filter(b.dataset.cat === current ? "" : b.dataset.cat);
  });
  nodes.forEach(function (n, i) {
    var g = nodeEls[i];
    if (n.type === "cat") g.addEventListener("click", function () { filter(current === n.id ? "" : n.id); });
    else {
      g.addEventListener("mouseenter", function () { showTip(n); list.children[n.id].classList.add("hot"); });
      g.addEventListener("mouseleave", function () { hideTip(); if (!current || D.posts[n.id].cats.indexOf(current) < 0) list.children[n.id].classList.remove("hot"); });
      g.addEventListener("click", function () { window.open(D.posts[n.id].url, "_blank", "noopener"); });
    }
  });
  // Hovering a list item shows where it sits on the map
  Array.prototype.forEach.call(list.children, function (li) {
    var n = nodes[cats.length + +li.dataset.i];
    li.addEventListener("mouseenter", function () { showTip(n); });
    li.addEventListener("mouseleave", hideTip);
  });

  // Gentle breathing motion of the whole map
  if (!reduce) {
    var t0 = performance.now();
    (function float() {
      var t = (performance.now() - t0) / 1000;
      nodes.forEach(function (n, i) {
        var ox = Math.sin(t * 0.6 + i) * 2.2, oy = Math.cos(t * 0.5 + i * 1.3) * 2.2;
        n.dx = ox; n.dy = oy;
        nodeEls[i].setAttribute("transform", "translate(" + (n.x + ox).toFixed(1) + "," + (n.y + oy).toFixed(1) + ")");
      });
      edges.forEach(function (e, i) {
        var a = nodes[e[0]], b = nodes[e[1]];
        edgeEls[i].setAttribute("x1", (a.x + a.dx).toFixed(1)); edgeEls[i].setAttribute("y1", (a.y + a.dy).toFixed(1));
        edgeEls[i].setAttribute("x2", (b.x + b.dx).toFixed(1)); edgeEls[i].setAttribute("y2", (b.y + b.dy).toFixed(1));
      });
      requestAnimationFrame(float);
    })();
  }
  filter("");
})();
