(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const S = [
    { t: "Individual therapy", z: "个体治疗", i: "◐", d: "For adults and adolescents. Issues mostly evolve around depression, anxiety, trauma, grief, adjustment, identity, self-defeating behaviors, and dysfunctional close relationships." },
    { t: "Couples therapy", z: "伴侣治疗", i: "∞", d: "Helping repair and grow relationships, including cross-cultural marriages." },
    { t: "Group therapy", z: "团体治疗", i: "⁘", d: "I love running groups. Past groups include DBT Skills System, social anxiety, anger management, SMART Recovery, meditation, process groups, and support groups for family members whose child has mental disorders." },
    { t: "Teletherapy", z: "远程咨询", i: "◎", d: "A secure, HIPAA-compliant live video-conferencing platform for evaluation, diagnosis, and personalized treatment. The online platform is free and easy to use." },
    { t: "Evaluation", z: "心理评估", i: "◇", d: "If you are wondering if you have depression, anxiety, or just something seems to be wrong: diagnostic interviews, learning disabilities assessment, ADHD assessment, personality tests, and recommendations for your next step." },
    { t: "School consultation", z: "学校咨询", i: "▲", d: "Consultation for school counselors and staff to develop effective interventions for international students — understanding cultural differences and family dynamics, and finding alternative ways of communicating with students and their families." },
    { t: "Workshops & talks", z: "讲座", i: "✦", d: "Workshops for Employee Resource Groups on issues that bridge mental wellness and cultural understanding (MIT, Broad Institute of MIT and Harvard). Invited talks at Harvard, MIT, Columbia University, 北京十一学校, 华南师大附中." },
    { t: "Supervision", z: "临床督导", i: "✚", d: "Regular and as-needed supervision and consultation to licensed and to-be-licensed mental health professionals to foster treatment efficacy and professional growth." }
  ];
  const sats = $("#sats"), orbit = $("#orbit"), detail = $("#detail");
  sats.innerHTML = S.map((s, i) => `<button type="button" role="tab" id="sat-${i}" aria-controls="detail" aria-selected="false" tabindex="-1" class="sat" style="--a:${(360 / S.length) * i}deg"><span class="sat__in"><i aria-hidden="true">${s.i}</i><b>${s.t}</b></span></button>`).join("");
  const btns = [...sats.children];
  let cur = 0, angle = 0;

  function select(i, focus) {
    const n = S.length;
    i = (i + n) % n;
    /* rotate the shortest way so the selected item lands at the top */
    let target = -(360 / n) * i, diff = ((target - angle) % 360 + 540) % 360 - 180;
    angle += diff; cur = i;
    orbit.style.setProperty("--rot", angle + "deg");
    btns.forEach((b, k) => { const on = k === i; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; b.classList.toggle("on", on); });
    detail.setAttribute("aria-labelledby", "sat-" + i);
    const s = S[i];
    detail.innerHTML = `<p class="detail__n">${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}</p><h3>${s.t} <span lang="zh-CN">${s.z}</span></h3><p>${s.d.replace(/([\u4e00-\u9fff，、]+)/g, '<span lang="zh-CN">$1</span>')}</p><a href="#contact">Ask about ${s.t.toLowerCase()} →</a>`;
    if (focus) btns[i].focus({ preventScroll: true });
  }
  sats.addEventListener("click", e => { const b = e.target.closest(".sat"); if (b) select(btns.indexOf(b)); });
  sats.addEventListener("keydown", e => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (k) { e.preventDefault(); select(cur + k, true); }
    if (e.key === "Home") { e.preventDefault(); select(0, true); }
    if (e.key === "End") { e.preventDefault(); select(S.length - 1, true); }
  });
  $("#prev").addEventListener("click", () => select(cur - 1));
  $("#next").addEventListener("click", () => select(cur + 1));

  /* swipe on touch */
  let sx = null;
  orbit.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
  orbit.addEventListener("touchend", e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) select(cur + (dx < 0 ? 1 : -1)); sx = null; });

  select(0);
  if (calm) orbit.classList.add("calm");
  $("#newsletter").action = D.contact.newsletterAction;
})();
