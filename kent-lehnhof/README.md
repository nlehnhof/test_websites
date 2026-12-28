# Kent Lehnhof website

Live at https://kentlehnhof.com, in Kent's Cloudflare account. A push to `main` publishes this folder.

- `index.html`, `library.html`, `about.html`, `visits.html`, `contact.html`: the pages
- `privacy.html`, `terms.html`, `accessibility.html`: policies. Keep them true: update privacy before adding analytics, an embed, a spam check or a new form field
- `style.css`: colors are at the top
- `site.js`: form checks
- `edit.html`, `edit.js`, `edit.css`, `edit-preview.css`, `render.js`: Kent's editing page. **Read `server/HOW-EDITING-WORKS.md` before changing any page**
- `server/`: emails the forms to Kent, and saves his edits
- `wrangler.jsonc`: Cloudflare settings
- `_headers`: security rules. Update the first one before adding any outside script, font, image or embed
- `assets/`: covers, photo, fonts

After editing `style.css` or `site.js`, change the `?v=` code after its name in every page so visitors get the new version.

## Before search engines can list it

1. Get Kent's final photo and his OK on the wording and prices.
2. Get the publishers' OK for the covers, and larger files if they offer them.
3. Remove the `noindex` line from every page except `edit.html`.
