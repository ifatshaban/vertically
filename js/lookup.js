// Drama info from TMDB, falling back to OMDb.
import { meta } from './db.js';

const IMG = 'https://image.tmdb.org/t/p/';

class LookupError extends Error {}

async function getJson(url, options, source) {
  let response;
  try { response = await fetch(url, { ...options, referrerPolicy: 'no-referrer' }); } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new LookupError(`Couldn’t reach ${source}.`);
  }
  if (response.status === 401) throw new LookupError(`${source} didn’t accept your key, or its daily limit is used up. Check it in Settings.`);
  if (response.status === 429) throw new LookupError(`${source} is busy. Try again in a moment.`);
  if (!response.ok) throw new LookupError(`${source} had a problem.`);
  return response.json().catch(() => { throw new LookupError(`${source} sent an unreadable answer.`); });
}

function tmdb(path, params = {}, signal, key = meta.tmdbKey) {
  const url = new URL(`https://api.themoviedb.org/3/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = {};
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // Long "read access token"
  else url.searchParams.set('api_key', key);
  return getJson(url, { headers, signal }, 'TMDB');
}

function omdb(params, signal, key = meta.omdbKey) {
  const url = new URL('https://www.omdbapi.com/');
  Object.entries({ ...params, apikey: key }).forEach(([k, v]) => url.searchParams.set(k, v));
  return getJson(url, { signal }, 'OMDb');
}

const omdbPoster = (value) => (/^https?:/.test(value ?? '') ? value.replace(/^http:/, 'https:') : '');

async function searchTmdb(query, signal) {
  const data = await tmdb('search/multi', { query, include_adult: 'false' }, signal);
  return data.results.filter((r) => r.media_type === 'tv' || r.media_type === 'movie').slice(0, 8).map((r) => ({
    source: 'TMDB', kind: r.media_type, id: r.id, title: r.title ?? r.name,
    year: (r.release_date ?? r.first_air_date ?? '').slice(0, 4),
    thumb: r.poster_path ? `${IMG}w92${r.poster_path}` : '',
    poster: r.poster_path ? `${IMG}w342${r.poster_path}` : '',
  }));
}

async function searchOmdb(query, signal) {
  const data = await omdb({ s: query }, signal);
  if (data.Response === 'False') return []; // "Not found" and "Too many results" both mean nothing to show.
  return data.Search.filter((r) => r.Type !== 'game').slice(0, 8).map((r) => ({
    source: 'OMDb', id: r.imdbID, title: r.Title, year: r.Year, thumb: omdbPoster(r.Poster), poster: omdbPoster(r.Poster),
  }));
}

/** TMDB first; OMDb if TMDB has nothing, fails, or `omdbOnly` is set. */
export async function search(query, { signal, omdbOnly = false } = {}) {
  const problems = [];
  const sources = [!omdbOnly && meta.tmdbKey && searchTmdb, meta.omdbKey && searchOmdb].filter(Boolean);
  for (const source of sources) {
    try {
      const results = await source(query, signal);
      if (results.length) return { results, problems };
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      problems.push(error instanceof LookupError ? error.message : 'Lookup had a problem.');
    }
  }
  return { results: [], problems };
}

/** Full info for one search result. */
export async function details(result) {
  const base = { title: result.title, poster: result.poster, alts: [], people: [], tmdbId: '', imdbId: '' };
  if (result.source === 'OMDb') {
    base.imdbId = result.id;
    const data = await omdb({ i: result.id });
    if (data.Response === 'False') throw new LookupError('OMDb had a problem.');
    const cast = data.Actors && data.Actors !== 'N/A' ? data.Actors.split(',') : [];
    return { ...base, people: cast.map((name) => ({ name: name.trim() })).filter((p) => p.name) };
  }
  const data = await tmdb(`${result.kind}/${result.id}`, { append_to_response: 'credits,external_ids,alternative_titles' });
  const alternatives = data.alternative_titles?.results ?? data.alternative_titles?.titles ?? [];
  return {
    ...base,
    tmdbId: `${result.kind}:${result.id}`,
    imdbId: data.external_ids?.imdb_id ?? '',
    alts: [data.original_title ?? data.original_name, ...alternatives.filter((t) => ['US', 'GB', 'CA', 'AU'].includes(t.iso_3166_1)).map((t) => t.title)].filter(Boolean),
    people: (data.credits?.cast ?? []).slice(0, 8).map((p) => ({
      name: p.name, tmdbId: String(p.id), photo: p.profile_path ? `${IMG}w185${p.profile_path}` : '',
    })),
  };
}

export async function testKey(source, key) {
  if (source === 'TMDB') { await tmdb('configuration', {}, undefined, key); return; }
  const data = await omdb({ i: 'tt0111161' }, undefined, key);
  if (data.Response === 'False') throw new LookupError(data.Error || 'OMDb didn’t accept your key.');
}
