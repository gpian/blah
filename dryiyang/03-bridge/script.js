(function () {
  const D = window.DRYY, IMG = "../assets/img/";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* language view: EN | both | 中文 */
  const btns = document.querySelectorAll(".viewswitch button");
  function setView(v) {
    document.body.dataset.view = v;
    btns.forEach(b => b.setAttribute("aria-pressed", b.dataset.view === v));
    localStorage.setItem("dryy-bridge-view", v);
  }
  btns.forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));
  setView(localStorage.getItem("dryy-bridge-view") || "both");

  /* rails */
  document.getElementById("posts").innerHTML = D.posts.map(p => `<a class="card" href="${p.url}">
    <img loading="lazy" src="${IMG + p.img}" alt=""><div><small>${p.date} · ${p.cats.map(esc).join(" / ")}</small><h4>${esc(p.title)}</h4>${p.sub ? `<p>${esc(p.sub)}</p>` : ""}</div></a>`).join("");
  document.getElementById("videos").innerHTML = D.videos.map(v => `<a class="card" href="${v.url}">
    <img loading="lazy" src="${IMG + v.img}" alt=""><div><small>▶ VIDEO 视频</small><h4>${esc(v.title)}</h4><p>${esc(v.desc)}</p></div></a>`).join("");
  document.querySelectorAll(".rail-btn").forEach(b => b.addEventListener("click", () => {
    const r = document.getElementById(b.dataset.rail);
    r.scrollBy({ left: Number(b.dataset.dir) * r.clientWidth * 0.8, behavior: "smooth" });
  }));

  /* book stores */
  document.getElementById("buy").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) =>
    `<a href="${u}" target="_blank" rel="noopener">${esc(n)}<small>${r.region}</small></a>`)).join("");

  /* tabs with keyboard support */
  document.querySelectorAll("[data-tabs]").forEach(t => {
    const tabs = [...t.querySelectorAll('[role="tab"]')];
    const select = tab => {
      tabs.forEach(x => {
        const on = x === tab;
        x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(tab));
      tab.addEventListener("keydown", e => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; select(n); n.focus(); }
      });
    });
  });

  /* copy WeChat ID */
  const toast = document.querySelector(".toast");
  const show = msg => { toast.textContent = msg; toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 2200); };
  document.getElementById("copy-wechat").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(D.contact.wechat); show("Copied WeChat ID “DrYiYang” · 已复制公众号ID"); }
    catch { show("WeChat ID: DrYiYang"); }
  });

  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
