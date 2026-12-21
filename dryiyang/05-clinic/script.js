(function () {
  const D = window.DRYY, IMG = "../assets/img/";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* mobile drawer */
  const nav = document.getElementById("nav"), burger = document.querySelector(".burger");
  const toggle = open => { nav.classList.toggle("open", open); burger.setAttribute("aria-expanded", open); burger.setAttribute("aria-label", open ? "Close menu" : "Open menu"); };
  burger.addEventListener("click", () => toggle(!nav.classList.contains("open")));
  nav.addEventListener("click", e => { if (e.target.closest("a")) toggle(false); });
  addEventListener("keydown", e => { if (e.key === "Escape") toggle(false); });

  /* audience selector — content drawn from the current site */
  const A = {
    students: { t: "International students & young professionals", zh: "留学生与年轻职场人",
      d: "My specialty lies in promoting the wellness and success of international students. I understand the pressures of studying abroad — stress, desire, parents, self, love, and even the role of money in all of it.",
      l: ["Depression, anxiety and adjustment", "Academic and writing anxiety, peer pressure, self-criticism", "Identity and cultural adjustment", "Sessions in English or Mandarin"] },
    adults: { t: "Adults & adolescents", zh: "成人与青少年",
      d: "A safe environment and a trustful relationship come first. We will empower you from what is painful in your experience, so that you will feel more alive and have more compassion toward yourself.",
      l: ["Depression, anxiety, trauma and complex PTSD", "Grief, adjustment and identity", "Self-defeating behaviors and shame", "Psychological evaluation if something just seems wrong"] },
    couples: { t: "Couples & families", zh: "夫妻与家庭",
      d: "I help repair and grow cross-cultural marriages and parent-child relationships — including biracial marriages and immigrant families bridging generational and cultural gaps.",
      l: ["Cross-cultural and biracial marriages", "Immigrant parent-child relationships", "Dysfunctional close relationships", "Couples therapy in English or Mandarin"] },
    parents: { t: "Parents", zh: "家长",
      d: "Many of my articles — and my book 《我的孩子抑郁了 我却以为他只是不开心》 — are written for parents learning to bridge the generational and cultural gap with their children.",
      l: ["Recognising signs of depression in your child", "Supporting a child who is studying abroad", "Family rules and new patterns of interaction", "Support groups for families of children with mental disorders"] },
    schools: { t: "Schools & organizations", zh: "学校与机构",
      d: "I consult with school counselors and staff to develop effective interventions for international students, and lead workshops that bridge mental wellness and cultural understanding.",
      l: ["Understanding cultural differences and family dynamics", "Communicating with students and their families", "Workshops for Employee Resource Groups (MIT, Broad Institute)", "Invited talks — Harvard, MIT, Columbia, 北京十一学校, 华南师大附中"] },
    clinicians: { t: "Mental health professionals", zh: "心理健康从业者",
      d: "I provide regular and as-needed supervision and consultation to licensed and to-be-licensed mental health professionals to foster treatment efficacy and professional growth.",
      l: ["Individual supervision", "Case consultation", "Multicultural and bilingual practice", "Supervisor training (Chinese Psychological Society program)"] }
  };
  const tabs = [...document.querySelectorAll(".audience [role=tab]")], panel = document.getElementById("aud-panel");
  function show(key) {
    const a = A[key];
    tabs.forEach(t => { const on = t.dataset.key === key; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; });
    panel.innerHTML = `<div><h3>${a.t} <span class="zh">· ${a.zh}</span></h3><p>${a.d}</p><a class="btn btn--primary" href="#contact" data-prefill="${key}">Talk to Dr. Yang</a></div><ul>${a.l.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
    panel.style.animation = "none"; panel.offsetHeight; panel.style.animation = "";
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(t.dataset.key));
    t.addEventListener("keydown", e => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); show(n.dataset.key); }
    });
  });
  show("students");

  /* prefill the service field from the audience panel */
  const svcMap = { students: "Individual therapy", adults: "Individual therapy", couples: "Couples therapy", parents: "Individual therapy", schools: "School consultation", clinicians: "Supervision" };
  panel.addEventListener("click", e => {
    const b = e.target.closest("[data-prefill]"); if (!b) return;
    document.querySelector('[name="service"]').value = svcMap[b.dataset.prefill];
  });

  /* resources */
  const items = [
    ...D.posts.slice(0, 4).map(p => ({ ...p, kind: "Article" })),
    ...D.videos.slice(0, 2).map(v => ({ title: v.title, sub: "", img: v.img, url: v.url, kind: "Video" }))
  ];
  document.getElementById("res-list").innerHTML = items.map(r => `<a class="res" href="${r.url}">
    <img loading="lazy" src="${IMG + r.img}" alt=""><div><h4>${esc(r.title)}</h4><small>${r.sub ? esc(r.sub) : (r.kind === "Video" ? "Video · 视频" : "")}</small></div><span class="tag">${r.kind}</span></a>`).join("") +
    `<a class="res" href="https://www.dryiyang.com/blog/" style="grid-template-columns:1fr;text-align:center;font-weight:700;padding:1rem">Browse all 130 articles →</a>`;

  /* form validation → mailto */
  const form = document.getElementById("form"), status = form.querySelector(".form__status");
  form.addEventListener("submit", e => {
    e.preventDefault();
    let ok = true;
    form.querySelectorAll("[required]").forEach(f => {
      const bad = !f.value.trim() || (f.type === "email" && !/^\S+@\S+\.\S+$/.test(f.value));
      f.setAttribute("aria-invalid", bad); if (bad) ok = false;
    });
    if (!ok) { status.className = "form__status err"; status.textContent = "Please fill in the highlighted fields."; form.querySelector('[aria-invalid="true"]').focus(); return; }
    const f = new FormData(form);
    const body = ["first", "last", "email", "phone", "service", "state", "lang"].map(k => `${k[0].toUpperCase() + k.slice(1)}: ${f.get(k) || "-"}`).join("\n") + "\n\n" + (f.get("msg") || "");
    location.href = `mailto:${D.contact.emails[0]}?subject=${encodeURIComponent("Consultation request — " + f.get("service"))}&body=${encodeURIComponent(body)}`;
    status.className = "form__status ok"; status.textContent = "Thank you — your email app should open now.";
  });
  form.addEventListener("input", e => { if (e.target.hasAttribute("aria-invalid")) e.target.removeAttribute("aria-invalid"); });

  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
