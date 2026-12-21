(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const img = f => `../assets/img/${f}`;

  /* ---------- router ---------- */
  const views = [...document.querySelectorAll(".v")], tabs = [...document.querySelectorAll(".tabs a")];
  const titles = { home: "Home", therapy: "Working with me", read: "Read", watch: "Watch", contact: "Contact" };
  let first = true;
  function route() {
    const r = (location.hash.match(/^#\/(\w+)/) || [])[1];
    const name = titles[r] ? r : "home";
    views.forEach(v => v.hidden = v.dataset.v !== name);
    tabs.forEach(t => t.dataset.r === name ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"));
    document.title = `${titles[name]} · Dr. Yi Yang 杨意`;
    if (!first) { window.scrollTo(0, 0); $("#view").focus({ preventScroll: true }); }
    first = false;
  }
  addEventListener("hashchange", route);
  route();

  /* ---------- greeting ---------- */
  const h = new Date().getHours();
  $("#hello").textContent = h < 5 ? "Still up? 夜深了" : h < 12 ? "Good morning · 早上好" : h < 18 ? "Good afternoon · 下午好" : "Good evening · 晚上好";

  /* ---------- cards ---------- */
  const postCard = p => `<a class="pc" href="${p.url}"><img src="${img(p.img)}" alt="" loading="lazy" width="400" height="260"><span lang="zh-CN">${esc(p.title)}</span><small>${p.date} · <span lang="zh-CN">${p.cats.map(esc).join(" · ")}</span></small></a>`;
  const vidCard = v => `<a class="vc" href="${v.url}"><span class="vc__img"><img src="${img(v.img)}" alt="" loading="lazy" width="480" height="270"><i aria-hidden="true">▶</i></span><b lang="zh-CN">${esc(v.title)}</b><small lang="zh-CN">${esc(v.desc)}</small></a>`;

  /* ---------- moods ---------- */
  const vids = t => D.videos.filter(v => t.some(k => v.title.includes(k)));
  const moods = [
    { id: "anxious", e: "😟", en: "Anxious", zh: "焦虑", cats: ["焦虑", "正念"], v: vids(["焦虑"]), note: "Practical self-care can help with anxiety — and so can talking it through." },
    { id: "low", e: "😔", en: "Low", zh: "低落", cats: ["抑郁", "心理治疗"], v: [], note: "If low mood is lasting weeks, an evaluation can help name what’s going on and what to do next." },
    { id: "child", e: "🧒", en: "Worried about my child", zh: "担心孩子", cats: ["亲子", "儿童期", "青春期"], v: vids(["孩子"]), note: "Many of my articles — and my book — are written for parents." },
    { id: "family", e: "💬", en: "Family or partner strain", zh: "关系困扰", cats: ["婚恋", "心理治疗", "自我成长"], v: [], note: "Couples and family relationships, including cross-cultural ones, are a core part of my work." },
    { id: "abroad", e: "✈️", en: "Far from home", zh: "身在异乡", cats: ["留学"], v: vids(["留学生"]), note: "Supporting international students and immigrants is my specialty." },
    { id: "stuck", e: "🪨", en: "Stuck", zh: "卡住了", cats: ["自我成长", "案例"], v: [], note: "Procrastination, dependence, self-doubt — a few of the patterns my case stories explore." },
    { id: "crisis", e: "🆘", en: "In crisis", zh: "危机", crisis: true }
  ];
  $("#moods").innerHTML = moods.map(m => `<button class="mood${m.crisis ? " mood--crisis" : ""}" aria-pressed="false" data-m="${m.id}"><span class="mood__e" aria-hidden="true">${m.e}</span><b>${m.en}</b><small lang="zh-CN">${m.zh}</small></button>`).join("");
  const sug = $("#suggest");
  $("#moods").addEventListener("click", e => {
    const b = e.target.closest(".mood"); if (!b) return;
    const was = b.getAttribute("aria-pressed") === "true";
    document.querySelectorAll(".mood").forEach(x => x.setAttribute("aria-pressed", "false"));
    if (was) { sug.innerHTML = ""; sug.classList.remove("on"); return; }
    b.setAttribute("aria-pressed", "true");
    const m = moods.find(x => x.id === b.dataset.m);
    if (m.crisis) {
      sug.innerHTML = `<div class="crisis"><h3>Please reach out for immediate help</h3><p>If you are in the US, call or text <a href="tel:988"><b>988</b></a> (Suicide &amp; Crisis Lifeline) or call <a href="tel:911">911</a>. In mainland China, call <b>120</b> or <b>110</b>. Or go to the nearest emergency room.</p><p class="small">Email and messages to my practice aren’t monitored around the clock.</p></div>`;
    } else {
      const posts = D.posts.filter(p => p.cats.some(c => m.cats.includes(c))).slice(0, 3);
      sug.innerHTML = `<div class="sug"><p><b>${m.en}.</b> ${m.note}</p>
        <div class="sug__row">${posts.map(postCard).join("")}${m.v.slice(0, Math.max(1, 3 - posts.length)).map(vidCard).join("")}</div>
        <p><a class="btn" href="#/contact">Talk with Dr. Yang</a> ${posts.length ? `<a class="btn btn--ghost" href="#/read" data-cat="${posts[0].cats.find(c => m.cats.includes(c))}">More like this</a>` : `<a class="btn btn--ghost" href="https://www.dryiyang.com/blog/">Browse the blog</a>`}</p></div>`;
    }
    sug.classList.add("on");
  });
  sug.addEventListener("click", e => { const a = e.target.closest("[data-cat]"); if (a) setCat(a.dataset.cat); });

  /* ---------- home rails ---------- */
  $("#home-posts").innerHTML = D.posts.slice(0, 6).map(postCard).join("");
  const voices = [
    ["I feel freed from the shame and the intrusive memories that I thought I would have to carry forever.", ""],
    ["I felt seen—gently and patiently understood by Dr. Yang. It was like a warm spring breeze.", "春风拂面"],
    ["A question that had long confused me was pinpointed by Dr. Yang in just one sentence.", "一语中的"],
    ["She was patient and attentive… willing to use various forms to delicately reach into my inner world.", ""],
    ["Our sessions have brought me to living a truer and fuller version of myself. Yi changed me and changed my life.", ""]
  ];
  $("#home-voices").innerHTML = voices.map(([q, z]) => `<figure class="voice"><blockquote>“${esc(q)}”</blockquote>${z ? `<figcaption lang="zh-CN">${z}</figcaption>` : ""}</figure>`).join("");

  /* ---------- services ---------- */
  const services = [
    ["Individual therapy", "Adults and adolescents: depression, anxiety, trauma, grief, adjustment, identity, self-defeating behaviors and close relationships."],
    ["Couples therapy", "Repairing and growing relationships, including cross-cultural marriages."],
    ["Teletherapy", "A secure, HIPAA-compliant live video platform for evaluation, diagnosis and treatment — free and easy to use."],
    ["Psychological evaluation", "Diagnostic interviews, learning disabilities and ADHD assessment, personality tests, and recommendations for next steps."],
    ["Groups", "DBT Skills System, social anxiety, anger management, SMART Recovery, meditation, process groups, family support groups."],
    ["School consultation", "Helping counselors and staff develop effective interventions for international students."],
    ["Workshops & talks", "For Employee Resource Groups (MIT, Broad Institute of MIT and Harvard) and invited talks in the US and China."],
    ["Clinical supervision", "Regular and as-needed supervision for licensed and to-be-licensed mental health professionals."]
  ];
  $("#services").innerHTML = services.map(([t, d]) => `<details class="row"><summary><b>${t}</b><i aria-hidden="true"></i></summary><p>${d}</p></details>`).join("");

  /* ---------- read: filter + search ---------- */
  const used = [...new Set(D.posts.flatMap(p => p.cats))];
  let cat = "all";
  $("#cats").innerHTML = `<button aria-pressed="true" data-c="all">All</button>` + used.map(c => `<button aria-pressed="false" data-c="${c}" lang="zh-CN">${c}</button>`).join("");
  function renderFeed() {
    const q = $("#q").value.trim().toLowerCase();
    const list = D.posts.filter(p => (cat === "all" || p.cats.includes(cat)) && (!q || (p.title + p.sub).toLowerCase().includes(q)));
    $("#feed").innerHTML = list.length ? list.map(p => `<a class="fi" href="${p.url}"><img src="${img(p.img)}" alt="" loading="lazy" width="160" height="110"><span><b lang="zh-CN">${esc(p.title)}</b>${p.sub ? `<small lang="zh-CN">${esc(p.sub)}</small>` : ""}<em>${p.date} · <span lang="zh-CN">${p.cats.join(" · ")}</span></em></span></a>`).join("") : `<p class="muted">No matching articles here — try the <a href="https://www.dryiyang.com/blog/">full blog</a>.</p>`;
    $("#count").textContent = `${list.length} of ${D.posts.length} recent`;
  }
  function setCat(c) { cat = c; document.querySelectorAll("#cats button").forEach(b => b.setAttribute("aria-pressed", b.dataset.c === c)); renderFeed(); }
  $("#cats").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setCat(b.dataset.c); });
  $("#q").addEventListener("input", renderFeed);
  renderFeed();

  $("#stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join("");
  $("#wechat").innerHTML = D.wechatPosts.map(w => `<a class="row row--link" href="${w.url}"><b lang="zh-CN">${esc(w.title)}</b><i aria-hidden="true">→</i></a>`).join("");
  $("#videos").innerHTML = D.videos.map(vidCard).join("");

  /* ---------- contact ---------- */
  const toast = $("#toast");
  const say = t => { toast.textContent = t; toast.classList.add("on"); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove("on"), 2200); };
  $("#wx").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(D.contact.wechat); say("WeChat ID “DrYiYang” copied"); }
    catch { say("WeChat ID: DrYiYang"); }
  });
  $("#newsletter").action = D.contact.newsletterAction;
})();
