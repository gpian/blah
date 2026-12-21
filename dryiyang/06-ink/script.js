(function () {
  const D = window.DRYY, IMG = "../assets/img/", root = document.documentElement;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  root.classList.add("js");

  /* language: Chinese first */
  const setLang = l => { root.dataset.lang = l; root.lang = l === "zh" ? "zh-CN" : "en"; localStorage.setItem("dryy-ink-lang", l); };
  setLang(localStorage.getItem("dryy-ink-lang") || "zh");
  document.querySelector(".lang").addEventListener("click", () => setLang(root.dataset.lang === "zh" ? "en" : "zh"));

  /* posts with category filter */
  const present = [...new Set(D.posts.flatMap(p => p.cats))];
  const cats = document.getElementById("cats");
  cats.innerHTML = [`<button type="button" aria-pressed="true" data-c="">全部 · All</button>`, ...present.map(c => `<button type="button" aria-pressed="false" data-c="${esc(c)}">${esc(c)}</button>`)].join("");
  const posts = document.getElementById("posts");
  posts.innerHTML = D.posts.map(p => `<a class="post ink-in" href="${p.url}" data-cats="${esc(p.cats.join(","))}">
    <div class="post__img"><img loading="lazy" src="${IMG + p.img}" alt=""></div>
    <small>${p.date.replace(/-/g, ".")} · ${p.cats.map(esc).join("·")}</small><h4>${esc(p.title)}</h4>${p.sub ? `<p>${esc(p.sub)}</p>` : ""}</a>`).join("");
  cats.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cats.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    posts.querySelectorAll(".post").forEach(p => p.classList.toggle("hide", !!b.dataset.c && !p.dataset.cats.split(",").includes(b.dataset.c)));
  });

  document.getElementById("wechat-posts").innerHTML = D.wechatPosts.map(w => `<li><a href="${w.url}">${esc(w.title)}</a></li>`).join("") +
    `<li><a href="https://www.dryiyang.com/blog/">全部 130 篇文章 · All 130 articles</a></li>`;
  document.getElementById("videos").innerHTML = D.videos.map(v => `<a class="video ink-in" href="${v.url}"><img loading="lazy" src="${IMG + v.img}" alt=""><h4>${esc(v.title)}</h4></a>`).join("");
  document.getElementById("stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`)).join("");

  /* copy WeChat ID */
  const toast = document.querySelector(".toast");
  document.getElementById("copy").addEventListener("click", async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(D.contact.wechat); } catch { ok = false; }
    toast.textContent = ok ? (root.dataset.lang === "zh" ? "已复制：DrYiYang" : "Copied: DrYiYang") : "WeChat ID: DrYiYang";
    toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 2000);
  });

  /* ink-bleed reveal */
  document.querySelectorAll(".sec__title, .voice, .scrolls li, .method__quote, .praise figure").forEach(n => n.classList.add("ink-in"));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.1 });
  document.querySelectorAll(".ink-in").forEach(n => io.observe(n));

  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
