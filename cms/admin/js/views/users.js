import { api } from "../api.js";
import { action, confirmDialog, field, h, heading, run, toast } from "../ui.js";

const ROLES = [["editor", "Editor: pages, posts and media"], ["admin", "Admin: everything"]];
const roleSelect = (props) => h("select", props, ROLES.map(([v, label]) => h("option", { value: v }, label)));

export async function usersView({ me, reload }) {
  const users = await api.get("/users");
  const email = h("input", { type: "email", required: true });
  const role = roleSelect({ value: "editor" });
  const invite = h("button", { class: "primary" }, "Send invitation");
  return [
    heading("Users"),
    h("div", { class: "table" }, h("table", {},
      h("thead", {}, h("tr", {}, ["Email", "Role", "Status", ""].map((t) => h("th", {}, t)))),
      h("tbody", {}, users.map((u) => {
        const self = u.id === me.id;
        const select = roleSelect({ value: u.role, disabled: self, "aria-label": `Role of ${u.email}` });
        select.addEventListener("change", async () => {
          const ok = await run(select, async () => { await api.put(`/users/${u.id}`, { role: select.value }); toast("Role changed"); return true; });
          if (!ok) select.value = u.role;
          else u.role = select.value;
        });
        return h("tr", {}, h("td", {}, u.email, self && h("span", { class: "muted" }, " (you)")), h("td", {}, select),
          h("td", { class: "muted" }, u.status === "FORCE_CHANGE_PASSWORD" ? "Invited" : "Active"),
          h("td", {}, !self && action("Remove", async () => {
            if (!(await confirmDialog("Remove user?", `${u.email} will no longer be able to sign in.`, "Remove"))) return;
            await api.del(`/users/${u.id}`);
            toast("User removed");
            await reload();
          }, { class: "quiet danger" })));
      })))),
    h("section", { class: "card" }, h("h2", {}, "Invite someone"),
      h("form", {
        onsubmit: (e) => {
          e.preventDefault();
          run(invite, async () => { await api.post("/users", { email: email.value, role: role.value }); toast("Invitation sent"); await reload(); });
        },
      }, field("Email", email, "They get a temporary password by email."), field("Role", role), invite)),
  ];
}
