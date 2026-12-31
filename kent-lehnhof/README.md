# Kent Lehnhof website

Live at https://kentlehnhof.com, in Kent's Cloudflare account. A push to `main` publishes this folder.

- `index.html`, `library.html`, `about.html`, `cv.html`, `understanding-shakespeares-plays.html` (the book), `teachers.html`, `visits.html`, `contact.html`: the pages
- `privacy.html`, `terms.html`, `accessibility.html`: policies. Keep them true: update privacy before adding analytics, an embed, a spam check or a new form field
- `style.css`: colors are at the top
- `site.js`: form checks
- `edit.html`, `edit.js`, `edit.css`, `edit-preview.css`, `render.js`: Kent's editing page. **Read `server/HOW-EDITING-WORKS.md` before changing any page**
- `server/`: emails the forms to Kent, and saves his edits
- `wrangler.jsonc`: Cloudflare settings
- `_headers`: security rules. Update the first one before adding any outside script, font, image or embed
- `assets/`: covers, photo, fonts

After editing `style.css` or `site.js`, change the `?v=` code after its name in every page so visitors get the new version.

## Search engines

Open since December 27, 2026, after Nate confirmed the photo, wording, prices and cover permissions. `edit.html` and `404.html` keep their `noindex` line. New page: add it to `sitemap.xml` and `llms.txt`, and give it its own title, description and canonical link.

`8ffd7e3135ed96430f614ad3b5817343.txt` is the IndexNow key (Bing and others). It's public on purpose, so keep it.

Share picture: `assets/share.jpg` (1200 x 630). Book and author details for search engines sit in the `application/ld+json` block of each page. Keep them matching what the page says. Instagram: @kentlehnhof and @understandingshakespeare, linked in every footer and on Contact.

Teacher sign-ups: the form on `teachers.html` emails each one to Kent (`server/worker.js`). Nothing is stored on the site and no list tool is connected yet. Connecting one means updating `privacy.html` first.
