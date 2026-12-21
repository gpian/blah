(function () {
  const D = window.DRYY;
  document.documentElement.classList.add("js");
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* mobile menu */
  const tog = $(".hdr__toggle"), nav = $("#nav");
  tog.addEventListener("click", () => { const o = tog.getAttribute("aria-expanded") !== "true"; tog.setAttribute("aria-expanded", o); nav.classList.toggle("open", o); });
  nav.addEventListener("click", e => { if (e.target.closest("a")) { tog.setAttribute("aria-expanded", "false"); nav.classList.remove("open"); } });

  /* seed packets (services) */
  const seeds = [
    ["Individual therapy", "个体治疗", "Depression, anxiety, trauma, grief, adjustment, identity, self-defeating behaviors and dysfunctional close relationships — for adults and adolescents.", "#c8693f"],
    ["Couples therapy", "伴侣治疗", "Helping repair and grow relationships, including cross-cultural marriages.", "#d99a3c"],
    ["Groups", "团体", "Past groups include DBT Skills System, social anxiety, anger management, SMART Recovery, meditation, process groups, and support groups for family members.", "#6b8a4a"],
    ["Evaluation", "心理评估", "Diagnostic interviews, learning disabilities assessment, ADHD assessment and personality tests, with recommendations for your next step.", "#8a6aa0"],
    ["Schools & organizations", "学校与机构", "Consultation for school counselors working with international students, and workshops for Employee Resource Groups (MIT, Broad Institute of MIT and Harvard).", "#3f7f86"],
    ["Clinical supervision", "临床督导", "Regular and as-needed supervision and consultation for licensed and to-be-licensed mental health professionals.", "#b0574f"]
  ];
  $("#packets").innerHTML = seeds.map(([en, zh, d, c], i) => `
    <button class="packet" style="--c:${c}" aria-pressed="false" aria-label="${esc(en)} — show details">
      <span class="packet__in">
        <span class="packet__front"><svg><use href="#${i % 2 ? "leaf" : "sprig"}"/></svg><b>${esc(en)}</b><span class="zh">${zh}</span><small>No. 0${i + 1} · turn over</small></span>
        <span class="packet__back"><b>${esc(en)}</b><span>${esc(d)}</span></span>
      </span>
    </button>`).join("");
  document.querySelectorAll(".packet").forEach(b => b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", on);
  }));

  /* book: tabs drive the growing plant */
  const tabs = [...document.querySelectorAll('[role="tab"]')], plant = $(".plant");
  const select = t => {
    tabs.forEach(x => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !on; });
    plant.dataset.stage = tabs.indexOf(t);
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", e => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; select(n); n.focus(); }
    });
  });

  $("#stores").innerHTML = D.bookStores.map(r => `<span><em>${esc(r.regionEn)}</em> ${r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join(" · ")}</span>`).join("") + `<span><em>Reviews</em> <a href="${D.doubanUrl}" target="_blank" rel="noopener">豆瓣 Douban</a></span>`;

  const endorsers = [
    ["rev-tong.png", "童慧琦", "斯坦福整合医学中心临床副教授及正念项目主任", "养育是一场“奥德赛”一般的英雄之旅，充满了挑战和不确定性。"],
    ["rev-yang.jpg", "杨世贤", "哈佛大学医学院精神病学副教授，麻省总医院抑郁症临床和研究项目主任", "这是一本极好的书，非常值得读。我会向所有父母推荐这本书。"],
    ["rev-jiang.jpg", "江光荣", "华中师范大学教授(荣休)", "难得的是既有切实的指导，又有理论知识，理论知识后面还有科学研究支持。"],
    ["rev-zhao.png", "赵旭东", "医学博士，同济大学医学院教授、博士生导师", "既有学术的高度，又通过具体的案例接通了“地气”。"]
  ];
  $("#endorse").innerHTML = endorsers.map(([img, n, r, q]) => `<figure lang="zh-CN"><img src="../assets/img/${img}" alt="" width="64" height="64" loading="lazy"><blockquote>${q}</blockquote><figcaption><b>${n}</b>${r}</figcaption></figure>`).join("");

  /* blog polaroids + videos */
  $("#polaroids").innerHTML = D.posts.slice(0, 6).map((p, i) => `
    <a class="pol" href="${p.url}" style="--r:${[-3, 2, -1.5, 3, -2.5, 1.5][i]}deg">
      <img src="../assets/img/${p.img}" alt="" loading="lazy" width="400" height="260">
      <span lang="zh-CN">${esc(p.title)}</span><small>${p.date} · ${p.cats.map(esc).join(" · ")}</small>
    </a>`).join("");
  $("#vids").innerHTML = D.videos.slice(0, 4).map(v => `<li><a href="${v.url}" lang="zh-CN">▶ ${esc(v.title)}</a></li>`).join("") + `<li><a href="${D.contact.youtube}">All videos on YouTube →</a></li>`;

  /* contact form → mailto */
  $("#cform").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, err = $("#cerr");
    const bad = [...f.elements].filter(el => el.required && !el.checkValidity());
    f.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
    if (bad.length) { bad.forEach(el => el.setAttribute("aria-invalid", "true")); err.textContent = "Please fill in your name, a valid email and a short message."; bad[0].focus(); return; }
    err.textContent = "";
    const body = `${f.msg.value}\n\n— ${f.name.value} (${f.email.value})`;
    location.href = `mailto:${D.contact.emails[0]}?subject=${encodeURIComponent("Initial consultation — " + f.name.value)}&body=${encodeURIComponent(body)}`;
  });
  $("#newsletter").action = D.contact.newsletterAction;
  $("#year").textContent = new Date().getFullYear();

  /* gentle grow-in */
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
    const els = document.querySelectorAll(".paper, .packet, .note, .pol, .tree, .grow-box, .endorse figure");
    els.forEach(el => el.classList.add("sprout"));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("up"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach(el => io.observe(el));
  }
})();
