import { dramas, actors, meta, load, saveMeta, commit } from './db.js';
import * as lib from './lib.js';
import * as lookup from './lookup.js';
import { h, icon, toast, ask, poster, avatar, stars, score, ratingInput, chipField, shrinkImage } from './ui.js';

const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
const go = (hash) => { location.hash = hash; };
let replacing = false;
const swap = (hash) => { if (location.hash === hash) { render(); return; } replacing = true; location.replace(hash); };

const freshFilters = () => ({ status: 'watched', query: '', tag: '', app: '', minRating: 0, sort: 'added' });
let filters = freshFilters();
let homeQuery = '';
let actorQuery = '';
let addQuery = '';
let draft = null; // The drama being added or edited

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const dramasOf = (actorId) => [...dramas.values()].filter((d) => d.actorIds.includes(actorId));

/** Runs a save; reports a failure instead of losing it silently. */
async function attempt(work) {
  try { await work(); return true; } catch (error) {
    console.error(error);
    toast(error?.name === 'QuotaExceededError' ? 'Your phone is out of space, so this wasn’t saved.' : 'That couldn’t be saved. Please try again.');
    return false;
  }
}

// ---- Shared pieces ----

const page = (title, ...content) => [h('h1', { tabindex: -1 }, title), ...content];

function goBack() {
  if (history.state?.i > 0) history.back(); else swap('#/');
}
const backButton = () => h('button', { type: 'button', class: 'back', onclick: goBack }, icon('back'), 'Back');

function card(d) {
  return h('a', { class: 'card', href: `#/drama/${d.id}` }, poster(d.poster, d.title),
    h('span', { class: 'card-title' }, d.title), d.rating > 0 && score(d.rating));
}
const grid = (list) => h('div', { class: 'grid' }, list.map(card));
const empty = (text, ...more) => h('div', { class: 'empty' }, h('p', {}, text), ...more);

function searchBox(label, value, oninput) {
  return h('input', { type: 'search', class: 'search', 'aria-label': label, placeholder: label, value, autocomplete: 'off', enterkeyhint: 'search',
    oninput: (event) => oninput(event.target.value) });
}

function actorTile(a) {
  return h('a', { class: 'person', href: `#/actor/${a.id}` }, avatar(a), h('span', {}, a.name));
}

// ---- Home ----

function homeView() {
  const body = h('div', {});
  const all = [...dramas.values()];
  const section = (title, link, content) => h('section', {}, h('div', { class: 'section-head' }, h('h2', {}, title), link), content);
  const strip = (list) => h('div', { class: 'strip' }, list.slice(0, 12).map(card));
  const seeAll = (label, patch) => h('button', { type: 'button', class: 'link', 'aria-label': `See all: ${label}`, onclick: () => { filters = { ...freshFilters(), ...patch }; go('#/dramas'); } }, 'See all');

  const draw = () => {
    if (homeQuery.trim()) {
      const found = lib.sortDramas(lib.filterDramas(all, actors, { query: homeQuery }), 'title');
      const groups = lib.STATUSES.map((s) => [s, found.filter((d) => d.status === s)]).filter(([, list]) => list.length);
      body.replaceChildren(...(groups.length ? groups.map(([s, list]) => section(lib.STATUS_LABEL[s], null, grid(list)))
        : [empty(`Nothing in your list matches “${homeQuery.trim()}”.`, h('button', { type: 'button', class: 'btn', onclick: () => { addQuery = homeQuery.trim(); go('#/add'); } }, 'Add it'))]));
      return;
    }
    const watched = lib.sortDramas(all.filter((d) => d.status === 'watched'), 'watched');
    const next = lib.sortDramas(all.filter((d) => d.status === 'watchlist'), 'added');
    const top = lib.sortDramas(watched.filter((d) => d.rating >= 4), 'rating');
    const favorites = [...actors.values()].filter((a) => a.fav).sort((a, b) => a.name.localeCompare(b.name));
    const star = next[0] ?? watched[0];
    const later = next.slice(1);
    body.replaceChildren(...[
      star && feature(star),
      watched.length && section('Recently watched', seeAll('watched', { sort: 'watched' }), strip(watched)),
      later.length && section('On your watchlist', seeAll('watchlist', { status: 'watchlist' }), strip(later)),
      top.length && section('Top rated', seeAll('top rated', { sort: 'rating', minRating: 4 }), strip(top)),
      favorites.length && section('Favorite actors', null, h('div', { class: 'strip' }, favorites.map(actorTile))),
      !watched.length && !next.length && empty('Only dropped dramas here so far.', h('a', { class: 'btn', href: '#/add' }, 'Add a drama')),
    ].filter(Boolean));
  };

  if (!all.length) {
    return page('Vertically', installHint(), h('div', { class: 'welcome' },
      h('div', { class: 'fan', 'aria-hidden': 'true' }, ['Revenge', 'Love', 'CEO'].map((t) => poster('', t))),
      h('h2', {}, 'Every twist, remembered'), h('p', {}, 'Add a drama you’ve watched, or one you’re dying to see.'),
      h('a', { class: 'btn primary', href: '#/add' }, 'Add your first drama')));
  }
  draw();
  return page('Vertically', installHint(), backupHint(),
    searchBox('Have I seen this?', homeQuery, (value) => { homeQuery = value; draw(); }), body);
}

