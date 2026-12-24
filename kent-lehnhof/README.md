# Kent Lehnhof website

Plain HTML, CSS and one small script. No build step: edit a page and upload it.

- `index.html`, `library.html`, `about.html`, `visits.html`, `contact.html`: the pages
- `style.css`: colors are at the top
- `site.js`: form checks and `FORM_ENDPOINT`
- `assets/`: covers, photo, fonts

After editing `style.css` or `site.js`, change the `?v=` code after its name in every page so visitors get the new version.

## Before launch

1. Swap `assets/kent-lehnhof.jpg` for the final photo.
2. Get the publishers' OK for the covers, and larger files if they offer them.
3. Connect the forms on Cloudflare and set `FORM_ENDPOINT` in `site.js`. Send a real test message.
4. Remove the `noindex` line from every page.
5. Point the domain at Cloudflare. `404.html` and `robots.txt` only work once this folder is the root of the site.
