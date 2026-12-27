import test from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../js/lib.js';

const drama = (over) => ({ id: 'd1', title: 'The CEO’s Secret Wife', alts: ['Hidden Bride'], status: 'watched', poster: '', actorIds: [], rating: 4, notes: '', tags: ['CEO'], app: '', link: '', sourceId: '', imdbId: '', addedAt: 1, watchedAt: 1, updatedAt: 1, ...over });
const actor = (over) => ({ id: 'a1', name: 'Zoë Lee', aliases: [], fav: false, sourceId: '', photo: '', ...over });

test('normalize ignores case, accents, punctuation; keeps other scripts', () => {
  assert.equal(lib.normalize('Zoë’s  CAFÉ!'), 'zoescafe');
  assert.equal(lib.normalize('《总裁》'), '总裁');
});

test('cleanUrl allows only web links', () => {
  assert.equal(lib.cleanUrl('javascript:alert(1)'), '');
  assert.equal(lib.cleanUrl('nonsense'), '');
  assert.equal(lib.cleanUrl('reelshort.com/x'), 'https://reelshort.com/x');
});

test('parseShared pulls link, app and title from shared text', () => {
  assert.deepEqual(lib.parseShared('Watch "My Boss, My Husband" on ReelShort! https://www.reelshort.com/ep/1?a=2.'),
    { link: 'https://www.reelshort.com/ep/1?a=2', app: 'ReelShort', title: 'My Boss, My Husband', imdbId: '' });
  assert.equal(lib.parseShared("I'm watching Don't Leave Me on DramaBox https://dramabox.com/1").title, "Don't Leave Me");
  assert.equal(lib.parseShared('https://vm.tiktok.com/abc').title, '');
  assert.equal(lib.parseShared('https://vm.tiktok.com/abc').app, 'TikTok');
  assert.equal(lib.parseShared('just words').link, '');
  assert.equal(lib.appFromUrl('https://nottiktok.com/'), '');
});

test('IMDb links are recognized and their extra text is dropped', () => {
  assert.equal(lib.parseShared('https://m.imdb.com/title/tt34915261/?ref_=ext_shr_lnk').imdbId, 'tt34915261');
  assert.equal(lib.parseShared('https://www.imdb.com/es/title/tt34915261').imdbId, 'tt34915261');
  assert.equal(lib.parseShared('Fated (TV Series 2023– ) ⭐ 6.1 | Drama https://www.imdb.com/title/tt1/').title, 'Fated');
  assert.equal(lib.imdbIdOf('https://www.imdb.com/name/nm1/'), '');
  assert.equal(lib.imdbIdOf('https://notimdb.com/title/tt1/'), '');
});

test('findMatches uses titles, alternates, links and ids, but not itself', () => {
  const list = [drama({ link: 'https://www.x.com/a/?utm_source=q', sourceId: 'tvmaze:1' })];
  const hit = (d) => lib.findMatches({ title: 'zzz', alts: [], ...d }, list).length;
  assert.equal(hit({ title: 'the ceos secret wife' }), 1);
  assert.equal(hit({ title: 'New', alts: ['HIDDEN BRIDE!'] }), 1);
  assert.equal(hit({ link: 'http://x.com/a' }), 1);
  assert.equal(hit({ sourceId: 'tvmaze:1' }), 1);
  assert.equal(hit({ sourceId: 'tmdb:1' }), 0);
  assert.equal(hit({ id: 'd1', title: 'Hidden Bride' }), 0);
  assert.equal(hit({}), 0);
});

test('search covers actors and tags', () => {
  const actors = new Map([['a1', actor()]]);
  const d = drama({ actorIds: ['a1'] });
  assert.ok(lib.matchesSearch(d, 'zoe secret', actors));
  assert.ok(lib.matchesSearch(d, 'ceo', actors));
  assert.ok(!lib.matchesSearch(d, 'zoe wolf', actors));
});

