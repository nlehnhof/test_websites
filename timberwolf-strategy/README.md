# Timber Wolf Strategy website

Test site: https://nlehnhof.github.io/test_websites/timberwolf-strategy/

- `index.html`, `services.html`, `about.html`, `privacy.html`, `terms.html`, `404.html`: the pages
- `style.css`: colors are at the top
- `site.js`: the plan cards, the calculator, and the free check form. Settings are at the top
- `assets/`: logo, share picture, fonts and font licenses

The header and footer repeat on every page, so change them in all five.

The "Schedule a call" link is in the plans section of `index.html`.

## Turn on the contact form

Without a key, the form opens the visitor's email app. To send it directly:

1. Get a free key at web3forms.com with the email address that should receive requests.
2. Paste it into `web3formsKey` at the top of `site.js`. The key is meant to be public.
3. In `privacy.html`, replace "It opens your own email app..." with: "Web3Forms sends your answers to my inbox and may keep a copy."
4. In `index.html`, change the button and the note under it to match.
5. Send a real test.

## Go live

GitHub Pages is for testing only, because GitHub doesn't allow it as free hosting for a business. Use Cloudflare for the real site.

1. Change the web address in every page's `canonical`, `og:url` and `og:image`, and in the business details in `index.html`.
2. Remove the `noindex` line from every page except `404.html`, and remove the "test version" bar.
3. In `404.html`, remove the `<base>` line.
4. Add `robots.txt` and `sitemap.xml` with the new address.
5. Update the hosting line in `privacy.html`.
6. Add the site to Google Search Console and Bing Webmaster Tools.
