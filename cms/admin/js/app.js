import { api, hooks } from "./api.js";
import { loadConfig, signedIn, signInView, signOut } from "./auth.js";
import { confirmDialog, guard, h, isDirty } from "./ui.js";
import { editorView } from "./views/editor.js";
import { mediaView } from "./views/media.js";
import { menusView } from "./views/menus.js";
import { pagesView } from "./views/pages.js";
import { settingsView } from "./views/settings.js";
import { themeCodeView, themesView } from "./views/themes.js";
import { usersView } from "./views/users.js";

const app = document.getElementById("app");
const NAV = [
  ["#/pages", "Pages"], ["#/posts", "Posts"], ["#/media", "Media"],
  ["#/menus", "Menus", true], ["#/themes", "Themes", true], ["#/settings", "Settings", true], ["#/users", "Users", true],
];
const ROUTES = [
  [/^#\/pages$/, "#/pages", (c) => pagesView(c, "page")],
  [/^#\/posts$/, "#/posts", (c) => pagesView(c, "post")],
  [/^#\/new\/(page|post)$/, null, (c, type) => editorView(c, { type })],
  [/^#\/edit\/([\w-]+)$/, null, (c, id) => editorView(c, { id })],
  [/^#\/media$/, "#/media", mediaView],
  [/^#\/menus$/, "#/menus", menusView],
  [/^#\/themes$/, "#/themes", themesView],
  [/^#\/theme\/([\w-]+)$/, "#/themes", themeCodeView],
  [/^#\/settings$/, "#/settings", settingsView],
  [/^#\/users$/, "#/users", usersView],
];

let me;
let main;
let current = "";
let sequence = 0;

function showSignIn(notice) {
  guard();
  main = undefined;
  app.replaceChildren(signInView(boot, notice));
}
hooks.signedOut = () => {
  // Keep an open editor on screen so unsaved text can still be copied.
  if (!isDirty()) showSignIn("Your session has ended. Please sign in again.");
};

async function boot() {
  try {
    me = await api.get("/me");
  } catch (e) {
    if (main === undefined && !signedIn()) return showSignIn();
    return app.replaceChildren(h("div", { class: "signin" }, h("h1", {}, "Cannot open the admin"), h("p", {}, e.message),
      h("button", { onclick: async () => { await signOut(); showSignIn(); } }, "Sign out")));
  }
  main = h("main", { id: "main", tabindex: "-1" });
  app.replaceChildren(
    h("div", { class: "shell" },
      h("nav", { class: "side", "aria-label": "Admin" },
        NAV.filter(([, , admin]) => !admin || me.role === "admin").map(([href, label]) => h("a", { href }, label)),
        h("div", { class: "side-end" },
          h("a", { href: me.siteUrl, target: "_blank", rel: "noopener" }, "View site ↗"),
          h("span", { class: "who", title: me.email }, me.email),
          h("button", { class: "link", onclick: async () => { await signOut(); showSignIn(); } }, "Sign out"))),
      main));
  current = "";
  await route();
}

async function route() {
  const target = location.hash || "#/pages";
  if (!main || target === current) return;
  if (isDirty()) {
    history.replaceState(null, "", current);
    if (!(await confirmDialog("Discard changes?", "This page has changes you have not saved.", "Discard"))) return;
    guard();
    location.hash = target;
    return;
  }
  guard();
  current = target;
  const mine = ++sequence;
  const found = ROUTES.map(([pattern, nav, view]) => ({ m: pattern.exec(target), nav, view })).find((r) => r.m);
  main.replaceChildren(h("p", { class: "loading" }, "Loading…"));
  let content;
  let nav = found?.nav;
  try {
    if (!found) throw new Error("There is no such page in the admin.");
    const ctx = { me, go, reload: () => { current = ""; return route(); }, setNav: (n) => { nav = n; },
      /** Changes the address without redrawing the view. */
      replaceUrl: (hash) => { current = hash; history.replaceState(null, "", hash); } };
    content = await found.view(ctx, ...found.m.slice(1));
  } catch (e) {
    content = h("div", {}, h("h1", {}, "This did not load"), h("p", {}, e.message), h("button", { onclick: () => { current = ""; route(); } }, "Try again"));
  }
  if (mine !== sequence || !main) return; // the user has moved on
  for (const a of app.querySelectorAll(".side a")) {
    if (a.getAttribute("href") === nav) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  main.replaceChildren(...[content].flat());
  document.title = `${main.querySelector("h1")?.textContent || "Admin"} · Site admin`;
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
}

function go(hash) {
  guard();
  if (location.hash === hash) return route();
  location.hash = hash;
}

addEventListener("hashchange", route);
await loadConfig();
if (signedIn()) await boot();
else showSignIn();
