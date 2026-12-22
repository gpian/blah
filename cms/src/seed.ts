/** What a new tenant's site contains right after its first deployment. */
import { PageInput, SettingsInput } from "./model.ts";

export function seedContent(siteName: string, theme: string) {
  const page = (p: Record<string, unknown>) => PageInput.parse(p);
  return {
    settings: SettingsInput.parse({
      title: siteName,
      theme,
      menus: { main: [{ label: "Home", url: "/" }, { label: "Blog", url: "/blog/" }, { label: "About", url: "/about/" }] },
    }),
    pages: [
      page({
        type: "page",
        title: "Home",
        path: "",
        template: "landing",
        excerpt: "This is your new home page. Sign in to the admin to make it yours.",
        body: "## Welcome\n\nEverything on this site can be edited in the admin: pages, posts, menus, images and the theme.\n",
      }),
      page({ type: "page", title: "About", path: "about", body: `Tell visitors about ${siteName}.\n` }),
      page({
        type: "post",
        title: "Hello, world",
        path: "blog/hello-world",
        tags: ["News"],
        body: "This is your first post. Edit it, or delete it and write your own.\n",
      }),
    ],
  };
}
