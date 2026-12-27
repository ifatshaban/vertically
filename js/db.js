// The list lives in memory and is written through to IndexedDB.
// Memory only changes after the write has succeeded.

import { upgrade } from './lib.js';

const NAME = 'vertically';
const VERSION = 1; // Raise this and add a step in onupgradeneeded to change the format.

export const dramas = new Map();
export const actors = new Map();
export const meta = { changes: 0, lastBackup: 0, firstUse: 0, snoozedUntil: 0 };

let connection;

function open() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('dramas', { keyPath: 'id' });
        db.createObjectStore('actors', { keyPath: 'id' });
        db.createObjectStore('meta');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = null; };
      db.onclose = () => { connection = null; };
      resolve(db);
    };
    request.onerror = () => { connection = null; reject(request.error); };
  });
  return connection;
}

async function transact(mode, work) {
  const attempt = async () => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['dramas', 'actors', 'meta'], mode);
      const result = work(tx);
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage error'));
    });
  };
  try { return await attempt(); } catch (error) {
    if (error?.name === 'QuotaExceededError') throw error;
    connection = null; // iOS can drop the connection while the app is in the background.
    return attempt();
  }
}

export async function load() {
  const got = await transact('readonly', (tx) => ({
    dramas: tx.objectStore('dramas').getAll(),
    actors: tx.objectStore('actors').getAll(),
    meta: tx.objectStore('meta').get('meta'),
  }));
  got.dramas.result.forEach((d) => dramas.set(d.id, upgrade(d)));
  got.actors.result.forEach((a) => actors.set(a.id, upgrade(a)));
  const { tmdbKey, omdbKey, ...saved } = got.meta.result ?? {};
  Object.assign(meta, saved);
  // Lookup keys are no longer used, so any saved by an earlier version are erased.
  if (!meta.firstUse || tmdbKey || omdbKey) await saveMeta({ firstUse: meta.firstUse || Date.now() });
}

export async function saveMeta(patch) {
  const next = { ...meta, ...patch };
  await transact('readwrite', (tx) => { tx.objectStore('meta').put(next, 'meta'); });
  Object.assign(meta, next);
}

/** Applies one change to the list, all or nothing. */
export async function commit({ putDramas = [], delDramas = [], putActors = [], delActors = [], replace = false }) {
  const next = { ...meta, changes: meta.changes + 1 };
  await transact('readwrite', (tx) => {
    const d = tx.objectStore('dramas');
    const a = tx.objectStore('actors');
    if (replace) { d.clear(); a.clear(); }
    delDramas.forEach((id) => d.delete(id));
    delActors.forEach((id) => a.delete(id));
    putDramas.forEach((item) => d.put(item));
    putActors.forEach((item) => a.put(item));
    tx.objectStore('meta').put(next, 'meta');
  });
  if (replace) { dramas.clear(); actors.clear(); }
  delDramas.forEach((id) => dramas.delete(id));
  delActors.forEach((id) => actors.delete(id));
  putDramas.forEach((item) => dramas.set(item.id, item));
  putActors.forEach((item) => actors.set(item.id, item));
  Object.assign(meta, next);
  navigator.storage?.persist?.().catch(() => {});
}
