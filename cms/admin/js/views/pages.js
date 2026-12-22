import { api } from "../api.js";
import { h, heading, when } from "../ui.js";

const STATUS = { draft: "Draft", published: "Published", changed: "Unpublished changes" };
export const badge = (status) => h("span", { class: `badge ${status}` }, STATUS[status]);

export async function pagesView({ me }, type) {
  const all = (await api.get("/pages")).filter((p) => p.type === type);
  const noun = type === "post" ? "post" : "page";
  const body = h("tbody");
  const filter = h("input", { type: "search", placeholder: `Search ${noun}s`, "aria-label": `Search ${noun}s`, oninput: draw });

  function draw() {
    const q = filter.value.trim().toLowerCase();
    const shown = all.filter((p) => [p.title, p.path, ...p.tags].some((s) => s.toLowerCase().includes(q)));
    body.replaceChildren(...shown.map((p) =>
      h("tr", {},
        h("td", {}, h("a", { class: "title", href: `#/edit/${p.id}` }, p.title)),
        h("td", {}, h("code", {}, p.path ? `/${p.path}/` : "/")),
        h("td", {}, badge(p.status)),
        h("td", { class: "muted" }, `${when(p.updatedAt)} by ${p.updatedBy}`),
        h("td", {}, p.status !== "draft" && h("a", { href: `${me.siteUrl}/${p.path ? `${p.path}/` : ""}`, target: "_blank", rel: "noopener" }, "View")))));
    if (!shown.length) body.append(h("tr", {}, h("td", { colspan: 5, class: "empty" }, q ? "Nothing matches your search." : `No ${noun}s yet.`)));
  }
  draw();
  return [
    heading(type === "post" ? "Posts" : "Pages", filter, h("a", { class: "button primary", href: `#/new/${type}` }, `New ${noun}`)),
    h("div", { class: "table" }, h("table", {},
      h("thead", {}, h("tr", {}, ["Title", "Address", "Status", "Last saved", ""].map((t) => h("th", {}, t)))), body)),
  ];
}
