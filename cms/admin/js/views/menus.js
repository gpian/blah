import { api } from "../api.js";
import { action, guard, h, heading, toast } from "../ui.js";

export async function menusView({ reload }) {
  const [settings, pages] = await Promise.all([api.get("/settings"), api.get("/pages")]);
  const links = [
    { label: settings.blogTitle, url: `/${settings.blogPath}/` },
    ...pages.filter((p) => p.type === "page").map((p) => ({ label: p.title, url: p.path ? `/${p.path}/` : "/" })),
  ];
  const menus = structuredClone(settings.menus);
  const before = JSON.stringify(menus);
  guard(() => JSON.stringify(menus) !== before);

  function editor(key, title) {
    const items = menus[key];
    const list = h("ol", { class: "menu-items" });
    const move = (i, by) => { items.splice(i + by, 0, ...items.splice(i, 1)); draw(); };
    function draw() {
      list.replaceChildren(...items.map((item, i) =>
        h("li", {},
          h("input", { value: item.label, "aria-label": "Label", placeholder: "Label", oninput: (e) => { item.label = e.target.value; } }),
          h("input", { value: item.url, "aria-label": "Link", placeholder: "/about/ or https://…", oninput: (e) => { item.url = e.target.value; } }),
          h("button", { type: "button", class: "quiet", disabled: i === 0, "aria-label": `Move ${item.label} up`, onclick: () => move(i, -1) }, "↑"),
          h("button", { type: "button", class: "quiet", disabled: i === items.length - 1, "aria-label": `Move ${item.label} down`, onclick: () => move(i, 1) }, "↓"),
          h("button", { type: "button", class: "quiet danger", "aria-label": `Remove ${item.label}`, onclick: () => { items.splice(i, 1); draw(); } }, "Remove"))));
    }
    draw();
    const add = h("select", {
      "aria-label": `Add to ${title}`,
      onchange: () => {
        items.push(add.value === "custom" ? { label: "", url: "" } : { ...links[Number(add.value)] });
        add.value = "";
        draw();
      },
    }, h("option", { value: "" }, "Add a link…"), links.map((l, i) => h("option", { value: i }, `${l.label} (${l.url})`)), h("option", { value: "custom" }, "Custom link"));
    return h("section", { class: "card" }, h("h2", {}, title), list, add);
  }
  return [
    heading("Menus", action("Save and publish", async () => {
      await api.put("/settings", { ...settings, menus });
      guard();
      toast("Menus updated");
      await reload();
    }, { class: "primary" })),
    editor("main", "Main menu"), editor("footer", "Footer menu"),
  ];
}
