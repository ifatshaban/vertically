# Vertically

A personal iPhone web app for tracking vertical dramas. See [SPEC.md](SPEC.md) for what it does and why.

## Publish

1. Settings > General > Danger Zone: make the repo public (needed for Pages on a free account).
2. Settings > Pages: deploy from a branch, `main`, folder `/ (root)`.
3. On the iPhone, open the site in Safari, tap Share, then Add to Home Screen. Always open it from that icon.

## Develop

Plain HTML, CSS and JavaScript with no build step.

- `npm start` serves it at http://localhost:8080
- `npm test` checks the logic
- `npm run test:e2e` drives the app in a browser (needs Playwright), with TVmaze faked

| File | Purpose |
|---|---|
| `js/lib.js` | Matching, link reading, sorting, backup checks |
| `js/db.js` | On-device storage |
| `js/lookup.js` | TVmaze lookup, no key needed |
| `js/ui.js`, `js/app.js` | Interface pieces, screens |
| `sw.js` | Offline support. List any new app file in `FILES` |

Fonts are Gloock and Figtree, both under the SIL Open Font License (see `fonts/`).
