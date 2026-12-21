(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const zhToEn = Object.fromEntries(D.categories.map(([en, zh]) => [zh, en]));

  /* one list of everything */
  const items = [
    ...D.posts.map(p => ({ id: "a:" + p.url, type: "article", title: p.title, sub: p.sub, date: p.date, topics: p.cats, img: p.img, url: p.url })),
    ...D.videos.map(v => ({ id: "v:" + v.url, type: "video", title: v.title, sub: v.desc, topics: [v.title.includes("留学") ? "留学" : v.title.includes("焦虑") ? "焦虑" : v.title.includes("武汉") ? "心理治疗" : "亲子"], img: v.img, url: v.url })),
    ...D.wechatPosts.map(w => ({ id: "w:" + w.url, type: "wechat", title: w.title, sub: "", topics: ["亲子"], url: w.url })),
    { id: "b:book", type: "book", title: "我的孩子抑郁了，我却以为他只是不开心", sub: "家长观察 · 帮助 · 预防 — 2023, China Machine Press", topics: ["抑郁", "亲子"], img: "book.png", url: "https://www.dryiyang.com/book/" }
  ];
  const typeLabel = { article: "Article · 文章", video: "Video · 视频", wechat: "WeChat · 公众号", book: "Book · 书" };

  /* state, mirrored in the URL so a filtered view can be shared */
  const params = new URLSearchParams(location.search);
  let type = params.get("type") || "all", topic = params.get("topic") || "all";
  const q = $("#q"); q.value = params.get("q") || "";
  const KEY = "dryy-library-saved";
  let saved = []; try { saved = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) {}
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };

  const types = ["all", "article", "video", "wechat", "book"];
  const topics = ["all", ...[...new Set(items.flatMap(i => i.topics))].sort((a, b) => items.filter(i => i.topics.includes(b)).length - items.filter(i => i.topics.includes(a)).length)];
  const chip = (group, v, label, on) => `<button type="button" data-${group}="${esc(v)}" aria-pressed="${on}">${label}</button>`;
  function renderChips() {
    $("#types").innerHTML = types.map(t => chip("type", t, ({ all: "All types", article: "Articles", video: "Videos", wechat: "WeChat posts", book: "Book" })[t], t === type)).join("");
    $("#topics").innerHTML = topics.map(t => chip("topic", t, t === "all" ? "All topics" : `<span lang="zh-CN">${t}</span>${zhToEn[t] ? ` <small>${zhToEn[t]}</small>` : ""}`, t === topic)).join("");
  }

  function card(i) {
    const isSaved = saved.includes(i.id);
    return `<article class="card card--${i.type}">
      ${i.img ? `<a class="card__img" href="${i.url}" tabindex="-1" aria-hidden="true"><img src="../assets/img/${i.img}" alt="" loading="lazy" width="400" height="260">${i.type === "video" ? "<i>▶</i>" : ""}</a>` : `<div class="card__img card__img--wx" aria-hidden="true"><span lang="zh-CN">杨意谈心</span></div>`}
      <div class="card__body">
        <p class="card__type">${typeLabel[i.type]}${i.date ? ` · <time datetime="${i.date}">${i.date}</time>` : ""}</p>
        <h3 lang="zh-CN"><a href="${i.url}">${esc(i.title)}</a></h3>
        ${i.sub ? `<p class="card__sub" lang="zh-CN">${esc(i.sub)}</p>` : ""}
        <p class="card__tags">${i.topics.map(t => `<button type="button" data-topic="${esc(t)}" lang="zh-CN">#${t}</button>`).join("")}</p>
      </div>
      <button type="button" class="star" data-save="${esc(i.id)}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from saved" : "Save for later"}: ${esc(i.title)}">${isSaved ? "★" : "☆"}</button>
    </article>`;
  }

  function render() {
    const term = q.value.trim().toLowerCase();
    const list = items.filter(i => (type === "all" || i.type === type) && (topic === "all" || i.topics.includes(topic)) && (!term || (i.title + " " + i.sub).toLowerCase().includes(term)));
    $("#grid").innerHTML = list.map(card).join("") || `<p class="empty">Nothing here yet — try another topic, or search the <a href="https://www.dryiyang.com/blog/">full blog</a>.</p>`;
    $("#count").textContent = `${list.length} item${list.length === 1 ? "" : "s"}`;
    renderChips();
    const p = new URLSearchParams(); if (type !== "all") p.set("type", type); if (topic !== "all") p.set("topic", topic); if (term) p.set("q", q.value.trim());
    history.replaceState(null, "", p.toString() ? "?" + p : location.pathname);
    renderSaved();
  }
  function renderSaved() {
    const list = saved.map(id => items.find(i => i.id === id)).filter(Boolean);
    $("#savedCount").textContent = list.length;
    $("#savedList").innerHTML = list.map(i => `<li><a href="${i.url}" lang="zh-CN">${esc(i.title)}</a><small>${typeLabel[i.type]}</small><button type="button" data-save="${esc(i.id)}" aria-label="Remove ${esc(i.title)}">Remove</button></li>`).join("");
    $("#savedEmpty").hidden = list.length > 0;
  }

  document.addEventListener("click", e => {
    const t = e.target.closest("[data-type]"); if (t) { type = t.dataset.type; render(); return; }
    const tp = e.target.closest("[data-topic]"); if (tp) { topic = tp.dataset.topic; render(); if (tp.closest(".card")) $("#results").focus(); return; }
    const s = e.target.closest("[data-save]"); if (s) {
      const id = s.dataset.save;
      saved = saved.includes(id) ? saved.filter(x => x !== id) : [...saved, id]; persist();
      const inDrawer = !!s.closest(".drawer");
      render();
      if (!inDrawer) { const again = document.querySelector(`.grid [data-save="${CSS.escape(id)}"]`); if (again) again.focus(); }
      else { const first = $("#savedList button") || $("#closeDrawer"); first.focus(); }
    }
  });
  let tmr; q.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(render, 150); });

  /* saved drawer */
  const drawer = $("#drawer"), sb = $("#savedBtn");
  const openDrawer = on => { drawer.hidden = !on; sb.setAttribute("aria-expanded", on); (on ? $("#closeDrawer") : sb).focus(); };
  sb.addEventListener("click", () => openDrawer(drawer.hidden));
  $("#closeDrawer").addEventListener("click", () => openDrawer(false));
  addEventListener("keydown", e => { if (e.key === "Escape" && !drawer.hidden) openDrawer(false); });

  $("#newsletter").action = D.contact.newsletterAction;
  render();
})();
