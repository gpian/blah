/* Progressive enhancement only: everything above works without this file. */
(function () {
  const root = document.documentElement, D = window.DRYY;
  const KEY = "dryy-essential";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
  const save = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} };
  const prefs = load();

  /* text size: 90% – 150% */
  const sizes = ["90%", "100%", "112%", "125%", "137%", "150%"];
  let si = Math.max(0, sizes.indexOf(prefs.size || "100%"));
  const setSize = i => { si = Math.min(sizes.length - 1, Math.max(0, i)); root.style.setProperty("--size", sizes[si]); prefs.size = sizes[si]; save(prefs);
    document.getElementById("smaller").disabled = si === 0; document.getElementById("larger").disabled = si === sizes.length - 1; };
  document.getElementById("smaller").addEventListener("click", () => setSize(si - 1));
  document.getElementById("larger").addEventListener("click", () => setSize(si + 1));
  setSize(si);

  /* theme: follows the system until the visitor chooses */
  const btn = document.getElementById("theme");
  const isDark = () => root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const sync = () => { const d = isDark(); btn.setAttribute("aria-pressed", d); btn.textContent = d ? "Light" : "Dark"; btn.setAttribute("aria-label", d ? "Switch to light theme" : "Switch to dark theme"); };
  btn.addEventListener("click", () => { root.dataset.theme = isDark() ? "light" : "dark"; prefs.theme = root.dataset.theme; save(prefs); sync(); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", sync);
  sync();

  if (!D) return;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  document.getElementById("posts").innerHTML = D.posts.slice(0, 8).map(p =>
    `<li><a href="${p.url}" lang="zh-CN">${esc(p.title)}</a> <time datetime="${p.date}">${p.date}</time></li>`).join("");
  document.getElementById("stores").innerHTML = D.bookStores.flatMap(r => r.stores.map(([n, u]) => `<a href="${u}">${esc(n)}</a>`)).join(", ");
  document.getElementById("newsletter").action = D.contact.newsletterAction;
  document.getElementById("year").textContent = new Date().getFullYear();
})();
