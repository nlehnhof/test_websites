# How editing works

**In plain words:** Kent goes to https://kentlehnhof.com/edit, enters his email, types the code he's sent, and changes words, photos or prices. His changes are stored in his own Cloudflare account and laid over the original pages. No GitHub, no code, no Nate.

## What Kent can change
| Can change | Locked |
|---|---|
| Headings, text and button wording on Home, The book, Library, About, CV, Teachers, Visits and Contact | Layout, colors, fonts, menu, footer |
| Book covers, his photo, and their descriptions | The forms, and where the "Buy" buttons go |
| Visit prices, book chapters and formats, honors, interview links, CV entries, and news and events (hidden until he adds something) | Policy pages, page titles, the list of plays, adding a new book |

## Where things are kept (Kent's Cloudflare account)
| What | Where |
|---|---|
| Edits and every earlier version | D1 database `kent-website`, table `versions` |
| Uploaded photos, three sizes each | Workers KV, `PHOTOS` |
| Who can sign in | `EDITORS` in `wrangler.jsonc`. Each address must also be verified in Cloudflare under Email Routing > Destination addresses |

If the storage can't be reached, visitors see the original pages.

## Rules for anyone changing the code
- `data-edit`, `data-photo` and `data-items` names link Kent's saved edits to the page. **Never rename or reuse one.** Give new elements new names.
- His edits win over the files. If you change wording in the HTML and it doesn't show, he has edited it: check Earlier versions at `/edit`.
- A new list needs an entry in `LISTS` (`editor.js`). A new editable page needs `PAGES` (`editor.js`), `PATHS` (`edit.js`), the menu in `edit.html`, and `run_worker_first` in `wrangler.jsonc`.
- `llms.txt` and `terms.html` don't follow his edits. If he changes the travel terms, update `terms.html`.

## Safety
Codes last 10 minutes, allow 5 tries, and only work in the browser that asked. Sign-in lasts 30 days. Uploaded photos are resized on Kent's device, which also removes location data. Each visitor gets up to 5 form messages and 5 sign-in tries a minute.
