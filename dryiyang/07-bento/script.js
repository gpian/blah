(function () {
  const D = window.DRYY, IMG = "../assets/img/";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* topic picker */
  const byCat = (...cats) => D.posts.filter(p => p.cats.some(c => cats.includes(c)));
  const card = (title, img, url, label) => `<a class="result" href="${url}"><img loading="lazy" src="${IMG + img}" alt=""><div><small>${esc(label)}</small><h4>${esc(title)}</h4></div></a>`;
  const postCard = p => card(p.title, p.img, p.url, p.cats.join(" · "));
  const vidCard = v => card(v.title, v.img, v.url, "▶ Video · 视频");
  const TOPICS = {
    kids: () => byCat("亲子", "儿童期").slice(0, 4).map(postCard),
    self: () => byCat("自我成长").slice(0, 4).map(postCard),
    therapy: () => [...byCat("心理治疗").map(postCard), postCard(D.posts[7]), vidCard(D.videos[1]),
      `<div class="result result--note"><h4>Ready to talk?</h4><p>An initial consultation is a low-pressure way to see if we’re a good fit.</p><a class="pill pill--dark" href="#contact">Get in touch</a></div>`],
    abroad: () => [...D.videos.slice(3, 6).map(vidCard),
      `<a class="result result--note" href="${D.wechatPosts[0].url}"><h4 lang="zh-CN">${esc(D.wechatPosts[0].title)}</h4><p>For parents of students abroad · 致留学生家长</p></a>`],
    crisis: () => [postCard(byCat("自杀")[0]),
      `<div class="result result--note" style="grid-column:span 2"><h4>If you or someone you love is in danger</h4><p>Call or text <b>988</b> (Suicide &amp; Crisis Lifeline, US) or go to the nearest emergency room. In mainland China, contact local emergency services (120 / 110).</p><p lang="zh-CN">如果您或您的家人处于危险之中，请立即拨打当地急救电话或前往最近的急诊室。</p></div>`, vidCard(D.videos[2])]
  };
  const results = document.getElementById("results");
  const topics = [...document.querySelectorAll(".topic")];
  function pick(key) {
    topics.forEach(t => t.setAttribute("aria-pressed", t.dataset.topic === key));
    results.innerHTML = TOPICS[key]().join("");
  }
  topics.forEach(t => t.addEventListener("click", () => pick(t.dataset.topic)));
  pick("kids");

  /* marquee: duplicate rows for a seamless loop */
  document.querySelectorAll(".marquee__row").forEach(row => {
    [...row.children].forEach(c => { const d = c.cloneNode(true); d.classList.add("dup"); d.setAttribute("aria-hidden", "true"); row.appendChild(d); });
  });
  const mq = document.querySelector(".marquee"), mt = document.getElementById("marquee-toggle");
  mt.addEventListener("click", () => {
    const p = mq.classList.toggle("paused");
    mt.setAttribute("aria-pressed", p); mt.textContent = p ? "Play motion" : "Pause motion";
  });

  document.getElementById("stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a class="pill" href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join("");
  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
