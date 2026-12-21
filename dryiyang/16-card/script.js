(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const card = $("#card"), wrap = $("#card3d"), toast = $("#toast");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const say = t => { toast.textContent = t; toast.classList.add("on"); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove("on"), 2200); };

  /* flip */
  const front = $(".face--front"), back = $(".face--back");
  const setFlip = on => {
    card.classList.toggle("flipped", on);
    $("#flip").setAttribute("aria-expanded", on);
    front.inert = on; back.inert = !on;
    (on ? $("#flipBack") : $("#flip")).focus({ preventScroll: true });
  };
  back.inert = true;
  $("#flip").addEventListener("click", () => setFlip(true));
  $("#flipBack").addEventListener("click", () => setFlip(false));

  /* gentle tilt on pointer */
  if (!calm && matchMedia("(hover: hover)").matches) {
    wrap.addEventListener("pointermove", e => {
      const r = wrap.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      wrap.style.setProperty("--rx", (-y * 8).toFixed(2) + "deg");
      wrap.style.setProperty("--ry", (x * 10).toFixed(2) + "deg");
      wrap.style.setProperty("--gx", (x * 100 + 50).toFixed(1) + "%");
    });
    wrap.addEventListener("pointerleave", () => { wrap.style.setProperty("--rx", "0deg"); wrap.style.setProperty("--ry", "0deg"); });
  }

  /* copy WeChat */
  document.querySelectorAll("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); say(`Copied WeChat ID: ${b.dataset.copy}`); } catch { say(`WeChat ID: ${b.dataset.copy}`); }
  }));

  /* vCard download */
  $("#vcard").addEventListener("click", () => {
    const c = D.contact;
    const lines = [
      "BEGIN:VCARD", "VERSION:3.0",
      "N:Yang;Yi;;Dr.;Ph.D.", "FN:Dr. Yi Yang 杨意",
      "TITLE:Clinical Psychologist & Supervisor",
      `TEL;TYPE=WORK,VOICE:${c.phone.replace(/\s/g, "")}`,
      `EMAIL;TYPE=WORK:${c.emails[0]}`, `EMAIL;TYPE=OTHER:${c.emails[1]}`,
      `URL:${D.site}`,
      `NOTE:WeChat: ${c.wechat} (${c.wechatName}). Therapy in English and Mandarin.`,
      "END:VCARD"
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/vcard;charset=utf-8" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "Dr-Yi-Yang.vcf" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    say("Contact card downloaded");
  });

  /* share */
  $("#share").addEventListener("click", async () => {
    const data = { title: "Dr. Yi Yang 杨意 — Clinical Psychologist", text: "Therapy in English and Mandarin with Dr. Yi Yang.", url: location.href.startsWith("http") ? location.href : D.site };
    if (navigator.share) { try { await navigator.share(data); } catch (e) { /* cancelled */ } return; }
    try { await navigator.clipboard.writeText(data.url); say("Link copied"); } catch { say(data.url); }
  });

  /* latest post title under Blog */
  if (D.posts[0]) { const s = $("#latest"); s.innerHTML = `Latest: <span lang="zh-CN"></span>`; s.lastChild.textContent = D.posts[0].title; }
})();
