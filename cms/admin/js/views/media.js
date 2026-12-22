import { api, upload } from "../api.js";
import { action, confirmDialog, h, heading, modal, run, toast, when } from "../ui.js";

const isImage = (url) => /\.(jpe?g|png|gif|webp|avif|svg|ico)$/.test(url);
const nameOf = (url) => url.split("/").pop().replace(/^[0-9a-f]{8}-/, "");
const size = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A button that uploads the chosen files, then calls done with their URLs. */
function uploadButton(done) {
  const input = h("input", { type: "file", multiple: true, hidden: true });
  const button = h("button", { type: "button", class: "primary", onclick: () => input.click() }, "Upload files");
  input.addEventListener("change", () => run(button, async () => {
    const urls = [];
    try {
      for (const file of input.files) urls.push(await upload(file));
    } finally {
      input.value = "";
      if (urls.length) {
        toast(urls.length === 1 ? "File uploaded" : `${urls.length} files uploaded`);
        await done(urls);
      }
    }
  }));
  return h("span", {}, input, button);
}

const thumb = (siteUrl, item) =>
  isImage(item.url)
    ? h("img", { src: siteUrl + item.url, alt: "", loading: "lazy" })
    : h("span", { class: "filetype" }, item.url.split(".").pop());

export async function mediaView({ me, reload }) {
  const items = await api.get("/media");
  const remove = async (item) => {
    if (!(await confirmDialog("Delete file?", `${nameOf(item.url)} will be deleted for good.`, "Delete"))) return;
    const url = `/media?key=${encodeURIComponent(item.key)}`;
    try {
      await api.del(url);
    } catch (e) {
      if (e.status !== 409) throw e;
      if (!(await confirmDialog("File is in use", `It is ${e.message}. Those places will show a missing file.`, "Delete anyway"))) return;
      await api.del(`${url}&force=1`);
    }
    toast("File deleted");
    await reload();
  };
  return [
    heading("Media", uploadButton(reload)),
    items.length === 0 && h("p", { class: "empty" }, "No files yet. Upload images, documents, audio or video to use on your pages."),
    h("ul", { class: "media" }, items.map((item) =>
      h("li", {}, h("a", { class: "thumb", href: me.siteUrl + item.url, target: "_blank", rel: "noopener", "aria-label": `Open ${nameOf(item.url)}` }, thumb(me.siteUrl, item)),
        h("strong", { title: nameOf(item.url) }, nameOf(item.url)),
        h("span", { class: "muted" }, `${size(item.size)} · ${when(item.uploadedAt)}`),
        h("div", { class: "actions" },
          action("Copy link", async () => { await navigator.clipboard.writeText(item.url); toast("Link copied"); }, { class: "quiet" }),
          action("Delete", () => remove(item), { class: "quiet danger" }))))),
  ].filter(Boolean);
}

/** Lets the user choose or upload a file; resolves with { url, image, name } or undefined. */
export async function pickMedia(siteUrl, imagesOnly = false) {
  const items = (await api.get("/media")).filter((i) => !imagesOnly || isImage(i.url));
  const url = await modal(imagesOnly ? "Choose an image" : "Choose a file", (close) => [
    h("div", { class: "actions" }, uploadButton((urls) => close(urls[0]))),
    items.length === 0 && h("p", { class: "empty" }, "Nothing uploaded yet."),
    h("ul", { class: "media pick" }, items.map((item) =>
      h("li", {}, h("button", { type: "button", class: "thumb", onclick: () => close(item.url) }, thumb(siteUrl, item), h("span", {}, nameOf(item.url)))))),
  ], { class: "large" });
  return url && { url, image: isImage(url), name: nameOf(url).replace(/\.\w+$/, "").replaceAll("-", " ") };
}
