// Drama info from TVmaze, a free database that needs no key.
import { APP_NAMES, normalize } from './lib.js';

export class LookupError extends Error {}

async function getJson(path, signal) {
  let response;
  try { response = await fetch(`https://api.tvmaze.com/${path}`, { signal, referrerPolicy: 'no-referrer' }); } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new LookupError('Couldn’t reach the drama database. You can still add it yourself.');
  }
  if (response.status === 404) return null;
  if (response.status === 429) throw new LookupError('The drama database is busy. Try again in a few seconds.');
  if (!response.ok) throw new LookupError('The drama database had a problem. You can still add it yourself.');
  return response.json();
}

// YouTube and social sites often host copies, so only a real drama app is worth filling in.
const DRAMA_APPS = APP_NAMES.filter((name) => !['YouTube', 'TikTok', 'Instagram', 'Facebook'].includes(name));
const appOf = (show) => DRAMA_APPS.find((name) => normalize(name) === normalize(show.webChannel?.name)) ?? '';

const basics = (show) => ({
  title: show.name, year: (show.premiered ?? '').slice(0, 4), app: appOf(show),
  thumb: show.image?.medium ?? '', poster: show.image?.original ?? show.image?.medium ?? '',
  sourceId: `tvmaze:${show.id}`, imdbId: show.externals?.imdb ?? '', alts: [], people: [],
});

export async function search(query, signal) {
  const found = await getJson(`search/shows?q=${encodeURIComponent(query)}`, signal);
  return (found ?? []).slice(0, 8).map(({ show }) => basics(show));
}

/** Finds a show by its IMDb number. Null if it isn't listed. */
export async function byImdb(imdbId) {
  const show = await getJson(`lookup/shows?imdb=${encodeURIComponent(imdbId)}`);
  return show && basics(show);
}

/** Adds cast and English alternate titles to a search result. */
export async function details(result) {
  const id = encodeURIComponent(result.sourceId.split(':')[1]);
  const show = await getJson(`shows/${id}?embed[]=cast&embed[]=akas`);
  if (!show) throw new LookupError('That drama is no longer listed.');
  const cast = new Map((show._embedded?.cast ?? []).map(({ person }) => [person.id, person]));
  return {
    ...basics(show),
    alts: (show._embedded?.akas ?? []).filter((a) => !a.country || ['US', 'GB', 'CA', 'AU'].includes(a.country.code)).map((a) => a.name),
    people: [...cast.values()].slice(0, 8).map((p) => ({ name: p.name, sourceId: `tvmaze:${p.id}`, photo: p.image?.medium ?? '' })),
  };
}