/** The big card at the top of Home. */
function feature(d) {
  return h('a', { class: 'feature', href: `#/drama/${d.id}` }, poster(d.poster, d.title),
    h('div', { class: 'feature-text' }, h('span', { class: 'pill' }, d.status === 'watchlist' ? 'Up next' : 'Last watched'),
      h('strong', {}, d.title), (d.tags.length || d.app) && h('span', {}, d.tags.slice(0, 3).join(', ') || d.app)));
}

function installHint() {
  const iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!iphone || navigator.standalone) return null;
  return h('div', { class: 'note' }, h('p', {}, h('strong', {}, 'Add this to your Home Screen first. '),
    'Tap Share, then Add to Home Screen, and open it from there. A list started in Safari doesn’t carry over.'));
}

function backupHint() {
  if (!lib.backupDue(meta)) return null;
  const note = h('div', { class: 'note' }, h('p', {}, 'Your list is only on this phone. Save a backup to keep it safe.'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small primary', onclick: async () => { if (await exportBackup()) note.remove(); } }, 'Back up'),
      h('button', { type: 'button', class: 'btn small', onclick: () => { note.remove(); attempt(() => saveMeta({ snoozedUntil: Date.now() + 7 * 864e5 })); } }, 'Not now')));
  return note;
}

// ---- Dramas ----

function dramasView() {
  const all = [...dramas.values()];
  const segments = h('div', { class: 'segments', role: 'group', 'aria-label': 'Status' });
  const results = h('div', {});
  const select = (label, key, options) => h('select', { 'aria-label': label, onchange: (event) => {
    filters[key] = key === 'minRating' ? Number(event.target.value) : event.target.value; draw();
  } }, options.map(([value, text]) => h('option', { value, selected: String(value) === String(filters[key]) }, text)));
  const byName = (a, b) => a.localeCompare(b);
  const tags = [...new Map(all.flatMap((d) => d.tags).map((t) => [lib.normalize(t), t])).values()].sort(byName);
  filters.tag = tags.find((t) => lib.normalize(t) === lib.normalize(filters.tag)) ?? '';
  const apps = [...new Set(all.map((d) => d.app).filter(Boolean))].sort(byName);
  if (!apps.includes(filters.app)) filters.app = '';

  function draw() {
    const found = lib.filterDramas(all, actors, filters);
    const list = lib.sortDramas(found.filter((d) => d.status === filters.status), filters.sort);
    segments.replaceChildren(...lib.STATUSES.map((s) => h('button', {
      type: 'button', 'aria-pressed': String(s === filters.status), onclick: () => { filters.status = s; draw(); segments.querySelector('[aria-pressed=true]').focus(); },
    }, `${lib.STATUS_LABEL[s]} `, h('span', { class: 'count' }, found.filter((d) => d.status === s).length))));
    const filtered = filters.query || filters.tag || filters.app || filters.minRating;
    results.replaceChildren(list.length ? grid(list) : filtered
      ? empty('Nothing here matches your search and filters.', h('button', { type: 'button', class: 'btn', onclick: () => { filters = { ...freshFilters(), status: filters.status }; render(); } }, 'Clear filters'))
      : empty({ watched: 'Dramas you finish will show up here.', watchlist: 'Save dramas you want to see next.', dropped: 'Dramas you gave up on go here.' }[filters.status],
        h('a', { class: 'btn', href: '#/add' }, 'Add a drama')));
  }
  draw();
  return page('Dramas', searchBox('Search titles, actors, tags, notes', filters.query, (value) => { filters.query = value; draw(); }), segments,
    h('div', { class: 'filters' },
      select('Sort by', 'sort', [['added', 'Recently added'], ['watched', 'Recently watched'], ['rating', 'Highest rated'], ['title', 'Title A–Z']]),
      select('Minimum rating', 'minRating', [[0, 'Any rating'], [3, '3 stars and up'], [4, '4 stars and up'], [4.5, '4.5 stars and up'], [5, '5 stars']]),
      tags.length > 0 && select('Tag', 'tag', [['', 'All tags'], ...tags.map((t) => [t, t])]),
      apps.length > 0 && select('App', 'app', [['', 'All apps'], ...apps.map((a) => [a, a])])),
    results);
}

