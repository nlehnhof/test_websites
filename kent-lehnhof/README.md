# Kent Lehnhof website

Plain HTML, CSS and one small script. No build step: edit a page and upload it.

- `index.html`, `library.html`, `about.html`, `visits.html`, `contact.html`: the pages
- `privacy.html`, `terms.html`, `accessibility.html`: policies. Keep them true: update privacy before adding analytics, an embed, a spam check or a new form field
- `style.css`: colors are at the top
- `site.js`: form checks and `FORM_ENDPOINT`
- `_headers`: security rules. Update the first one before adding any outside script, font, image or embed
- `assets/`: covers, photo, fonts

After editing `style.css` or `site.js`, change the `?v=` code after its name in every page so visitors get the new version.

## Before launch

1. Swap `assets/kent-lehnhof.jpg` for the final photo.
2. Get the publishers' OK for the covers, and larger files if they offer them.
3. Connect the forms on Cloudflare and set `FORM_ENDPOINT` in `site.js`. Send a real test message. Then check `privacy.html` still matches how the form works.
4. Set the effective date on the policy pages.
5. Remove the `noindex` line from every page.
6. Point the domain at Cloudflare. `404.html` and `robots.txt` only work once this folder is the root of the site.
