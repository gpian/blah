// Small DOM helpers. Text always goes through text nodes, so stored content cannot inject markup.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "class") el.className = v;
    else if (k === "value" || k === "checked" || k === "disabled" || k === "hidden") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, children);
  // A select can only take its value once its options exist.
  if (tag === "select" && props?.value !== undefined) el.value = props.value;
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
}

export function toast(message, kind = "ok") {
  const el = h("div", { class: `toast ${kind}` }, message);
  const toasts = document.getElementById("toasts");
  // A new message replaces old confirmations; errors stay until they time out.
  for (const old of toasts.querySelectorAll(".toast:not(.error)")) old.remove();
  toasts.append(el);
  // Showing the popover again lifts it above any dialog that is open.
  if (toasts.matches(":popover-open")) toasts.hidePopover();
  toasts.showPopover();
  setTimeout(() => el.remove(), kind === "error" ? 9000 : 4000);
}

/** Runs an async action from a button: disables it meanwhile and shows any error. */
export function action(label, fn, props = {}) {
  const button = h("button", { type: "button", ...props, onclick: () => run(button, fn) }, label);
  return button;
}
export async function run(button, fn) {
  if (button) button.disabled = true;
  try {
    return await fn();
  } catch (e) {
    toast(e.message, "error");
  } finally {
    if (button) button.disabled = false;
  }
}

let ids = 0;
/** Label + control + optional hint, wired together for assistive technology. */
export function field(label, control, hint) {
  const input = control.matches("input, select, textarea") ? control : control.querySelector("input, select, textarea");
  input.id ||= `f${++ids}`;
  if (input.type === "checkbox") {
    return h("div", { class: "field check" }, control, h("label", { for: input.id }, label));
  }
  if (hint) input.setAttribute("aria-describedby", `${input.id}-hint`);
  return h("div", { class: "field" }, h("label", { for: input.id }, label), control,
    hint && h("p", { class: "hint", id: `${input.id}-hint` }, hint));
}

/** Opens a modal. `build(close)` returns its content; resolves with the value given to close. */
export function modal(title, build, props = {}) {
  return new Promise((resolve) => {
    let result;
    const dialog = h("dialog", { "aria-label": title, ...props });
    const close = (value) => { result = value; dialog.close(); };
    dialog.append(
      h("header", {}, h("h2", {}, title), h("button", { type: "button", class: "quiet", onclick: () => close(), "aria-label": "Close" }, "✕")),
      h("div", { class: "dialog-body" }, build(close)),
    );
    dialog.addEventListener("close", () => { dialog.remove(); resolve(result); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export const confirmDialog = (title, text, verb) =>
  modal(title, (close) => [
    h("p", {}, text),
    h("div", { class: "actions" },
      h("button", { type: "button", onclick: () => close(false) }, "Cancel"),
      h("button", { type: "button", class: "danger", onclick: () => close(true) }, verb)),
  ], { class: "small" });

export const promptDialog = (title, label, verb, value = "") =>
  modal(title, (close) => {
    const input = h("input", { value, required: true });
    return h("form", { onsubmit: (e) => { e.preventDefault(); close(input.value.trim()); } },
      field(label, input),
      h("div", { class: "actions" },
        h("button", { type: "button", onclick: () => close() }, "Cancel"), h("button", { class: "primary" }, verb)));
  }, { class: "small" });

export const heading = (title, ...buttons) => h("div", { class: "heading" }, h("h1", {}, title), h("div", { class: "actions" }, buttons));

export const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export const slugify = (s) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Unsaved-changes guard: a view registers a function that says whether it has changes.
let dirty = () => false;
export const guard = (fn) => { dirty = fn ?? (() => false); };
export const isDirty = () => dirty();
addEventListener("beforeunload", (e) => { if (dirty()) e.preventDefault(); });