// ---- One drama ----

function dramaView(id) {
  const d = dramas.get(id);
  if (!d) return page('Not found', backButton(), empty('This drama is no longer in your list.'));
  const cast = d.actorIds.map((a) => actors.get(a)).filter(Boolean);
  return [
    h('div', { class: 'bar' }, backButton(), h('button', { type: 'button', class: 'link', onclick: () => { draft = toDraft(d); go(`#/edit/${id}`); } }, 'Edit')),
    h('div', { class: 'hero' }, h('div', { class: 'glow', 'aria-hidden': 'true' }, poster(d.poster, d.title)), poster(d.poster, d.title),
      h('h1', { tabindex: -1 }, d.title), h('p', { class: 'muted' }, [lib.STATUS_LABEL[d.status], d.app].filter(Boolean).join(' on ')),
      d.rating > 0 ? stars(d.rating) : d.status !== 'watchlist' && h('p', { class: 'muted' }, 'Not rated')),
    h('div', { class: 'stack' },
      d.status === 'watchlist' && h('button', { type: 'button', class: 'btn primary', onclick: () => markWatched(d) }, 'Mark as watched'),
      d.link && h('a', { class: 'btn', href: d.link, target: '_blank', rel: 'noopener noreferrer' }, d.app ? `Open in ${d.app}` : 'Open link'),
      d.imdbId && h('a', { class: 'btn', href: `https://www.imdb.com/title/${encodeURIComponent(d.imdbId)}/`, target: '_blank', rel: 'noopener noreferrer' }, 'View on IMDb')),
    d.alts.length > 0 && h('section', {}, h('h2', {}, 'Also known as'), h('p', {}, d.alts.join(', '))),
    cast.length > 0 && h('section', {}, h('h2', {}, 'Actors'), h('div', { class: 'strip' }, cast.map(actorTile))),
    d.tags.length > 0 && h('section', {}, h('h2', {}, 'Tags'), h('div', { class: 'chips' }, d.tags.map((tag) => h('button', {
      type: 'button', class: 'chip', onclick: () => { filters = { ...freshFilters(), status: d.status, tag }; go('#/dramas'); },
    }, tag)))),
    d.notes && h('section', {}, h('h2', {}, 'My review'), h('p', { class: 'notes' }, d.notes)),
    h('button', { type: 'button', class: 'link danger', onclick: () => remove(d) }, 'Delete drama'),
  ];
}

async function markWatched(d) {
  let rating = d.rating;
  const answer = await ask({
    title: `How was ${d.title}?`, body: ratingInput(rating, (value) => { rating = value; }),
    actions: [{ label: 'Save', value: 'save', kind: 'primary' }, { label: 'Skip rating', value: 'skip' }, { label: 'Cancel', value: null }],
  });
  if (!answer) return;
  const now = Date.now();
  if (await attempt(() => commit({ putDramas: [{ ...d, status: 'watched', watchedAt: now, updatedAt: now, rating: answer === 'save' ? rating : d.rating }] }))) {
    render();
    toast('Moved to Watched');
  }
}

async function remove(d) {
  if (!await attempt(() => commit({ delDramas: [d.id] }))) return;
  goBack();
  toast(`Deleted ${d.title}`, { label: 'Undo', run: async () => { if (await attempt(() => commit({ putDramas: [d] }))) render(); } });
}

// ---- Add ----

function newDraft(patch) {
  return { id: '', title: '', alts: [], status: 'watched', poster: '', people: [], rating: 0, notes: '', tags: [], app: '', link: '', sourceId: '', imdbId: '', ...patch };
}
function toDraft(d) {
  return { ...d, alts: [...d.alts], tags: [...d.tags], people: d.actorIds.map((id) => actors.get(id)).filter(Boolean).map((a) => ({ ...a })) };
}

let pasted = null; // Link details waiting for a title