test('resolveActors reuses known actors and keeps namesakes with different ids apart', () => {
  const actors = new Map([['a1', actor({ sourceId: 'tvmaze:7' })]]);
  assert.deepEqual(lib.resolveActors([{ name: 'zoe lee' }, { name: 'Zoë Lee', sourceId: 'tvmaze:7' }], actors).ids, ['a1']);
  const other = lib.resolveActors([{ name: 'Zoë Lee', sourceId: 'tvmaze:8' }], actors);
  assert.notEqual(other.ids[0], 'a1');
});

test('fillBlanks never overwrites typed values', () => {
  const out = lib.fillBlanks({ title: 'Mine', poster: '', alts: [], people: [{ name: 'X' }], sourceId: '', imdbId: '' },
    { title: 'Theirs', poster: 'https://p', alts: ['Theirs', 'Other'], people: [{ name: 'Y' }], sourceId: 'tvmaze:1' });
  assert.equal(out.title, 'Mine');
  assert.deepEqual(out.people, [{ name: 'X' }]);
  assert.deepEqual(out.alts, ['Theirs', 'Other']);
  assert.equal(out.poster, 'https://p');
});

test('backup round-trips, and bad files are rejected or cleaned', () => {
  const d = drama({ actorIds: ['a1'], poster: 'data:image/jpeg;base64,AAAA' });
  assert.deepEqual(lib.readBackup(lib.makeBackup([d], [actor()])), { dramas: [d], actors: [actor()] });
  for (const bad of ['{', '{}', 'null', '{"app":"vertically","version":1,"dramas":[{}],"actors":[]}', '{"app":"vertically","version":1,"dramas":[null],"actors":[]}']) {
    assert.throws(() => lib.readBackup(bad), /backup/);
  }
  const dirty = lib.readBackup(lib.makeBackup([drama({ link: 'javascript:x', poster: 'javascript:x', rating: 99, actorIds: ['gone'] })], []));
  assert.deepEqual([dirty.dramas[0].link, dirty.dramas[0].poster, dirty.dramas[0].rating, dirty.dramas[0].actorIds], ['', '', 0, []]);
});

test('merge keeps newer dramas and reuses actors', () => {
  const mine = new Map([['d1', drama({ updatedAt: 5 })], ['d2', drama({ id: 'd2', updatedAt: 1 })]]);
  const out = lib.mergeBackup({ dramas: [drama({ updatedAt: 2 }), drama({ id: 'd2', updatedAt: 9, actorIds: ['b1'] })], actors: [actor({ id: 'b1', fav: true })] },
    mine, new Map([['a1', actor()]]));
  assert.deepEqual(out.putDramas.map((d) => [d.id, d.actorIds]), [['d2', ['a1']]]);
  assert.equal(out.putActors[0].fav, true);
});

test('backup reminder after 10 changes or 30 days', () => {
  const now = 100 * 864e5;
  assert.equal(lib.backupDue({ changes: 10, lastBackup: now }, now), true);
  assert.equal(lib.backupDue({ changes: 1, lastBackup: now - 31 * 864e5 }, now), true);
  assert.equal(lib.backupDue({ changes: 1, lastBackup: now }, now), false);
  assert.equal(lib.backupDue({ changes: 0, firstUse: 1 }, now), false);
  assert.equal(lib.backupDue({ changes: 50, snoozedUntil: now + 1 }, now), false);
});

test('records from the first version are upgraded, and names match across sources', () => {
  assert.equal(lib.upgrade({ id: 'x', tmdbId: 'tv:5' }).sourceId, 'tmdb:tv:5');
  const { dramas } = lib.readBackup('{"app":"vertically","version":1,"actors":[],"dramas":[{"id":"x","title":"T","tmdbId":"tv:5"}]}');
  assert.equal(dramas[0].sourceId, 'tmdb:tv:5');
  const actors = new Map([['a1', actor({ sourceId: 'tmdb:7' })]]);
  assert.deepEqual(lib.resolveActors([{ name: 'Zoë Lee', sourceId: 'tvmaze:8' }], actors).ids, ['a1']);
});
