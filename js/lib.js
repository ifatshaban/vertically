// Pure logic: no DOM, no storage. Covered by tests/lib.test.js.

export const STATUSES = ['watched', 'watchlist', 'dropped'];
export const STATUS_LABEL = { watched: 'Watched', watchlist: 'Watchlist', dropped: 'Dropped' };

export const SUGGESTED_TAGS = [
  'Secret billionaire', 'Revenge', 'Contract marriage', 'Werewolf', 'Mafia', 'Second chance',
  'Enemies to lovers', 'Hidden identity', 'Rebirth', 'Secret baby', 'CEO', 'Historical',
];

const APPS = [
  [/reelshort/, 'ReelShort'], [/dramabox/, 'DramaBox'], [/shortmax/, 'ShortMax'],
  [/goodshort/, 'GoodShort'], [/netshort/, 'NetShort'], [/flextv/, 'FlexTV'],
  [/dramawave/, 'DramaWave'], [/moboreels/, 'MoboReels'], [/topshort/, 'TopShort'],
  [/kalostv/, 'KalosTV'], [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.watch)$/, 'Facebook'],
];
export const APP_NAMES = APPS.map(([, name]) => name);

/** Lookup ids carry their source, e.g. "tvmaze:12". Early versions stored bare TMDB ids. */
export function upgrade({ tmdbId, ...record }) {
  return { ...record, sourceId: record.sourceId || (tmdbId ? `tmdb:${tmdbId}` : '') };
}

export const uid = () => crypto.randomUUID();

/** Comparison key: ignores case, accents, punctuation and spacing. */
export function normalize(text) {
  return String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
}

/** Returns a safe http(s) URL, or '' if the text isn't one. */
export function cleanUrl(text) {
  let value = String(text ?? '').trim();
  if (!value) return '';
  if (!/^[a-z][a-z\d+.-]*:/i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : '';
  } catch { return ''; }
}