/** Search box with results, used for adding and for filling in an existing drama. */
function lookupPanel({ label, query, onquery, onpick, before }) {
  const results = h('div', { class: 'results', 'aria-live': 'polite' });
  let timer;
  let controller;
  const hint = (text) => h('p', { class: 'hint' }, text);
  async function run(text) {
    clearTimeout(timer);
    controller?.abort();
    const current = controller = new AbortController();
    if (text.length < 2) { results.replaceChildren(); return; }
    if (!navigator.onLine) { results.replaceChildren(hint('You’re offline, so lookup is paused. You can still add dramas yourself.')); return; }
    results.replaceChildren(hint('Looking it up…'));
    let found;
    try { found = await lookup.search(text, current.signal); } catch (error) {
      if (current === controller && error.name !== 'AbortError') results.replaceChildren(hint(error instanceof lookup.LookupError ? error.message : 'Lookup had a problem. You can still add it yourself.'));
      return;
    }
    if (current !== controller) return;
    const imdb = h('a', { class: found.length ? 'link' : 'btn', target: '_blank', rel: 'noopener noreferrer',
      href: `https://www.imdb.com/find/?s=tt&q=${encodeURIComponent(text)}` }, found.length ? 'Not here? Search IMDb' : 'Search IMDb');
    results.replaceChildren(...(found.length ? found.map((r) => h('button', { type: 'button', class: 'result', onclick: async (event) => {
      const button = event.currentTarget;
      results.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      button.setAttribute('aria-busy', 'true');
      let info = r;
      try { info = await lookup.details(r); } catch { toast('The cast couldn’t be loaded. You can add it yourself.'); }
      if (button.isConnected) onpick(info);
    } }, poster(r.thumb, r.title, 'mini'), h('span', {}, h('strong', {}, r.title), h('span', { class: 'muted' }, [r.year, r.app].filter(Boolean).join(', ')))))
      : [hint('No match online. Not every vertical drama is listed, so you can add it yourself. IMDb may have the cast and poster to copy from.')]), imdb);
  }
  const input = searchBox(label, query, (value) => {
    onquery?.(value);
    clearTimeout(timer);
    controller?.abort();
    timer = setTimeout(() => run(value.trim()), 450);
  });
  if (query) run(query.trim());
  return h('div', {}, input, before, results);
}

function addView() {
  const mine = h('div', { class: 'results' });
  const manual = h('div', {});
  const fromPaste = () => ({ link: pasted?.link ?? '', app: pasted?.app ?? '', imdbId: pasted?.imdbId ?? '' });
  const startForm = (values) => {
    draft = newDraft({ ...fromPaste(), ...values });
    pasted = null; addQuery = '';
    swap('#/new');
  };
  const drawMine = () => {
    const key = lib.normalize(addQuery);
    const known = key.length < 2 ? [] : [...dramas.values()].filter((d) => [d.title, ...d.alts].some((t) => lib.normalize(t).includes(key))).slice(0, 5);
    mine.replaceChildren(...known.map((d) => h('a', { class: 'result known', href: `#/drama/${d.id}` }, poster(d.poster, d.title, 'mini'),
      h('span', {}, h('strong', {}, d.title), h('span', {}, { watched: 'Already watched', watchlist: 'On your watchlist', dropped: 'You dropped this' }[d.status])))));
    const title = addQuery.trim();
    manual.replaceChildren(h('button', { type: 'button', class: 'btn', onclick: () => startForm({ title }) }, title ? `Add “${title}” yourself` : 'Fill in the details yourself'));
  };

  const usePaste = (text) => {
    const found = lib.parseShared(text);
    if (!found.link) { toast('There’s no link in what you copied.'); return false; }
    if (lib.isImdb(found.link)) {
      if (!found.imdbId) { toast('That IMDb link isn’t for a show. Open the show’s own page and copy that link.'); return false; }
      found.link = ''; // An IMDb page identifies the drama; it isn't a place to watch it.
    }
    const [known] = lib.findMatches({ title: '', alts: [], link: found.link, imdbId: found.imdbId }, [...dramas.values()]);
    if (known) { toast('You already have this one.'); go(`#/drama/${known.id}`); return true; }
    pasted = found;
    addQuery = found.title;
    if (found.imdbId) fillFromImdb(found); else render();
    return true;
  };
  const fillFromImdb = async (found) => {
    found.note = 'Looking up your IMDb link…';
    render();
    let info = null;
    try {
      info = await lookup.byImdb(found.imdbId);
      found.note = 'Your IMDb link is saved, but this drama’s details aren’t in the free database. Type its title to add it.';
    } catch (error) { found.note = `Your IMDb link is saved. ${error instanceof lookup.LookupError ? error.message : 'Lookup had a problem.'}`; }
    if (info) { try { info = await lookup.details(info); } catch { toast('The cast couldn’t be loaded. You can add it yourself.'); } }
    if (pasted !== found || route()[0] !== 'add') return; // Moved on in the meantime
    if (info) startForm(lib.fillBlanks(newDraft(fromPaste()), info)); else render();
  };
  const box = h('input', { type: 'text', inputmode: 'url', 'aria-label': 'Link', placeholder: 'Paste the link here', autocomplete: 'off', autocapitalize: 'off' });
  const byHand = h('form', { class: 'row', hidden: true, onsubmit: (event) => { event.preventDefault(); usePaste(box.value); } }, box, h('button', { class: 'btn small' }, 'Use'));
  const paste = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { /* Permission refused or not supported */ }
    if (text.trim() && usePaste(text)) return;
    byHand.hidden = false;
    box.focus();
    if (!text.trim()) toast('Hold the box and tap Paste.');
  };

  drawMine();
  return page('Add a drama',
    pasted ? h('div', { class: 'note' }, h('p', { role: 'status' }, pasted.note ?? [h('strong', {}, pasted.app ? `${pasted.app} link saved. ` : 'Link saved. '), 'Now type or check the title.']),
      h('button', { type: 'button', class: 'link', onclick: () => { pasted = null; render(); } }, 'Remove link'))
      : [h('button', { type: 'button', class: 'btn', onclick: paste }, 'Paste link'), byHand, h('p', { class: 'hint' }, 'Copied a link from a drama app or IMDb? Paste it here, or search by title.')],
    lookupPanel({
      label: 'Drama title', query: addQuery, before: [mine, manual],
      onquery: (value) => {
        // A link pasted into the title box works too.
        if (/https?:\/\/\S+\.\S+/i.test(value) && usePaste(value)) return;
        addQuery = value;
        drawMine();
      },
      onpick: (info) => {
        const values = lib.fillBlanks(newDraft(fromPaste()), info);
        // The name in a shared link is often the app's own title, so keep it too.
        if (pasted?.title && lib.normalize(addQuery) === lib.normalize(pasted.title)
          && ![values.title, ...values.alts].some((t) => lib.normalize(t) === lib.normalize(pasted.title))) values.alts.push(pasted.title);
        startForm(values);
      },
    }));
}

