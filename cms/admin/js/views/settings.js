import { api } from "../api.js";
import { action, field, guard, h, heading, toast } from "../ui.js";
import { pickMedia } from "./media.js";

export async function settingsView({ me, reload }) {
  const s = await api.get("/settings");
  const text = (key, props) => h("input", { value: s[key], ...props });
  const area = (key, rows, props) => h("textarea", { value: s[key], rows, ...props });
  const f = {
    title: text("title"), tagline: text("tagline"), description: area("description", 2), language: text("language", { class: "short" }),
    logo: text("logo"), favicon: text("favicon"),
    blogTitle: text("blogTitle"), blogPath: text("blogPath"), postsPerPage: text("postsPerPage", { type: "number", min: 1, max: 100, class: "short" }),
    headHtml: area("headHtml", 5, { class: "code", spellcheck: "false" }), footerHtml: area("footerHtml", 5, { class: "code", spellcheck: "false" }),
    noindex: h("input", { type: "checkbox", checked: s.noindex }),
    redirects: h("textarea", { class: "code", rows: 5, spellcheck: "false", value: s.redirects.map((r) => `${r.from} ${r.to}`).join("\n") }),
  };
  const collect = () => ({
    ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])),
    postsPerPage: Number(f.postsPerPage.value),
    noindex: f.noindex.checked,
    redirects: f.redirects.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [from, to = ""] = l.split(/\s+/);
      return { from, to };
    }),
  });
  const before = JSON.stringify(collect());
  guard(() => JSON.stringify(collect()) !== before);
  const image = (input) => h("div", { class: "with-button" }, input,
    action("Choose", async () => { const m = await pickMedia(me.siteUrl, true); if (m) input.value = m.url; }));
  const card = (title, ...fields) => h("section", { class: "card" }, h("h2", {}, title), fields);

  return [
    heading("Settings",
      action("Rebuild site", async () => {
        const r = await api.post("/rebuild");
        toast(`Site rebuilt: ${r.uploaded} of ${r.files} files updated`);
      }),
      action("Save and publish", async () => {
        await api.put("/settings", { ...s, ...collect() });
        guard();
        toast("Settings saved");
        await reload();
      }, { class: "primary" })),
    card("Site", field("Title", f.title), field("Tagline", f.tagline), field("Description", f.description, "Used by search engines for pages without their own."),
      field("Language", f.language, "Language code, such as en or pt-BR."), field("Logo", image(f.logo), "Replaces the title in the header."), field("Icon", image(f.favicon), "Shown in browser tabs.")),
    card("Blog", field("Title", f.blogTitle), field("Address", f.blogPath, "Where the list of posts appears. Existing posts keep their own addresses."), field("Posts per page", f.postsPerPage)),
    card("Search engines", field("Ask search engines not to list this site", f.noindex)),
    card("Redirects", field("One per line: old address, a space, new address", f.redirects, "Example: old-page /new-page/. Moving a published page adds one for you.")),
    card("Custom code", field("Before </head>, on every page", f.headHtml, "For analytics or verification tags."), field("Before </body>, on every page", f.footerHtml)),
  ];
}
