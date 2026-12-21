(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const words = ["Depression", "抑郁", "Anxiety", "焦虑", "Trauma", "创伤", "Grief", "Identity", "成长", "Couples", "亲子", "Studying abroad", "留学", "Adolescents", "Supervision", "督导"];
  $("#ticker").innerHTML = (words.map(w => `<span>${w}</span>`).join("✺")+"✺").repeat(2);

  const svc = [
    ["Psychotherapy", "Adults, adolescents and couples, in English and Mandarin: depression, anxiety, trauma, grief, adjustment, identity, self-defeating behaviors, dysfunctional close relationships."],
    ["Teletherapy", "A secure, HIPAA-compliant live video platform for evaluation, diagnosis and personalized treatment."],
    ["Evaluation", "Diagnostic interviews, learning disabilities assessment, ADHD assessment, personality tests."],
    ["Groups", "DBT Skills System, social anxiety, anger management, SMART Recovery, meditation, process and family support groups."],
    ["Schools", "Consultation for school counselors and staff working with international students and their families."],
    ["Workshops & talks", "Employee Resource Groups at MIT and the Broad Institute; invited talks at Harvard, MIT, Columbia University, 北京十一学校, 华南师大附中."],
    ["Supervision", "Regular and as-needed supervision for licensed and to-be-licensed mental health professionals."]
  ];
  $("#svc").innerHTML = svc.map(([t, d], i) => `<li style="--i:${i}"><span class="n">${String(i + 1).padStart(2, "0")}</span><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join("");

  $("#buy").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join(" / ");
  $("#zine").innerHTML = D.posts.slice(0, 8).map((p, i) => `<a class="zp${i % 3 === 0 ? " zp--b" : ""}" href="${p.url}"><span class="zp__img"><img src="../assets/img/${p.img}" alt="" loading="lazy" width="400" height="260"></span><b lang="zh-CN">${esc(p.title)}</b><small>${p.date} · <span lang="zh-CN">${p.cats.join(" / ")}</span></small></a>`).join("");

  /* tear-off tabs */
  const tabs = [
    ["Call", D.contact.phone, D.contact.phoneHref],
    ["Email", D.contact.emails[0], "mailto:" + D.contact.emails[0] + "?subject=Initial%20consultation"],
    ["Email (China)", D.contact.emails[1], "mailto:" + D.contact.emails[1]],
    ["WeChat", D.contact.wechat, null],
    ["Psychology Today", "tinyurl.com/yiyangphd", D.contact.psychologyToday],
    ["YouTube", "@yiyang3170", D.contact.youtube]
  ];
  $("#tabs").innerHTML = tabs.map(([k, v, h]) => `<li>${h ? `<a href="${h}"${h.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>` : `<button type="button" data-copy="${esc(v)}">`}<span>${esc(k)}</span><b>${esc(v)}</b>${h ? "</a>" : "</button>"}</li>`).join("");
  const toast = $("#toast");
  const say = t => { toast.textContent = t; toast.classList.add("on"); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove("on"), 2200); };
  $("#tabs").addEventListener("click", async e => {
    const el = e.target.closest("a, button"); if (!el) return;
    el.parentElement.classList.add("torn");
    if (el.dataset.copy) { try { await navigator.clipboard.writeText(el.dataset.copy); say(`WeChat ID copied: ${el.dataset.copy}`); } catch { say(`WeChat ID: ${el.dataset.copy}`); } }
  });

  $("#newsletter").action = D.contact.newsletterAction;
  $("#year").textContent = new Date().getFullYear();

  /* misregistration wobble on scroll — the riso "slip" */
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let t = false;
    addEventListener("scroll", () => {
      if (t) return; t = true;
      requestAnimationFrame(() => { document.documentElement.style.setProperty("--slip", (Math.sin(scrollY / 140) * 4).toFixed(2) + "px"); t = false; });
    }, { passive: true });
  }
})();