// ---- Form ----

function formView(id) {
  if (id && draft?.id !== id) {
    if (!dramas.has(id)) return dramaView(id);
    draft = toDraft(dramas.get(id));
  }
  if (!id && (!draft || draft.id)) { swap('#/add'); return []; }
  const d = draft;
  const before = JSON.stringify(d);
  const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
  const bind = (key) => (event) => { d[key] = event.target.value; };

  const title = h('input', { type: 'text', value: d.title, oninput: bind('title'), autocomplete: 'off', 'aria-describedby': 'title-error' });
  const error = h('p', { class: 'error', id: 'title-error', role: 'alert' });
  const link = h('input', { type: 'text', inputmode: 'url', value: d.link, oninput: bind('link'), autocapitalize: 'off', autocomplete: 'off', placeholder: 'https://', 'aria-describedby': 'link-error' });
  const linkError = h('p', { class: 'error', id: 'link-error', role: 'alert' });
  const app = h('input', { type: 'text', value: d.app, oninput: bind('app'), list: 'apps', autocomplete: 'off', placeholder: 'ReelShort, DramaBox…' });
  link.addEventListener('change', () => { if (!d.app) { d.app = lib.appFromUrl(d.link); app.value = d.app; } });

  const names = [...new Map([...dramas.values()].flatMap((x) => x.tags).concat(lib.SUGGESTED_TAGS).map((t) => [lib.normalize(t), t])).values()];
  const alts = chipField({ label: 'Other titles', items: d.alts, placeholder: 'Same drama, different name', hint: 'Used to warn you if you’ve already seen it.' });
  const people = chipField({ label: 'Actors', items: d.people, placeholder: 'Actor name', suggestions: [...actors.values()].sort((a, b) => b.fav - a.fav || a.name.localeCompare(b.name)),
    toItem: (name) => ({ name }), textOf: (p) => p.name });
  const tags = chipField({ label: 'Tags', items: d.tags, placeholder: 'Add a tag', suggestions: names });

  const rating = h('div', { class: 'field', hidden: d.status === 'watchlist' }, h('span', { class: 'label' }, 'Rating'), ratingInput(d.rating, (value) => { d.rating = value; }));
  const status = h('div', { class: 'segments', role: 'group', 'aria-label': 'Status' }, lib.STATUSES.map((s) => h('button', {
    type: 'button', 'aria-pressed': String(s === d.status), onclick: (event) => {
      d.status = s;
      rating.hidden = s === 'watchlist';
      [...status.children].forEach((b) => b.setAttribute('aria-pressed', String(b === event.currentTarget)));
    },
  }, lib.STATUS_LABEL[s])));

  const cover = h('div', { class: 'cover' });
  const drawCover = () => {
    const file = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', onchange: async () => {
      if (!file.files[0]) return;
      try { d.poster = await shrinkImage(file.files[0]); drawCover(); } catch { toast('That picture couldn’t be opened.'); }
    } });
    cover.replaceChildren(poster(d.poster, d.title || 'No cover', 'small'), h('div', { class: 'stack' },
      h('label', { class: 'btn small file' }, d.poster ? 'Change cover' : 'Choose cover', file),
      d.poster && h('button', { type: 'button', class: 'link', onclick: () => { d.poster = ''; drawCover(); } }, 'Remove cover')));
  };
  drawCover();

  const filler = h('details', {}, h('summary', {}, 'Fill in blanks from lookup'));
  filler.addEventListener('toggle', () => {
    if (!filler.open || filler.childElementCount > 1) return;
    filler.append(lookupPanel({ label: 'Search online', query: d.title, onpick: (info) => {
      [alts, people, tags].forEach((c) => c.commit());
      draft = lib.fillBlanks(d, info);
      render();
      toast('Filled in the blanks');
    } }));
  });

  const cancel = async () => {
    if (JSON.stringify(d) !== before && !await ask({ title: 'Discard your changes?', body: 'What you entered won’t be saved.', actions: [{ label: 'Discard', value: true, kind: 'danger' }, { label: 'Keep editing', value: false }] })) return;
    draft = null;
    goBack();
  };

  let saving = false;
  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    [alts, people, tags].forEach((c) => c.commit());
    error.textContent = d.title.trim() ? '' : 'Give it a title first.';
    if (lib.imdbIdOf(d.link)) { d.imdbId = lib.imdbIdOf(d.link); d.link = ''; link.value = ''; }
    const href = lib.cleanUrl(d.link);
    linkError.textContent = d.link.trim() && !href ? 'That doesn’t look like a web link.' : '';
    if (error.textContent) { title.focus(); return; }
    if (linkError.textContent) { link.focus(); return; }
    saving = true;
    try { await store(d, href, id); } finally { saving = false; }
  };

  return [h('form', { novalidate: true, onsubmit: save },
    h('div', { class: 'bar sticky' }, h('button', { type: 'button', class: 'link', onclick: cancel }, 'Cancel'), h('button', { class: 'btn small primary' }, 'Save')),
    h('h1', { tabindex: -1 }, id ? 'Edit drama' : 'New drama'),
    h('div', { class: 'panel' }, cover, field('Title', title), error),
    h('div', { class: 'panel' }, status, rating, field('My review', h('textarea', { rows: 4, value: d.notes, oninput: bind('notes'), placeholder: 'The slap, the reveal, the ending…' }))),
    h('div', { class: 'panel' }, people.node), h('div', { class: 'panel' }, tags.node),
    h('div', { class: 'panel' }, field('Watched on', app), h('datalist', { id: 'apps' }, lib.APP_NAMES.map((value) => h('option', { value }))),
      field('Link', link), linkError, alts.node),
    filler)];
}

