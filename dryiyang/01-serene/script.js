(function () {
  const D = window.DRYY;
  const root = document.documentElement;
  root.classList.add("js");
  const IMG = "../assets/img/";

  /* ---------- language toggle ---------- */
  const saved = localStorage.getItem("dryy-lang");
  const initial = saved || (navigator.language && navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en");
  setLang(initial);
  document.querySelector(".lang-toggle").addEventListener("click", () => {
    setLang(root.dataset.lang === "en" ? "zh" : "en");
  });
  function setLang(l) {
    root.dataset.lang = l;
    root.lang = l === "zh" ? "zh-CN" : "en";
    localStorage.setItem("dryy-lang", l);
  }

  /* ---------- mobile nav ---------- */
  const nav = document.querySelector(".nav");
  const menuBtn = document.querySelector(".menu-toggle");
  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    menuBtn.setAttribute("aria-expanded", open);
  });
  nav.querySelectorAll(".nav__links a").forEach(a =>
    a.addEventListener("click", () => { nav.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", false); })
  );
  window.addEventListener("scroll", () => nav.classList.toggle("is-scrolled", window.scrollY > 10), { passive: true });

  /* ---------- active section highlighting ---------- */
  const links = [...document.querySelectorAll('.nav__links a[href^="#"]')];
  const sections = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  const spy = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        links.forEach(a => a.classList.toggle("is-active", a.getAttribute("href") === "#" + e.target.id));
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach(s => spy.observe(s));

  /* ---------- dynamic content ---------- */
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const posts = document.getElementById("posts");
  let shown = 0;
  function renderPosts(n) {
    D.posts.slice(shown, shown + n).forEach(p => {
      const a = el("a", "post reveal");
      a.href = p.url;
      a.innerHTML = `<div class="post__img"><img loading="lazy" src="${IMG + p.img}" alt=""></div>
        <div class="post__body"><span class="post__meta">${p.date.replace(/-/g, ".")} · ${p.cats.map(esc).join(" / ")}</span>
        <h3>${esc(p.title)}</h3>${p.sub ? `<p>${esc(p.sub)}</p>` : ""}</div>`;
      posts.appendChild(a);
      reveal.observe(a);
    });
    shown += n;
    if (shown >= D.posts.length && moreBtn) moreBtn.remove();
  }
  const moreWrap = el("div", "more-wrap");
  const moreBtn = el("button", "btn btn--light", '<span lang="en">Load more</span><span lang="zh">加载更多</span>');
  moreBtn.type = "button";
  moreBtn.style.border = "1px solid var(--green)";
  moreBtn.addEventListener("click", () => renderPosts(3));
  moreWrap.appendChild(moreBtn);
  posts.after(moreWrap);

  const videoList = document.getElementById("video-list");
  D.videos.forEach(v => {
    const a = el("a", "video reveal");
    a.href = v.url;
    a.innerHTML = `<div class="video__thumb"><img loading="lazy" src="${IMG + v.img}" alt=""></div><h3>${esc(v.title)}</h3><p>${esc(v.desc)}</p>`;
    videoList.appendChild(a);
  });

  const stores = document.getElementById("stores");
  D.bookStores.forEach(r => {
    const row = el("div", "region", `<strong><span lang="en">${r.regionEn}</span><span lang="zh">${r.region}</span></strong>`);
    r.stores.forEach(([name, url]) => { const a = el("a", null, esc(name)); a.href = url; a.target = "_blank"; a.rel = "noopener"; row.appendChild(a); });
    stores.appendChild(row);
  });

  /* ---------- reveal on scroll ---------- */
  var reveal = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-visible"); reveal.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(n => reveal.observe(n));
  renderPosts(6);

  /* ---------- testimonial carousel ---------- */
  const track = document.querySelector(".carousel__track");
  const slides = [...track.children];
  const dots = document.querySelector(".carousel__dots");
  let idx = 0, timer;
  slides.forEach((_, i) => {
    const b = el("button");
    b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-label", "Testimonial " + (i + 1));
    b.addEventListener("click", () => go(i, true));
    dots.appendChild(b);
  });
  function go(i, user) {
    idx = (i + slides.length) % slides.length;
    track.style.transform = `translateX(-${idx * 100}%)`;
    [...dots.children].forEach((d, j) => d.setAttribute("aria-selected", j === idx));
    if (user) restart();
  }
  document.querySelectorAll(".carousel__btn").forEach(b => b.addEventListener("click", () => go(idx + Number(b.dataset.dir), true)));
  function restart() { clearInterval(timer); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => go(idx + 1), 8000); }
  const car = document.querySelector(".carousel");
  car.addEventListener("mouseenter", () => clearInterval(timer));
  car.addEventListener("mouseleave", restart);
  go(0); restart();

  /* ---------- contact form (mailto) ---------- */
  const form = document.getElementById("contact-form");
  form.addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(form);
    const status = form.querySelector(".form__status");
    if (!f.get("name") || !/^\S+@\S+\.\S+$/.test(f.get("email"))) {
      status.textContent = root.dataset.lang === "zh" ? "请填写姓名和有效的邮箱。" : "Please enter your name and a valid email.";
      return;
    }
    const body = `Name: ${f.get("name")}\nEmail: ${f.get("email")}\nInterested in: ${f.get("topic")}\n\n${f.get("message")}`;
    location.href = `mailto:${D.contact.emails[0]}?subject=${encodeURIComponent("Consultation inquiry — " + f.get("topic"))}&body=${encodeURIComponent(body)}`;
    status.textContent = root.dataset.lang === "zh" ? "正在打开邮件应用……" : "Opening your email app…";
  });

  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
