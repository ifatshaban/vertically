# Vertically: spec

A personal iPhone web app for remembering, rating and planning vertical dramas, and for following the actors in them.

Items marked **(default)** were not discussed. They are suggestions and easy to change.

## Decisions

| Topic | Decision |
|---|---|
| User | One person, no accounts |
| Device | iPhone, added to the Home Screen |
| Hosting | GitHub Pages, from a public repo |
| Storage | On the phone only, with backup files |
| Adding | Type a title, or paste a link copied from a drama app |
| Info lookup | TVmaze, which needs no key or account |
| Rating | 0.5 to 5 stars, in half steps |
| Home | Dashboard |
| Look | Romantic and poster-led: blush and wine by day, plum by night, with elegant title lettering |

## What a drama records

Only the title is required.

- Title and alternate titles
- Status: **Watchlist**, **Watched** or **Dropped** (Dropped is a **default**)
- Poster: from lookup, or a picture from the phone **(default)**
- Actors
- Rating and review notes
- Tropes/tags: suggestions such as secret billionaire, revenge, contract marriage and werewolf, plus any you create
- App watched on (ReelShort, DramaBox, etc.) and link
- TVmaze and IMDb IDs, when known
- Date added, stored automatically for sorting **(default)**

Not included: episode progress, finish dates and rewatch counts.

## Screens

Bottom tabs: **Home, Dramas, Actors, Settings**. An Add button is always reachable.

### Home
- Search box
- A large cover for what's up next, or the last drama watched
- Recently watched
- The rest of the watchlist
- Top rated
- Favorite actors
- Empty sections are hidden. A brand-new app shows one prompt to add the first drama.

### Dramas
- Poster grid, switchable between Watched, Watchlist and Dropped
- Search covers titles, alternate titles, actors, tags and notes
- Filter by tag, app and rating
- Sort by recently added, rating or title

### Drama page
- Shows everything recorded. Actors and tags are tappable.
- "Open in app" opens the saved link
- "Mark as watched" moves a watchlist item across and asks for a rating, which can be skipped
- Edit, and delete with an undo

### Actors
- Lists actors from your dramas, favorites first
- An actor page shows their photo if available, all their dramas in your list, and your ratings
- A heart marks an actor as a favorite **(default)**
- Two entries for the same actor can be merged **(default)**

### Settings
- Export and import backup
- Date of last backup
- Data source credits

## Adding a drama

**By title**
1. Type a title. Anything already in your list appears first, marked "Already watched" or "On your watchlist".
2. Lookup results appear below, with poster and year.
3. Pick one to fill in the form, or choose "Add manually".
4. If it isn't there, "Search IMDb" opens IMDb with the title already searched, to copy from.
5. Check the details and save. Lookup never overwrites something you typed.

**By link**
1. In the drama app, choose Share, then Copy Link.
2. In Vertically, tap Add, then **Paste link**. iPhone may ask you to confirm the paste.
3. The app saves the link and recognizes the drama app from the address when it can.
4. If the copied text includes a title, it is filled in and looked up. Otherwise you type the title.

**By IMDb link**

Pasting an IMDb link looks the drama up by its IMDb number and fills in the form. If it isn't listed, the IMDb number is kept and you type the title.

## "Have I seen this?"

Before saving, the app warns if there is a match on a TVmaze/IMDb ID, a link, or a title or alternate title (ignoring case, punctuation and accents). You can open the existing entry, add the new title to it as an alternate, or save anyway.

## Known limits

- **iPhone sharing:** web apps can't appear in the iPhone Share menu, so links are copied and pasted.
- **Lookup coverage:** TVmaze lists some vertical dramas but not all, and often has no cast for them. Manual entry must be just as pleasant to use.
- **Links:** a link alone usually won't provide a title or poster, because a static site can't read other sites' pages.
- **Storage:** deleting the app from the Home Screen can erase the list. Data in Safari and in the Home Screen app is separate, so always use the Home Screen icon.

## Backup

- Export creates one file with all dramas, actors and uploaded pictures. It goes through the iPhone share sheet, so it can be saved to Files or iCloud Drive.
- Import checks the file first, then offers **Merge** or **Replace**. A bad file changes nothing.
- A small reminder appears after 10 unsaved changes or 30 days **(default)**.

## Privacy

- The list is never put in the repo.
- Search titles go to TVmaze, and posters load from its image host. Nothing else is sent, and there are no analytics.
- The site address is public, but a visitor sees only their own empty app.

## Technical approach (default)

- Plain HTML, CSS and JavaScript modules, with no framework or build step
- IndexedDB for data, with a version number so future updates can migrate it safely
- Request persistent storage from the browser
- Web app manifest and service worker, so everything except lookup works offline
- Relative paths, because the site lives under `/vertically/`
- User-entered and looked-up text is always inserted as text, never as HTML
- TVmaze credit and link in Settings, as its license requires

## Done when

Checked in a desktop browser at iPhone size with faked lookup answers. Open items need a real iPhone.

- [ ] Installs to an iPhone Home Screen and opens full screen
- [x] A drama can be added with only a title and no connection
- [x] Lookup needs no key, and failures lead to manual entry
- [x] Pasting a link saves it and handles clipboard permission being refused
- [x] Adding a known drama under an alternate title triggers the warning
- [x] Half-star ratings work by touch
- [ ] Half-star ratings work with VoiceOver
- [x] An actor page lists all of that actor's dramas in the list
- [x] Data survives closing the app, restarting and updating the app
- [x] Export, erase and import restores everything, including pictures
- [x] Light and dark modes are both readable

## Setup needed from you

1. Make the GitHub repo public.
2. Turn on GitHub Pages in the repo settings once the app is ready.

## Possible later

Finding more of an actor's work, actor stats, bulk import, syncing across devices.