async function store(d, link, id) {
  const now = Date.now();
  const old = id && dramas.get(id);
  const [match] = lib.findMatches({ ...d, link }, [...dramas.values()]);
  // When editing, only warn about a clash the edit introduced.
  if (match && !(old && lib.findMatches(old, [match]).length)) {
    const choice = await ask({
      title: 'You may already have this', body: `“${match.title}” is in your list under ${lib.STATUS_LABEL[match.status]}.`,
      actions: [{ label: `Open “${match.title}”`, value: 'open', kind: 'primary' },
        !id && { label: 'Add this title and link to it', value: 'join' },
        { label: 'Save as a separate drama', value: 'save' }, { label: 'Keep editing', value: null }].filter(Boolean),
    });
    if (!choice) return;
    if (choice === 'join') {
      const known = new Set([match.title, ...match.alts].map(lib.normalize));
      const extra = [d.title.trim(), ...d.alts].filter((t) => lib.normalize(t) && !known.has(lib.normalize(t)) && known.add(lib.normalize(t)));
      const joined = { ...match, alts: [...match.alts, ...extra], link: match.link || link, app: match.app || d.app.trim(), updatedAt: now };
      if (!await attempt(() => commit({ putDramas: [joined] }))) return;
      toast(`Added to ${match.title}`);
    }
    if (choice !== 'save') { draft = null; swap(`#/drama/${match.id}`); return; }
  }
  const { people, ...rest } = d;
  const cast = lib.resolveActors(people, actors);
  const record = {
    ...rest, id: id || lib.uid(), title: d.title.trim(), notes: d.notes.trim(), app: d.app.trim(), link, actorIds: cast.ids,
    addedAt: old?.addedAt ?? now, updatedAt: now,
    watchedAt: d.status !== 'watched' ? 0 : (old?.status === 'watched' && old.watchedAt) || now,
  };
  if (!await attempt(() => commit({ putDramas: [record], putActors: cast.changed }))) return;
  draft = null;
  toast('Saved');
  if (id) goBack(); else swap(`#/drama/${record.id}`);
}

