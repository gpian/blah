import { api } from "../api.js";
import { action, confirmDialog, field, guard, h, modal, slugify, toast, when } from "../ui.js";
import { pickMedia } from "./media.js";
import { badge } from "./pages.js";

const BLANK = {
  title: "", path: "", format: "markdown", body: "", template: "", excerpt: "", tags: [], image: "",
  seoTitle: "", seoDescription: "", noindex: false, css: "", js: "",
};

export async function editorView({ me, go, setNav, replaceUrl }, { id, type }) {
  const [settings, themes, loaded] = await Promise.all([
    api.get("/settings"), api.get("/themes"),
    id ? api.get(`/pages/${id}`) : { ...BLANK, type, date: new Date().toLocaleDateString("sv") }, // sv formats as YYYY-MM-DD
  ]);
  let page = loaded;
  const isPost = page.type === "post";
  const noun = isPost ? "post" : "page";
  setNav(isPost ? "#/posts" : "#/pages");
  const templates = themes.find((t) => t.id === settings.theme)?.templates ?? [];

  // ---- fields ----
  const text = (value, props = {}) => h("input", { value, ...props });
  const area = (value, rows, props = {}) => h("textarea", { value, rows, ...props });
  const f = {
    title: text(page.title, { class: "title-input", placeholder: "Title", "aria-label": "Title", maxlength: 200 }),
    path: text(page.path, { spellcheck: "false" }),
    format: h("select", { value: page.format, "aria-label": "Format" }, h("option", { value: "markdown" }, "Markdown"), h("option", { value: "html" }, "HTML")),
    body: area(page.body, 24, { class: "body-input", "aria-label": "Content", placeholder: "Write here…" }),
    template: h("select", { value: page.template },
      h("option", { value: "" }, "Default"),
      templates.map((t) => h("option", { value: t }, t[0].toUpperCase() + t.slice(1))),
      page.template && page.template !== "none" && !templates.includes(page.template) && h("option", { value: page.template }, `${page.template} (not in this theme)`),
      h("option", { value: "none" }, "None: the content is the whole HTML document")),
    date: text(page.date, { type: "date", required: true }),
    tags: text(page.tags.join(", ")),
    excerpt: area(page.excerpt, 3),
    image: text(page.image, { placeholder: "/media/…" }),
    seoTitle: text(page.seoTitle),
    seoDescription: area(page.seoDescription, 3),
    noindex: h("input", { type: "checkbox", checked: page.noindex }),
    css: area(page.css, 6, { class: "code", spellcheck: "false" }),
    js: area(page.js, 6, { class: "code", spellcheck: "false" }),
  };
  f.template.value = page.template;

  const collect = () => ({
    type: page.type,
    title: f.title.value, path: f.path.value, format: f.format.value, body: f.body.value,
    template: f.template.value, date: f.date.value, excerpt: f.excerpt.value, image: f.image.value.trim(),
    tags: f.tags.value.split(",").map((t) => t.trim()).filter(Boolean),
    seoTitle: f.seoTitle.value, seoDescription: f.seoDescription.value, noindex: f.noindex.checked,
    css: f.css.value, js: f.js.value,
  });
  let saved = JSON.stringify(collect());
  const changed = () => JSON.stringify(collect()) !== saved;
  guard(changed);

  // The address follows the title until someone edits it or the page exists.
  let autoPath = !id;
  f.title.addEventListener("input", () => {
    if (autoPath) f.path.value = (isPost ? `${settings.blogPath}/` : "") + slugify(f.title.value);
  });
  f.path.addEventListener("input", () => { autoPath = false; });

  // ---- saving ----
  const statusLine = h("div", { class: "status" });
  const unpublish = action("Unpublish", async () => {
    if (changed()) throw new Error("Save your changes first.");
    if (!(await confirmDialog(`Unpublish this ${noun}?`, "Visitors will no longer see it. It stays here as a draft.", "Unpublish"))) return;
    adopt(await api.post(`/pages/${page.id}/unpublish`));
    toast("Unpublished");
  });
  const remove = action("Delete", async () => {
    if (!(await confirmDialog(`Delete this ${noun}?`, `“${page.title}” will be removed here and from the site.`, "Delete"))) return;
    await api.del(`/pages/${page.id}`);
    toast("Deleted");
    go(isPost ? "#/posts" : "#/pages");
  }, { class: "danger" });
  const history = action("History", showHistory);

  function adopt(next) {
    page = next;
    drawStatus();
  }
  function drawStatus() {
    const live = page.livePath;
    statusLine.replaceChildren(
      ...[
        page.id ? badge(page.status) : h("span", { class: "muted" }, "Not saved yet"),
        page.id && h("span", { class: "muted" }, `Saved ${when(page.updatedAt)} by ${page.updatedBy}`),
        live !== undefined && h("a", { href: `${me.siteUrl}/${live ? `${live}/` : ""}`, target: "_blank", rel: "noopener" }, "View live"),
      ].filter(Boolean),
    );
    unpublish.hidden = live === undefined;
    remove.hidden = history.hidden = !page.id;
  }
  drawStatus();

  async function save() {
    if (!f.title.value.trim()) throw new Error("Give it a title first.");
    if (page.id && !changed()) return;
    const data = collect();
    const isNew = !page.id;
    const next = isNew ? await api.post("/pages", data) : await api.put(`/pages/${page.id}`, { ...data, version: page.version });
    f.path.value = next.path; // the server normalizes it
    autoPath = false;
    // Text typed while the request ran stays marked as unsaved.
    saved = JSON.stringify({ ...data, path: next.path });
    adopt(next);
    if (isNew) replaceUrl(`#/edit/${next.id}`);
  }

  async function showHistory() {
    const revisions = await api.get(`/pages/${page.id}/revisions`);
    const restored = await modal("History", (close) => h("ul", { class: "history" }, revisions.map((r) =>
      h("li", {}, h("div", {}, h("strong", {}, r.title), h("span", { class: "muted" }, `${when(r.updatedAt)} by ${r.updatedBy}`)),
        r.version === page.version
          ? h("span", { class: "muted" }, "Current")
          : action("Load", async () => close(await api.get(`/pages/${page.id}/revision?versionId=${encodeURIComponent(r.versionId)}`)))))));
    if (!restored) return;
    for (const key of Object.keys(f)) {
      if (key === "noindex") f[key].checked = restored[key];
      else f[key].value = key === "tags" ? restored.tags.join(", ") : restored[key];
    }
    toast("Older version loaded. Save to keep it.");
  }

  async function preview() {
    const { url } = await api.post("/preview", { ...collect(), title: f.title.value || "Untitled", id: page.id });
    await modal("Preview", () => {
      const frame = h("iframe", { src: url, title: "Page preview", sandbox: "allow-scripts allow-same-origin allow-forms allow-popups" });
      const width = (label, cls) => h("button", { type: "button", class: "quiet", onclick: () => { frame.className = cls; } }, label);
      return [h("div", { class: "actions" }, width("Desktop", ""), width("Phone", "phone"), h("a", { href: url, target: "_blank", rel: "noopener" }, "Open in a new tab")), frame];
    }, { class: "full" });
  }

  // ---- toolbar ----
  const insert = (before, after = "", placeholder = "") => {
    const { selectionStart: a, selectionEnd: b, value } = f.body;
    const chosen = value.slice(a, b) || placeholder;
    f.body.focus();
    f.body.setRangeText(before + chosen + after, a, b, "end");
    f.body.setSelectionRange(a + before.length, a + before.length + chosen.length);
  };
  const md = () => f.format.value === "markdown";
  const tool = (label, title, fn) => h("button", { type: "button", class: "quiet", title, "aria-label": title, onclick: fn }, label);
  const line = (mark, tag) => () => {
    const start = f.body.value.lastIndexOf("\n", f.body.selectionStart - 1) + 1;
    if (md()) f.body.setSelectionRange(start, f.body.selectionEnd);
    md() ? insert(mark) : insert(`<${tag}>`, `</${tag}>`);
  };
  const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const toolbar = h("div", { class: "toolbar", role: "toolbar", "aria-label": "Formatting" },
    tool("B", "Bold", () => (md() ? insert("**", "**", "bold") : insert("<strong>", "</strong>", "bold"))),
    tool("I", "Italic", () => (md() ? insert("_", "_", "italic") : insert("<em>", "</em>", "italic"))),
    tool("H2", "Heading", line("## ", "h2")),
    tool("H3", "Subheading", line("### ", "h3")),
    tool("Link", "Insert link", () => (md() ? insert("[", "](https://)", "link text") : insert('<a href="https://">', "</a>", "link text"))),
    tool("List", "List item", line("- ", "li")),
    tool("Quote", "Quote", line("> ", "blockquote")),
    tool("Code", "Code", () => (md() ? insert("`", "`", "code") : insert("<code>", "</code>", "code"))),
    action("Image or file", async () => {
      const m = await pickMedia(me.siteUrl);
      if (!m) return;
      if (md()) insert(m.image ? "![" : "[", `](${m.url})`, m.name);
      else insert(m.image ? `<img src="${m.url}" alt="${attr(m.name)}">` : `<a href="${m.url}">${attr(m.name)}</a>`);
    }, { class: "quiet" }),
    h("span", { class: "grow" }), f.format);

  const section = (title, ...children) => h("details", {}, h("summary", {}, title), children);
  return [
    h("div", { class: "heading editor-heading" },
      h("div", {}, h("h1", { class: "sr" }, page.id ? page.title : `New ${noun}`), statusLine),
      h("div", { class: "actions" }, action("Preview", preview),
        action("Save draft", async () => { await save(); toast("Saved"); }),
        action("Publish", async () => { await save(); adopt(await api.post(`/pages/${page.id}/publish`)); toast("Published"); }, { class: "primary" }))),
    h("div", { class: "editor" },
      h("div", { class: "writing" }, f.title, toolbar, f.body),
      h("aside", {},
        field("Address", f.path, isPost ? "Example: blog/my-post" : "Example: about/team. Leave empty for the home page."),
        isPost ? field("Date", f.date) : field("Template", f.template),
        field("Tags", f.tags, "Separate with commas."),
        field("Summary", f.excerpt, "Shown in lists and search results. Taken from the text if empty."),
        field("Image", h("div", { class: "with-button" }, f.image,
          action("Choose", async () => { const m = await pickMedia(me.siteUrl, true); if (m) f.image.value = m.url; })), "Shown at the top and when the page is shared."),
        section("Search engines", field("Title", f.seoTitle, "Replaces the page title in search results."),
          field("Description", f.seoDescription), field("Hide from search engines", f.noindex)),
        section("Custom CSS and JavaScript", field("CSS", f.css, "Applies to this page only."), field("JavaScript", f.js)),
        h("div", { class: "actions" }, history, unpublish, remove))),
  ];
}
