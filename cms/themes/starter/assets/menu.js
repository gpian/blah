// Collapses the main menu behind a button on small screens. Without JavaScript the menu stays visible.
const button = document.querySelector(".menu-toggle");
if (button) {
  const menu = document.getElementById("main-menu");
  button.hidden = false;
  menu.classList.add("collapsible");
  button.addEventListener("click", () => {
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("open", open);
  });
}