// ---- Actors ----

function actorsView() {
  const people = [...actors.values()].map((a) => ({ a, count: dramasOf(a.id).length })).filter(({ a, count }) => count || a.fav)
    .sort((x, y) => y.a.fav - x.a.fav || y.count - x.count || x.a.name.localeCompare(y.a.name));
  if (!people.length) return page('Actors', empty('Actors appear here once you add them to a drama.'));
  const list = h('ul', { class: 'people' });
  const draw = () => {
    const key = lib.normalize(actorQuery);
    const shown = people.filter(({ a }) => [a.name, ...a.aliases].some((n) => lib.normalize(n).includes(key)));
    list.replaceChildren(...(shown.length ? shown.map(({ a, count }) => h('li', {}, h('a', { href: `#/actor/${a.id}` }, avatar(a),
      h('span', {}, h('strong', {}, a.name), h('span', { class: 'muted' }, plural(count, 'drama')))), heart(a)))
      : [h('li', {}, h('p', { class: 'hint' }, 'No actor by that name.'))]));
  };
  draw();
  return page('Actors', searchBox('Search actors', actorQuery, (value) => { actorQuery = value; draw(); }), list);
}

function heart(actor) {
  const button = h('button', { type: 'button', class: 'heart', 'aria-label': `Favorite ${actor.name}`, 'aria-pressed': String(actor.fav), onclick: async () => {
    const fav = !actors.get(actor.id).fav;
    if (await attempt(() => commit({ putActors: [{ ...actors.get(actor.id), fav }] }))) button.setAttribute('aria-pressed', String(fav));
  } }, icon('heart'));
  return button;
}

function actorView(id) {
  const a = actors.get(id);
  if (!a) return page('Not found', backButton(), empty('This actor is no longer in your list.'));
  const list = lib.sortDramas(dramasOf(id), 'rating');
  const others = [...actors.values()].filter((x) => x.id !== id && dramasOf(x.id).length).sort((x, y) => x.name.localeCompare(y.name));
  const pick = h('select', { 'aria-label': 'Same person as', onchange: () => { if (pick.value) merge(a, actors.get(pick.value)).then(() => { pick.value = ''; }); } },
    h('option', { value: '' }, 'Choose an actor'), others.map((x) => h('option', { value: x.id }, x.name)));
  return [h('div', { class: 'bar' }, backButton(), heart(a)),
    h('div', { class: 'actor-head' }, avatar(a), h('div', {}, h('h1', { tabindex: -1 }, a.name),
      h('p', { class: 'muted' }, `${plural(list.length, 'drama')} in your list`))),
    list.length ? grid(list) : empty('No dramas in your list right now.'),
    others.length > 0 && h('details', {}, h('summary', {}, 'Listed twice?'), h('p', { class: 'hint' }, `Combine another entry into ${a.name}.`), pick)];
}

async function merge(keep, drop) {
  const yes = await ask({ title: 'Combine these actors?', body: `Everything under ${drop.name} moves to ${keep.name}. This can’t be undone.`,
    actions: [{ label: 'Combine', value: true, kind: 'primary' }, { label: 'Cancel', value: false }] });
  if (!yes) return;
  const now = Date.now();
  const merged = { ...keep, fav: keep.fav || drop.fav, photo: keep.photo || drop.photo, sourceId: keep.sourceId || drop.sourceId, aliases: [...new Set([...keep.aliases, drop.name, ...drop.aliases])] };
  const moved = dramasOf(drop.id).map((d) => ({ ...d, updatedAt: now, actorIds: [...new Set(d.actorIds.map((x) => (x === drop.id ? keep.id : x)))] }));
  if (await attempt(() => commit({ putActors: [merged], delActors: [drop.id], putDramas: moved }))) { render(); toast('Combined'); }
}

// ---- Settings and backup ----

