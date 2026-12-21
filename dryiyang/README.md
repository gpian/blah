# dryiyang.com — redesign concepts

Independent redesigns of <https://www.dryiyang.com> (Dr. Yi Yang 杨意, clinical psychologist and supervisor). Every concept uses the site's real content: bio, training, services, testimonials, the book, blog posts and videos. Each is plain HTML, CSS and vanilla JavaScript, with no build step and no frameworks.

Open `index.html` in this folder to browse all concepts from a gallery, or open any `NN-name/index.html` directly.

| # | Folder | Idea | Notable interactions |
|---|--------|------|----------------------|
| 01 | `01-serene` | Calm sage and cream single page | EN / 中文 toggle (remembered; follows browser language by default), testimonial carousel, book accordions, "load more" posts |
| 02 | `02-editorial` | Multi-page magazine (Home, About, Journal, Contact) | Journal category filter plus search, shared header and footer across pages |
| 03 | `03-bridge` | English and Chinese side by side | View switch EN / both / 中文, training timeline, book tabs with arrow keys, tap-to-copy WeChat ID |
| 04 | `04-nocturne` | Dark, calm night theme | Guided breathing exercise, full-screen menu (Esc closes), count-up stats, swipeable testimonial stack |
| 05 | `05-clinic` | Conversion-focused practice site | "Who I help" tabs that prefill the form, FAQ, validated booking form, sticky mobile call bar, Psychologist JSON-LD |
| 06 | `06-ink` | Chinese-first ink-wash aesthetic | Vertical title, seal stamps, category filter, WeChat copy panel, EN toggle |
| 07 | `07-bento` | Pastel bento tile grid | "What's on your mind?" topic picker (with crisis numbers), pausable testimonial marquee |
| 08 | `08-swiss` | Swiss typographic grid | Live Eastern Time clock, accordion service index, writing list filter with a hover image preview, section highlighting |
| 09 | `09-journey` | Scrollytelling in eight chapters | Sky moves from night to day with scroll progress, chapter rail, changing stage visuals, j / k keys to jump chapters |
| 10 | `10-garden` | Warm, hand-drawn garden theme | Flip-over seed-packet services, a plant that grows across the book's three advice tabs, mailto contact form |
| 11 | `11-companion` | App-style site with hash-routed views | "How are you feeling?" check-in that suggests posts and videos (with crisis numbers), searchable article feed, bottom tab bar on mobile |
| 12 | `12-riso` | Two-colour risograph zine | Duotone halftone photos, overprinted type that slips on scroll, ticker, tear-off contact tabs (WeChat tab copies the ID) |
| 13 | `13-essential` | Accessibility-first, text-only | System fonts, AAA contrast, saved text-size and dark-mode controls, print stylesheet, works fully without JavaScript |
| 14 | `14-panorama` | Cinematic horizontal panels | Vertical scroll drives the horizontal track on desktop, arrow keys step panels, stacked layout on mobile |
| 15 | `15-conversation` | Guided Q&A in chat form | Tap-to-ask questions answered with text from the site (not a live chat or AI), typing indicator, contact and crisis cards |
| 16 | `16-card` | Mobile link-in-bio with a flippable business card | Save contact (.vcf download), Web Share / copy link, WeChat ID copy, tilt-on-hover card |
| 17 | `17-margins` | Long-form letter in a Tufte-style layout | Numbered sidenotes and margin figures that collapse into tap-to-open notes on mobile, notes on/off toggle, section tracker, print styles |
| 18 | `18-library` | Resource hub for articles, videos, WeChat posts and the book | Type and topic filters, search, filter state in the URL, star to save (kept in localStorage) with a saved-items drawer |
| 19 | `19-orbit` | Radial services menu around Yi's portrait | Ring rotates the chosen service to the top; ARIA tabs with arrow, Home and End keys, swipe, prev and next buttons |
| 20 | `20-brutalist` | Raw brutalist grid with oversized type and acid yellow | Native `<details>` services index (works without JS), cursor-following post previews, saved Invert colour toggle, WeChat ID copy |
| 21 | `21-deck` | Keynote-style slide deck in 16 slides | Arrow, Page, Home and End keys, swipe, progress bar, `#/n` slide URLs, overview grid (O or Esc), inactive slides inert, stacks without JS |
| 22 | `22-atlas` | Cartographic journey on a dot-matrix world map | Inline SVG land dots generated from Natural Earth (world-atlas), animated route arcs, stop list with arrow keys, play/pause, mobile map pans to the current stop |
| 23 | `23-broadsheet` | Newspaper front page with a blackletter masthead | English / 中文 edition toggle using the site’s own Chinese page (saved), today’s dateline, CSS columns, print stylesheet and print button |
| 24 | `24-aurora` | Dark aurora sky with frosted-glass cards | CSS-only drifting aurora, scroll-linked word-by-word reveal (full text kept for screen readers), pointer glow and tilt on fine pointers, all motion off with reduced motion |
| 25 | `25-bauhaus` | Bauhaus geometry in red, blue and yellow | Shape tiles as an accordion (one open, `aria-expanded`, all open without JS), pointer-parallax hero composition, colour-block contact grid |
| 26 | `26-papercut` | Layered paper landscape with parallax depth | Four SVG hill layers moving at different speeds, SVG-noise paper texture, cards unfold (rotateX) on entry, header turns solid on scroll, static with reduced motion |
| 27 | `27-desktop` | A made-up desktop OS with draggable windows | Pointer-captured window dragging, focus-to-front, Esc closes and returns focus to its icon, dock of open windows, full-screen sheets on phones, plain stacked sections without JS |
| 28 | `28-split` | Split screen with a sticky, crossfading image panel | Panel and progress dots follow the section crossing mid-screen, header link marks the current section, single column with inline photo on phones |
| 29 | `29-intake` | Guided consultation-request builder | Five steps with progress, validation and focus management; licensure note for other locations; composes a `mailto:` draft (Gmail or QQ) or copies the text; crisis banner; plain `mailto` form without JS |
| 30 | [Kinetic](30-kinetic/) | Kinetic typography: letter rise-in headline, marquees that speed up with scroll velocity, magnetic CTA, hover-image post list |
| 31 | [Terminal](31-terminal/) | Command-line site with clickable commands, Tab completion, history and `#command` deep links; the command outputs are a readable document without JS |
| 32 | [Exhibition](32-exhibition/) | Museum hall: vertical scroll drives a horizontal walk through rooms with wall labels; keyboard focus and nav links scroll the hall; plain vertical rooms on phones, without JS or with reduced motion |
| 33 | [A Letter](33-letter/) | Envelope with wax seal opens (flap animation) to a personal letter built from the site’s own text; enclosures (services, CV, book, blog clippings, testimonials) and a reply postcard; letter shown directly without JS |
| 34 | [Soft](34-soft/) | Neumorphic (raised/inset) interface; audience selector highlights matching services with a live status; whole-page English/中文 toggle using the site’s Chinese text, remembered across visits |
| 35 | [Daylight](35-daylight/) | Scroll-driven sky that interpolates through six colour stops (dawn → night) with a sun/moon on an SVG arc, stars at night, and an hour-of-day header that tracks the section in view |
| 36 | [Comic](36-comic/) | Pop-art comic grid with halftone photo panels, captions and speech bubbles quoting the site; panels pop in on scroll; guided reading mode (arrow keys, Esc) focuses one panel at a time |
| 37 | [The Room](37-room/) | Generated isometric SVG room (`room-generator.py`) whose objects are focusable links that open the matching section in a side panel; hover captions, chip list alternative, `#section` deep links; all sections stacked without JS |
| 38 | [Network](38-network/) | Hand-rolled force layout (no library) of categories ↔ posts, fitted to the canvas, gently floating; topic buttons and graph nodes filter the article list with a live status; list works without JS |

## Shared pieces

- `assets/data.js` holds the shared content (`window.DRYY`): the 12 latest blog posts with categories, WeChat articles, videos, book store links, and contact details. Several designs render their lists from it.
- `assets/img/` holds images downloaded from the live site and renamed to ASCII: logo variants, portraits, book cover, endorser photos, and blog and video thumbnails. Large images are resized to 1400px or less.
- `content/original-site-text.md` holds the text extracted from each page of the original site, kept for reference.
- `gallery/` holds the screenshots used by the gallery page.

## Notes

- Blog, video and WeChat links point to the live site, so the redesigns don't duplicate the full article archive (about 130 posts).
- Contact forms open the visitor's email app (`mailto:`) instead of sending data anywhere. Newsletter forms post to the site's existing Brevo (sendinblue) form endpoint.
- Every design is responsive (checked at 1366px and 390px wide), works with keyboard navigation, and respects `prefers-reduced-motion`. Most keep their core text visible without JavaScript. `13-essential` works fully without it, while `11-companion` (a client-side app) needs it.
- Every page passes an automated axe-core WCAG 2 A/AA check (desktop, default state).
- Fonts load from Google Fonts, except `13-essential`, which uses system fonts. Everything else is local.