function linkKey(link) {
  const href = cleanUrl(link);
  if (!href) return '';
  const url = new URL(href);
  for (const key of [...url.searchParams.keys()]) if (/^utm_/i.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return url.hostname.replace(/^(www|m)\./, '') + url.pathname.replace(/\/+$/, '') + url.search;
}

export function appFromUrl(link) {
  const href = cleanUrl(link);
  if (!href) return '';
  const host = new URL(href).hostname;
  return APPS.find(([pattern]) => pattern.test(host))?.[1] ?? '';
}

/** The title number in an IMDb link, e.g. "tt1234567", or ''. */
export function imdbIdOf(link) {
  const href = cleanUrl(link);
  if (!href || !isImdb(href)) return '';
  return new URL(href).pathname.match(/\/title\/(tt\d+)/)?.[1] ?? '';
}
export const isImdb = (link) => /(^|\.)imdb\.com$/.test(new URL(link).hostname);

/** Reads text copied from an app's Share menu: a link, often with a title around it. */
export function parseShared(text) {
  const source = String(text ?? '').trim();
  const found = source.match(/https?:\/\/[^\s<>"'“”]+/i)?.[0] ?? (/^\S+\.\S+$/.test(source) ? source : '');
  const link = cleanUrl(found.replace(/[)\].,!?;]+$/, ''));
  if (!link) return { link: '', app: '', title: '', imdbId: '' };
  let rest = source.replace(found, ' ').replace(/\s+/g, ' ').trim();
  // IMDb adds things like "(TV Series 2023– ) ⭐ 6.1 | Drama" after the title.
  if (isImdb(link)) rest = rest.replace(/\s*(\((TV |Video|Short|\d{4})|⭐|[-–|] IMDb).*$/i, '');
  const quoted = rest.match(/["“《「]([^"”》」]{2,100})["”》」]/)?.[1]
    ?? rest.match(/(?:^|\s)['‘](.{2,100}?)['’](?=\s|[.,!?]|$)/)?.[1];
  const phrase = rest.match(/\bwatch(?:ing)?\s+(.{2,100}?)\s+on\s+\S+/i)?.[1];
  const leftover = rest.replace(/^[\s:|–—-]+|[\s:|–—-]+$/g, '');
  const title = (quoted ?? phrase ?? (leftover.length <= 70 ? leftover : '')).trim();
  return { link, app: appFromUrl(link), title, imdbId: imdbIdOf(link) };
}

const titleKeys = (d) => [d.title, ...(d.alts ?? [])].map(normalize).filter(Boolean);

/** Dramas already in the list that look like the same one. */
export function findMatches(draft, dramas) {
  const keys = new Set(titleKeys(draft));
  const link = linkKey(draft.link);
  return dramas.filter((d) => d.id !== draft.id && (
    (draft.sourceId && d.sourceId === draft.sourceId)
    || (draft.imdbId && d.imdbId === draft.imdbId)
    || (link && linkKey(d.link) === link)
    || titleKeys(d).some((key) => keys.has(key))));
}

export function matchesSearch(drama, query, actors) {
  const words = String(query).split(/\s+/).map(normalize).filter(Boolean);
  if (!words.length) return true;
  const names = drama.actorIds.flatMap((id) => {
    const a = actors.get(id);
    return a ? [a.name, ...a.aliases] : [];
  });
  const haystack = [drama.title, ...drama.alts, ...names, ...drama.tags, drama.notes].map(normalize).join(' ');
  return words.every((word) => haystack.includes(word));
}

export function filterDramas(dramas, actors, { query = '', tag = '', app = '', minRating = 0 }) {
  return dramas.filter((d) => (!tag || d.tags.some((t) => normalize(t) === normalize(tag)))
    && (!app || d.app === app) && (!minRating || d.rating >= minRating) && matchesSearch(d, query, actors));
}

export function sortDramas(dramas, sort) {
  const recent = (a, b) => b.addedAt - a.addedAt;
  const by = {
    added: recent,
    watched: (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0) || recent(a, b),
    rating: (a, b) => b.rating - a.rating || recent(a, b),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  return [...dramas].sort(by[sort] ?? recent);
}

export function findActor(person, actors) {
  const list = [...actors];
  const source = (a) => a.sourceId?.split(':')[0];
  const key = normalize(person.name);
  return list.find((a) => person.id && a.id === person.id)
    ?? list.find((a) => person.sourceId && a.sourceId === person.sourceId)
    ?? list.find((a) => key && !(source(a) && source(a) === source(person)) && [a.name, ...a.aliases].some((n) => normalize(n) === key));
}

/** Turns names into actor records, reusing known actors. Returns ids plus records to save. */
export function resolveActors(people, actors) {
  const pool = new Map(actors);
  const changed = new Map();
  const ids = [];
  for (const person of people) {
    if (!normalize(person.name)) continue;
    const known = findActor(person, pool.values());
    const record = known
      ? { ...known, sourceId: known.sourceId || person.sourceId || '', photo: known.photo || person.photo || '' }
      : { id: uid(), name: person.name.trim(), aliases: [], fav: false, sourceId: person.sourceId || '', photo: person.photo || '' };
    if (!known || known.sourceId !== record.sourceId || known.photo !== record.photo) changed.set(record.id, record);
    pool.set(record.id, record);
    if (!ids.includes(record.id)) ids.push(record.id);
  }
  return { ids, changed: [...changed.values()] };
}

/** Fills only the blanks in a draft, so nothing typed is overwritten. */
export function fillBlanks(draft, info) {
  const out = { ...draft };
  for (const key of ['title', 'poster', 'app', 'sourceId', 'imdbId']) if (!out[key] && info[key]) out[key] = info[key];
  if (!out.people.length) out.people = info.people ?? [];
  const seen = new Set(titleKeys(out));
  const extra = [info.title, ...(info.alts ?? [])].filter((t) => {
    const key = normalize(t);
    return key && !seen.has(key) && seen.add(key);
  });
  out.alts = [...out.alts, ...extra];
  return out;
}

export function backupDue({ changes = 0, lastBackup = 0, firstUse = 0, snoozedUntil = 0 }, now = Date.now()) {
  if (now < snoozedUntil || !changes) return false;
  return changes >= 10 || now - (lastBackup || firstUse || now) > 30 * 864e5;
}

// ---- Backups ----

const str = (value, max = 500) => (typeof value === 'string' ? value.slice(0, max) : '');
const strings = (value) => (Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.slice(0, 300)) : []);
const time = (value, fallback) => (Number.isFinite(value) && value > 0 ? value : fallback);
const image = (value) => (typeof value === 'string'
  && (/^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(value) || /^https:\/\//.test(value)) ? value : '');

export function makeBackup(dramas, actors) {
  return JSON.stringify({ app: 'vertically', version: 1, exportedAt: new Date().toISOString(), dramas: [...dramas], actors: [...actors] });
}

/** Validates a backup completely before anything is written. Throws a readable error if it's unusable. */
export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file isn’t a Vertically backup.'); }
  if (data?.app !== 'vertically' || !Array.isArray(data.dramas) || !Array.isArray(data.actors)) {
    throw new Error('That file isn’t a Vertically backup.');
  }
  if (data.version !== 1) throw new Error('This backup was made by a newer version. Update the app, then try again.');
  const now = Date.now();
  const actors = data.actors.map((raw) => {
    const a = upgrade(raw ?? {});
    if (!str(a?.id) || !str(a.name).trim()) throw new Error('This backup is damaged: an actor has no name.');
    return { id: str(a.id), name: str(a.name).trim(), aliases: strings(a.aliases), fav: a.fav === true, sourceId: str(a.sourceId), photo: image(a.photo) };
  });
  const known = new Set(actors.map((a) => a.id));
  const dramas = data.dramas.map((raw) => {
    const d = upgrade(raw ?? {});
    if (!str(d?.id) || !str(d.title).trim()) throw new Error('This backup is damaged: a drama has no title.');
    const rating = Math.round(Number(d.rating) * 2) / 2;
    return {
      id: str(d.id), title: str(d.title).trim(), alts: strings(d.alts),
      status: STATUSES.includes(d.status) ? d.status : 'watched',
      poster: image(d.poster), actorIds: strings(d.actorIds).filter((id) => known.has(id)),
      rating: rating >= 0.5 && rating <= 5 ? rating : 0, notes: str(d.notes, 50000), tags: strings(d.tags),
      app: str(d.app), link: cleanUrl(str(d.link, 4000)), sourceId: str(d.sourceId), imdbId: str(d.imdbId),
      addedAt: time(d.addedAt, now), watchedAt: time(d.watchedAt, 0), updatedAt: time(d.updatedAt, now),
    };
  });
  return { dramas, actors };
}

/** Works out what to write to merge a backup in. The newer copy of a drama wins. */
export function mergeBackup(data, dramas, actors) {
  const pool = new Map(actors);
  const changed = new Map();
  const idMap = new Map();
  for (const incoming of data.actors) {
    const known = findActor(incoming, pool.values());
    const record = known
      ? { ...known, fav: known.fav || incoming.fav, photo: known.photo || incoming.photo, sourceId: known.sourceId || incoming.sourceId,
        aliases: [...new Set([...known.aliases, ...incoming.aliases])] }
      : incoming;
    idMap.set(incoming.id, record.id);
    pool.set(record.id, record);
    changed.set(record.id, record);
  }
  const putDramas = data.dramas
    .filter((d) => !dramas.has(d.id) || dramas.get(d.id).updatedAt < d.updatedAt)
    .map((d) => ({ ...d, actorIds: [...new Set(d.actorIds.map((id) => idMap.get(id)))] }));
  return { putDramas, putActors: [...changed.values()] };
}