async function exportBackup() {
  const name = `vertically-backup-${new Date().toLocaleDateString('en-CA')}.json`;
  const file = new File([lib.makeBackup(dramas.values(), actors.values())], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (error) {
      if (error.name !== 'AbortError') toast('The backup couldn’t be shared. Please try again.');
      return false;
    }
  } else {
    const url = URL.createObjectURL(file);
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const saved = await attempt(() => saveMeta({ lastBackup: Date.now(), changes: 0, snoozedUntil: 0 }));
  if (saved) toast('Backup created');
  return saved;
}

async function importBackup(file) {
  let data;
  try { data = lib.readBackup(await file.text()); } catch (error) { toast(error.message); return; }
  let mode = 'merge';
  if (dramas.size) {
    mode = await ask({ title: `Import ${plural(data.dramas.length, 'drama')}?`,
      body: `Merge adds them to your list and keeps the newer copy of any match. Replace first erases the ${plural(dramas.size, 'drama')} you have now.`,
      actions: [{ label: 'Merge', value: 'merge', kind: 'primary' }, { label: 'Replace', value: 'replace', kind: 'danger' }, { label: 'Cancel', value: null }] });
  }
  if (!mode) return;
  const change = mode === 'replace' ? { replace: true, putDramas: data.dramas, putActors: data.actors } : lib.mergeBackup(data, dramas, actors);
  if (await attempt(() => commit(change))) { render(); toast('Backup imported'); }
}

function settingsView() {
  const file = h('input', { type: 'file', accept: '.json,application/json', class: 'sr-only', onchange: async () => { if (file.files[0]) await importBackup(file.files[0]); file.value = ''; } });
  return page('Settings', installHint(),
    h('section', { class: 'panel' }, h('h2', {}, 'Backup'),
      h('p', {}, meta.lastBackup ? `Last backup: ${new Date(meta.lastBackup).toLocaleDateString(undefined, { dateStyle: 'medium' })}. ${plural(meta.changes, 'change')} since.` : 'You haven’t made a backup yet.'),
      h('p', { class: 'hint' }, 'Your list is only on this phone. Save backups to Files or iCloud Drive.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: async () => { if (await exportBackup()) render(); } }, 'Back up now'),
        h('label', { class: 'btn file' }, 'Import backup', file))),
    h('section', { class: 'panel' }, h('h2', {}, 'Credits'), h('p', { class: 'hint' }, 'Posters, cast and titles come from ',
      h('a', { href: 'https://www.tvmaze.com', target: '_blank', rel: 'noopener noreferrer' }, 'TVmaze'), ', shared under CC BY-SA. No account or key needed.')));
}

// ---- Navigation ----

const ROUTES = {
  '': homeView, dramas: dramasView, drama: dramaView, add: addView, new: () => formView(''), edit: formView, actors: actorsView, actor: actorView, settings: settingsView,
};
const TABS = [['', 'Home', 'home'], ['dramas', 'Dramas', 'dramas'], ['add', 'Add', 'add'], ['actors', 'Actors', 'actors'], ['settings', 'Settings', 'settings']];
const PARENT = { drama: 'dramas', actor: 'actors' };
const route = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);

/** Redraws the current screen in place. */
function render() {
  const [name, id] = route();
  const content = (ROUTES[name] ?? homeView)(id);
  view.replaceChildren(...content.flat(Infinity).filter(Boolean));
  const form = name === 'new' || name === 'edit';
  tabs.hidden = form;
  document.body.classList.toggle('no-tabs', form);
  tabs.replaceChildren(...TABS.map(([path, label, symbol]) => h('a', {
    href: `#/${path}`, class: path === 'add' ? 'add' : '', 'aria-current': (PARENT[name] ?? name) === path ? 'page' : undefined,
  }, h('span', { class: 'tab-icon' }, icon(symbol)), label)));
}

// Each history entry gets a number, so Back knows if there's somewhere to go and can restore the scroll position.
let entry = history.state?.i ?? 0;
const scrolls = new Map();
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!history.state) history.replaceState({ i: 0 }, '');

window.addEventListener('scroll', () => scrolls.set(entry, window.scrollY), { passive: true });
window.addEventListener('hashchange', () => {
  const returning = Number.isInteger(history.state?.i);
  if (returning) entry = history.state.i;
  else {
    entry += replacing ? 0 : 1;
    history.replaceState({ i: entry }, '');
  }
  replacing = false;
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
  const y = returning ? scrolls.get(entry) ?? 0 : 0;
  render();
  window.scrollTo(0, y);
  view.querySelector('h1')?.focus({ preventScroll: true });
});

try {
  await load();
  render();
} catch (error) {
  console.error(error);
  view.replaceChildren(h('h1', {}, 'Your list couldn’t be opened'), h('p', {}, 'Close the app completely and open it again. If you’re using Private Browsing, switch to a normal tab.'));
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
