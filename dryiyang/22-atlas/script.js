(function () {
  document.documentElement.classList.add("js");
  var D = window.DRYY;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // Map projection must match the generated dot grid: lon -135..155, lat 72..-8, step 1.8
  function xy(lon, lat) { return [(lon + 135) / 1.8, (72 - lat) / 1.8]; }
  function pct(p) { return [(p[0] + 1) / 163 * 100, (p[1] + 1) / 46 * 100]; }

  var STOPS = [
    { id: "wuhan", place: "Wuhan", zh: "武汉", ll: [114.31, 30.59], coord: "30.59° N, 114.31° E", era: "Undergraduate",
      title: "Law and psychology", zhLine: "武汉大学法学、华中师范大学心理学双学士",
      body: "Double bachelor’s degrees: law at Wuhan University and psychology at Central China Normal University." },
    { id: "oxford", place: "Oxford", zh: "牛津", ll: [-1.26, 51.75], coord: "51.75° N, 1.26° W", era: "Master’s",
      title: "MSc, University of Oxford", zhLine: "牛津大学实验心理学硕士",
      body: "A master’s degree in experimental psychology from the University of Oxford." },
    { id: "ithaca", place: "Ithaca", zh: "康奈尔", ll: [-76.5, 42.44], coord: "42.44° N, 76.50° W", era: "Doctorate", side: "left",
      title: "Ph.D., Cornell University", zhLine: "康奈尔大学发展心理学博士",
      body: "A doctorate in developmental psychology from Cornell University." },
    { id: "boston", place: "Boston", zh: "波士顿", ll: [-71.06, 42.36], coord: "42.36° N, 71.06° W", era: "Postdoc & practice",
      title: "Harvard Medical School", zhLine: "哈佛大学医学院教学医院临床心理学博士后",
      body: "Postdoc at Harvard Medical School. At Massachusetts Mental Health Center / Beth Israel Deaconess Medical Center and later Cambridge Health Alliance, intense training in CBT for Psychosis, DBT for Borderline Personality Disorder, and short-term psychodynamic psychotherapy for Anxiety Disorders. Today: licensed in Massachusetts, and Director of China Psychoeducation at Center for Cross Cultural Student Emotional Wellness." },
    { id: "california", place: "California", zh: "加州", ll: [-120, 36.8], coord: "Licensed in California", era: "Licensure", side: "below",
      title: "Licensed in California, too", zhLine: "持有麻州和加州执照",
      body: "Licensed in Massachusetts and California, providing evaluation, diagnosis, and personalized treatment through a secure, HIPAA-compliant live video-conferencing platform." },
    { id: "china", place: "China", zh: "中国", ll: [116.4, 39.9], coord: "Beijing · Guangzhou · Wuhan", era: "Talks, writing & service", from: 3,
      title: "Back to China, in two languages", zhLine: "曾受邀在清华大学、北京十一学校、华南师大附中等学校做演讲",
      body: "Invited talks at schools in Beijing and Guangzhou; the WeChat Official Account “杨意谈心” (ID: DrYiYang); and, during the Wuhan outbreak, serving as a supervisor on a 24-hour supervised hotline staffed by counselors from China, the US, and Canada for medical staff, patients, and families." }
  ];

  var stopsEl = document.getElementById("stops"), card = document.getElementById("card");
  var pins = document.getElementById("pins"), arcs = document.getElementById("arcs");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var cur = -1;

  STOPS.forEach(function (s, i) {
    s.p = xy(s.ll[0], s.ll[1]);
    var pc = pct(s.p);
    var pin = document.createElement("div");
    pin.className = "pin" + (s.side ? " pin--" + s.side : "");
    pin.style.left = pc[0] + "%"; pin.style.top = pc[1] + "%";
    pin.innerHTML = '<i></i><span>' + esc(s.place) + ' <b lang="zh-CN">' + esc(s.zh) + '</b></span>';
    pin.addEventListener("click", function () { stopPlay(); select(i); });
    pins.appendChild(pin); s.pin = pin;

    var li = document.createElement("li");
    li.innerHTML = '<button type="button"><span class="n">' + String(i + 1).padStart(2, "0") + '</span><span class="pl">' + esc(s.place) + '</span><span class="er">' + esc(s.era) + '</span></button>';
    li.firstChild.addEventListener("click", function () { stopPlay(); select(i); });
    stopsEl.appendChild(li); s.btn = li.firstChild;

    if (i > 0) {
      var a = STOPS[s.from != null ? s.from : i - 1].p, b = s.p;
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      var cy = Math.max(-0.5, my - Math.min(18, dist * 0.32));
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M" + a[0] + " " + a[1] + " Q" + mx + " " + cy + " " + b[0] + " " + b[1]);
      path.setAttribute("class", "arc");
      arcs.appendChild(path);
      var len = path.getTotalLength();
      path.style.strokeDasharray = len + " " + len;
      path.style.strokeDashoffset = len;
      s.arc = path; s.len = len;
    }
  });

  var map = document.getElementById("map"), narrow = window.matchMedia("(max-width: 900px)");
  function pan() {
    if (!narrow.matches || cur < 0) { map.style.removeProperty("--shift"); return; }
    var W = map.clientWidth, H = map.clientHeight, inner = H * 163 / 46;
    var x = pct(STOPS[cur].p)[0] / 100 * inner;
    var left = Math.min(0, Math.max(W - inner, W / 2 - x));
    map.style.setProperty("--shift", left + "px");
  }
  window.addEventListener("resize", pan);
  function select(i) {
    cur = i;
    var s = STOPS[i];
    pan();
    STOPS.forEach(function (t, k) {
      t.btn.setAttribute("aria-current", k === i ? "step" : "false");
      t.pin.classList.toggle("on", k === i);
      t.pin.classList.toggle("seen", k <= i);
      if (t.arc) {
        var show = k <= i;
        t.arc.classList.toggle("now", k === i);
        if (reduce.matches) t.arc.style.transition = "none";
        else t.arc.style.transition = "";
        t.arc.style.strokeDashoffset = show ? 0 : t.len;
      }
    });
    card.innerHTML = '<p class="coord">' + esc(s.coord) + ' · ' + esc(s.era) + '</p>' +
      '<h3>' + esc(s.title) + '</h3>' +
      '<p class="zh" lang="zh-CN">' + esc(s.zhLine) + '</p>' +
      '<p>' + esc(s.body).replace(/“杨意谈心”/, '“<span lang="zh-CN">杨意谈心</span>”') + '</p>' +
      '<div class="card-nav"><button type="button" data-d="-1"' + (i === 0 ? " disabled" : "") + '>← Previous</button>' +
      '<button type="button" data-d="1"' + (i === STOPS.length - 1 ? " disabled" : "") + '>Next →</button></div>';
  }
  card.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-d]"); if (!b) return;
    stopPlay(); select(cur + (+b.dataset.d));
    var target = card.querySelector('button[data-d="' + b.dataset.d + '"]:not([disabled])') || card.querySelector("button:not([disabled])");
    if (target) target.focus();
  });

  // Arrow keys inside the stops list
  stopsEl.addEventListener("keydown", function (e) {
    var k = e.key, i = STOPS.findIndex(function (s) { return s.btn === document.activeElement; });
    if (i < 0) return;
    var n = k === "ArrowDown" || k === "ArrowRight" ? i + 1 : k === "ArrowUp" || k === "ArrowLeft" ? i - 1 : k === "Home" ? 0 : k === "End" ? STOPS.length - 1 : null;
    if (n == null) return;
    e.preventDefault();
    n = Math.max(0, Math.min(STOPS.length - 1, n));
    STOPS[n].btn.focus(); stopPlay(); select(n);
  });

  // Play the route
  var play = document.getElementById("play"), timer = 0;
  function stopPlay() { clearInterval(timer); timer = 0; play.setAttribute("aria-pressed", "false"); play.textContent = "▶ Play the route"; }
  play.addEventListener("click", function () {
    if (timer) { stopPlay(); return; }
    play.setAttribute("aria-pressed", "true"); play.textContent = "❚❚ Pause";
    if (cur >= STOPS.length - 1) { STOPS.forEach(function (t) { if (t.arc) { t.arc.style.transition = "none"; t.arc.style.strokeDashoffset = t.len; } }); arcs.getBoundingClientRect(); select(0); }
    else select(cur + 1);
    timer = setInterval(function () {
      if (cur >= STOPS.length - 1) { stopPlay(); return; }
      select(cur + 1);
    }, 2600);
  });

  select(0);

  // Content
  document.getElementById("wx").innerHTML = D.wechatPosts.map(function (p) {
    return '<li><a href="' + esc(p.url) + '" lang="zh-CN">' + esc(p.title) + '</a></li>';
  }).join("");
  document.getElementById("nl").action = D.contact.newsletterAction;
})();
