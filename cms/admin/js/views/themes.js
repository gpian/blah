import { api } from "../api.js";
import { action, confirmDialog, field, guard, h, heading, modal, promptDialog, toast } from "../ui.js";

function settingInput(s, value) {
  if (s.type === "boolean") return h("input", { type: "checkbox", checked: value === true });
  if (s.type === "select") return h("select", { value }, s.options.map((o) => h("option", { value: o.value }, o.label)));
  if (s.type === "color" && /^#[0-9a-f]{6}$/i.test(value)) return h("input", { type: "color", value });
  return h("input", { type: s.type === "number" ? "number" : "text", step: "any", value });
}
const read = (s, el) => (s.type === "boolean" ? el.checked : s.type === "number" ? Number(el.value) : el.value);

export async function themesView({ go, reload }) {
  const [settings, themes] = await Promise.all([api.get("/settings"), api.get("/themes")]);

  async function preview(theme) {
    const pages = await api.get("/pages");
    const home = pages.find((p) => p.path === "") ?? pages[0];
    const page = home ? await api.get(`/pages/${home.id}`) : { type: "page", title: "Sample page", path: "sample", body: "## A heading\n\nSome text." };
    const { url } = await api.post("/preview", { ...page, themeId: theme.id });
    await modal(`Preview: ${theme.name}`, () => h("iframe", { src: url, title: "Theme preview", sandbox: "allow-scripts allow-same-origin" }), { class: "full" });
  }

  function customize(theme) {
    const values = settings.themeSettings[theme.id] ?? {};
    const inputs = theme.settings.map((s) => [s, settingInput(s, values[s.key] ?? s.default)]);
    const save = async (next, close) => {
      await api.put("/settings", { ...settings, themeSettings: { ...settings.themeSettings, [theme.id]: next } });
      toast("Theme updated");
      close(true);
    };
    return modal(`Customize ${theme.name}`, (close) => [
      inputs.map(([s, el]) => field(s.label, el)),
      h("div", { class: "actions" },
        action("Reset to defaults", () => save({}, close)),
        action("Save and publish", () => save(Object.fromEntries(inputs.map(([s, el]) => [s.key, read(s, el)])), close), { class: "primary" })),
    ]).then((saved) => saved && reload());
  }

  const card = (t) => {
    const active = t.id === settings.theme;
    return h("section", { class: `card theme${active ? " active" : ""}` },
      h("h2", {}, t.name, active && h("span", { class: "badge published" }, "Active")),
      h("p", {}, t.error ? h("span", { class: "error" }, t.error) : t.description),
      h("div", { class: "swatches", "aria-hidden": "true" }, t.settings.filter((s) => s.type === "color").map((s) => {
        const swatch = h("span", { title: s.label });
        swatch.style.background = settings.themeSettings[t.id]?.[s.key] ?? s.default;
        return swatch;
      })),
      h("div", { class: "actions" },
        !active && !t.error && action("Activate", async () => {
          await api.put("/settings", { ...settings, theme: t.id });
          toast(`${t.name} is now live`);
          await reload();
        }, { class: "primary" }),
        !t.error && action("Preview", () => preview(t)),
        !t.error && t.settings.length > 0 && action("Customize", () => customize(t)),
        !t.error && action("Copy", async () => {
          const name = await promptDialog(`Copy ${t.name}`, "Name of the new theme", "Copy", `${t.name} copy`);
          if (!name) return;
          const made = await api.post("/themes", { from: t.id, name });
          go(`#/theme/${made.id}`);
        }),
        !t.builtin && h("a", { class: "button", href: `#/theme/${t.id}` }, "Edit code"),
        !t.builtin && !active && action("Delete", async () => {
          if (!(await confirmDialog("Delete theme?", `${t.name} and its files will be deleted.`, "Delete"))) return;
          await api.del(`/themes/${t.id}`);
          toast("Theme deleted");
          await reload();
        }, { class: "danger" })));
  };
  return [heading("Themes"), h("p", { class: "muted" }, "Copy a theme to change its templates and styles."), h("div", { class: "cards" }, themes.map(card))];
}

export async function themeCodeView({ reload }, id) {
  const theme = await api.get(`/themes/${id}`);
  if (theme.builtin) throw new Error("Built-in themes are read-only. Make a copy to edit it.");
  const files = { ...theme.files };
  const before = JSON.stringify(files);
  guard(() => JSON.stringify(files) !== before);
  let open = "layout.liquid" in files ? "layout.liquid" : Object.keys(files)[0];
  const code = h("textarea", { class: "code", rows: 32, spellcheck: "false", oninput: () => { files[open] = code.value; } });
  const list = h("ul", { class: "files" });
  const draw = () => {
    code.value = files[open];
    code.setAttribute("aria-label", `Contents of ${open}`);
    list.replaceChildren(...Object.keys(files).sort().map((name) =>
      h("li", {}, h("button", { type: "button", class: "link", "aria-current": name === open && "true", onclick: () => { open = name; draw(); } }, name))));
  };
  draw();
  return [
    heading(`Theme: ${JSON.parse(theme.files["theme.json"]).name}`,
      action("New file", async () => {
        const name = await promptDialog("New file", "Name, such as page.wide.liquid or assets/extra.css", "Create");
        if (!name) return;
        if (name in files) throw new Error("That file already exists.");
        files[name] = "";
        open = name;
        draw();
      }),
      action("Delete file", async () => {
        if (open === "theme.json") throw new Error("A theme needs its theme.json.");
        if (!(await confirmDialog("Delete file?", `${open} will be removed when you save.`, "Delete"))) return;
        delete files[open];
        open = "theme.json";
        draw();
      }),
      action("Save", async () => {
        await api.put(`/themes/${id}`, { files, version: theme.version });
        guard();
        toast("Theme saved");
        await reload();
      }, { class: "primary" })),
    h("div", { class: "code-editor" }, list, code),
  ];
}
