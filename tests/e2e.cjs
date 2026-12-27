// Drives the app in Chromium at iPhone size. TVmaze is faked. Set SHOTS=dir to save screenshots.
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { // Served under /vertically/, like GitHub Pages
  const name = new URL(req.url, 'http://x').pathname.replace(/^\/vertically\//, '') || 'index.html';
  fs.readFile(path.join(ROOT, name), (err, data) => {
    res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(name)] ?? 'text/plain' });
    res.end(data);
  });
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const URL_ = `http://localhost:${server.address().port}/vertically/`;
  const browser = await chromium.launch();
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const errors = [];
  const open = async (options = {}) => {
    const context = await browser.newContext({ ...iphone, serviceWorkers: 'block', ...options });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    return { context, page };
  };
  const step = async (name, run) => { await run(); console.log('ok', name); };
  const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(150); await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) }); } };

  try {
    const { context, page } = await open();
    let status = 200;
    const png = fs.readFileSync(path.join(ROOT, 'icons/icon-192.png'));
    const headers = { 'access-control-allow-origin': '*' };
    const SHOWS = [
      { id: 5, name: 'My Billionaire Husband', premiered: '2024-01-01', webChannel: { name: 'Reelshort' }, externals: { imdb: 'tt55' }, image: { medium: 'https://static.tvmaze.com/m.jpg', original: 'https://static.tvmaze.com/o.jpg' } },
      { id: 6, name: 'Revenge Bride', premiered: null, webChannel: null, externals: {}, image: null },
    ];
    const ava = { id: 1, name: 'Ava Stone', image: { medium: 'https://static.tvmaze.com/a.jpg' } };
    const person = (id, name) => ({ id, name, image: null });
    const EXTRA = {
      5: { cast: [ava, ava, person(2, 'Leo Park')].map((p) => ({ person: p })), akas: [{ name: 'The Double Life', country: { code: 'US' } }, { name: 'Mein Mann', country: { code: 'DE' } }] },
      6: { cast: [ava, person(3, 'Mia Cole')].map((p) => ({ person: p })), akas: [] },
    };
    await context.route('https://static.tvmaze.com/**', (r) => r.fulfill({ body: png, contentType: 'image/png' }));
    await context.route('https://api.tvmaze.com/**', (r) => {
      const url = new URL(r.request().url());
      if (status !== 200) return r.fulfill({ status, json: {}, headers });
      const q = url.searchParams.get('q');
      if (q) return r.fulfill({ headers, json: SHOWS.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())).map((show) => ({ show })) });
      if (url.pathname === '/lookup/shows') {
        const hit = { tt77: SHOWS[1], tt55: SHOWS[0] }[url.searchParams.get('imdb')];
        return hit ? r.fulfill({ status: 301, headers: { ...headers, location: `https://api.tvmaze.com/shows/${hit.id}` } }) : r.fulfill({ status: 404, json: null, headers });
      }
      const show = SHOWS.find((s) => url.pathname === `/shows/${s.id}`);
      return r.fulfill({ headers, json: { ...show, _embedded: EXTRA[show.id] } });
    });

    const tab = (name) => page.locator('#tabs').getByRole('link', { name, exact: true }).click();
    const heading = (name) => page.getByRole('heading', { level: 1, name }).waitFor();
    const save = () => page.getByRole('button', { name: 'Save', exact: true }).click();

    await step('a drama can be added with only a title', async () => {
      await page.goto(URL_);
      await shot(page, '01-empty');
      await page.getByRole('link', { name: 'Add your first drama' }).click();
      await page.getByLabel('Drama title').fill('Wolf King’s Bride');
      await page.getByRole('button', { name: /yourself/ }).click();
      await heading('New drama');
      await save();
      await heading('Wolf King’s Bride');
    });

    await step('an empty title and an unsafe link are refused', async () => {
      await tab('Add');
      await page.getByRole('button', { name: /yourself/ }).click();
      await save();
      await page.getByText('Give it a title first.').waitFor();
      await page.getByLabel('Title', { exact: true }).fill('x');
      await page.getByLabel('Link', { exact: true }).fill('javascript:alert(1)');
      await save();
      await page.getByText('doesn’t look like a web link').waitFor();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await page.getByRole('button', { name: 'Discard' }).click();
    });

    await step('lookup fills in the form without a key; stars take a half by touch', async () => {
      await tab('Add');
      await page.getByLabel('Drama title').fill('billionaire');
      const result = page.getByRole('button', { name: /My Billionaire Husband/ });
      await result.waitFor();
      await shot(page, '03-add');
      await result.click();
      await heading('New drama');
      assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'My Billionaire Husband');
      await page.getByRole('button', { name: 'Remove Ava Stone' }).waitFor();
      const box = await page.locator('.rating-pad').boundingBox();
      await page.touchscreen.tap(box.x + box.width * 0.87, box.y + box.height / 2);
      await page.getByText('4.5 stars', { exact: true }).waitFor();
      await page.getByRole('slider', { name: 'Rating' }).press('ArrowRight');
      await page.getByText('5 stars', { exact: true }).waitFor();
      await page.getByRole('slider', { name: 'Rating' }).press('ArrowLeft');
      await page.getByRole('button', { name: 'Add Secret billionaire' }).click();
      await page.getByLabel('My review').fill('Silly and great.\n<b>Loved</b> it.');
      assert.equal(await page.getByLabel('Watched on').inputValue(), 'ReelShort');
      await page.getByLabel('Link', { exact: true }).fill('reelshort.com/ep/5');
      await shot(page, '04-form');
      await save();
      await heading('My Billionaire Husband');
      await page.getByRole('img', { name: '4.5 out of 5 stars' }).waitFor();
      await page.getByText('<b>Loved</b>').waitFor();
      assert.equal(await page.getByRole('link', { name: 'Open in ReelShort' }).getAttribute('href'), 'https://reelshort.com/ep/5');
      await shot(page, '05-drama');
    });

    await step('a failed lookup says so and recovers; actors are shared between dramas', async () => {
      status = 500;
      await tab('Add');
      await page.getByLabel('Drama title').fill('revenge');
      await page.getByText('The drama database had a problem').waitFor();
      status = 200;
      await page.getByLabel('Drama title').fill('revenge b');
      await page.getByRole('button', { name: /Revenge Bride/ }).click();
      await page.getByRole('button', { name: 'Watchlist' }).click();
      assert.equal(await page.locator('.rating').isVisible(), false);
      await save();
      await heading('Revenge Bride');
      await page.getByRole('link', { name: 'Ava Stone' }).click();
      await page.getByText('2 dramas in your list').waitFor();
      await page.getByRole('button', { name: 'Favorite Ava Stone' }).click();
      await page.locator('.heart[aria-pressed=true]').waitFor();
      await shot(page, '06-actor');
    });

    await step('a known drama under another title gives a warning, and the title can be joined', async () => {
      await tab('Add');
      await page.getByRole('button', { name: /yourself/ }).click();
      await page.getByLabel('Title', { exact: true }).fill('Billionaire Boss Baby');
      await page.getByRole('textbox', { name: 'Other titles' }).fill('the double life!');
      await save();
      await page.getByRole('dialog').getByText('You may already have this').waitFor();
      await shot(page, '07-warning');
      await page.getByRole('button', { name: 'Add this title and link to it' }).click();
      await heading('My Billionaire Husband');
      await page.getByText('The Double Life, Billionaire Boss Baby').waitFor();
    });

    await step('pasting works with permission, and by hand when refused', async () => {
      await tab('Add');
      await page.evaluate(() => { navigator.clipboard.readText = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
      await page.getByRole('button', { name: 'Paste link' }).click();
      await page.getByLabel('Link', { exact: true }).fill('https://www.reelshort.com/ep/5');
      await page.getByRole('button', { name: 'Use' }).click();
      await heading('My Billionaire Husband'); // Already in the list
      await tab('Add');
      await page.evaluate(() => { navigator.clipboard.readText = async () => 'Watch "Mafia Nanny" on DramaBox! https://dramabox.com/d/9'; });
      await page.getByRole('button', { name: 'Paste link' }).click();
      await page.getByText('DramaBox link saved.').waitFor();
      assert.equal(await page.getByLabel('Drama title').inputValue(), 'Mafia Nanny');
      await page.getByRole('button', { name: 'Add “Mafia Nanny” yourself' }).click();
      await page.getByRole('button', { name: 'Watchlist' }).click();
      await page.setInputFiles('input[type=file]', path.join(ROOT, 'icons/icon-512.png'));
      await page.getByText('Change cover').waitFor();
      await save();
      await page.getByRole('link', { name: 'Open in DramaBox' }).waitFor();
    });

    await step('a pasted link is kept when a lookup result is chosen', async () => {
      await tab('Add');
      await page.evaluate(() => { navigator.clipboard.readText = async () => 'https://www.dramabox.com/d/77'; });
      await page.getByRole('button', { name: 'Paste link' }).click();
      await page.getByLabel('Drama title').fill('revenge bride');
      await page.getByRole('button', { name: /Revenge Bride/ }).click();
      assert.equal(await page.getByLabel('Link', { exact: true }).inputValue(), 'https://www.dramabox.com/d/77');
      assert.equal(await page.getByLabel('Watched on').inputValue(), 'DramaBox');
      await page.getByRole('button', { name: 'Cancel' }).click();
      await tab('Dramas');
      await page.getByRole('link', { name: 'Mafia Nanny' }).or(page.getByRole('button', { name: /Watchlist/ })).first().click();
      await page.locator('.card', { hasText: 'Mafia Nanny' }).click();
    });

    await step('IMDb links fill in the drama, or explain what to do', async () => {
      const home = page.url();
      const paste = async (text) => {
        await tab('Add');
        await page.evaluate((t) => { navigator.clipboard.readText = async () => t; }, text);
        await page.getByRole('button', { name: 'Paste link' }).click();
      };
      await paste('https://m.imdb.com/title/tt77/?ref_=ext_shr_lnk');
      await heading('New drama');
      assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'Revenge Bride');
      assert.equal(await page.getByLabel('Link', { exact: true }).inputValue(), '');
      await page.getByRole('button', { name: 'Cancel' }).click();
      await paste('https://www.imdb.com/title/tt55/');
      await heading('My Billionaire Husband'); // Already in the list
      assert.equal(await page.getByRole('link', { name: 'View on IMDb' }).getAttribute('href'), 'https://www.imdb.com/title/tt55/');
      await paste('https://www.imdb.com/name/nm1/');
      await page.getByText('isn’t for a show').waitFor();
      await tab('Home');
      await tab('Add');
      await page.getByLabel('Drama title').fill('https://www.imdb.com/title/tt99/'); // Pasted in the title box
      await page.getByText('aren’t in the free database').waitFor();
      assert.equal(await page.getByLabel('Drama title').inputValue(), '');
      await page.getByRole('button', { name: 'Remove link' }).click();
      await page.goto(home);
    });

    await step('Search IMDb opens the right search when nothing is found', async () => {
      const before = page.url();
      await tab('Add');
      await page.getByLabel('Drama title').fill('Love & Lies?');
      const link = page.getByRole('link', { name: 'Search IMDb', exact: true });
      await link.waitFor();
      const url = new URL(await link.getAttribute('href'));
      assert.deepEqual([url.host, url.searchParams.get('q'), await link.getAttribute('target')], ['www.imdb.com', 'Love & Lies?', '_blank']);
      await shot(page, 'imdb');
      await page.getByLabel('Drama title').fill('revenge');
      await page.getByRole('link', { name: 'Not here? Search IMDb' }).waitFor();
      await page.getByLabel('Drama title').fill('');
      await page.goto(before);
    });

    await step('mark as watched, then edit, then Back', async () => {
      await page.getByRole('button', { name: 'Mark as watched' }).click();
      await page.getByRole('button', { name: 'Skip rating' }).click();
      await page.getByText('Watched on DramaBox').waitFor();
      await page.getByRole('button', { name: 'Edit' }).click();
      await page.getByRole('textbox', { name: 'Actors' }).fill('ava stone');
      await save();
      await page.getByRole('link', { name: 'Ava Stone' }).waitFor();
    });

    await step('search, filters, tags and delete with undo', async () => {
      await tab('Home');
      await page.getByRole('heading', { name: 'Favorite actors' }).waitFor();
      await shot(page, '08-home');
      await page.getByLabel('Have I seen this?').fill('double life');
      assert.equal(await page.locator('.card').count(), 1);
      await page.locator('.card').click();
      await page.getByRole('button', { name: 'Secret billionaire' }).click();
      await heading('Dramas');
      assert.equal(await page.locator('.card').count(), 1);
      await page.getByLabel('Tag', { exact: true }).selectOption('');
      assert.equal(await page.locator('.card').count(), 3);
      await shot(page, '09-dramas');
      await page.locator('.card', { hasText: 'Wolf King' }).click();
      await page.getByRole('button', { name: 'Delete drama' }).click();
      await page.getByText('Deleted Wolf King’s Bride').waitFor();
      assert.equal(await page.locator('.card').count(), 2);
      await page.getByRole('button', { name: 'Undo' }).click();
      await page.locator('.card', { hasText: 'Wolf King' }).waitFor();
    });

    await step('two entries for one actor can be combined', async () => {
      await tab('Actors');
      await page.getByRole('link', { name: /Mia Cole/ }).click();
      await page.getByText('Listed twice?').click();
      await page.getByLabel('Same person as').selectOption({ label: 'Leo Park' });
      await page.getByRole('button', { name: 'Combine' }).click();
      await page.getByText('2 dramas in your list').waitFor();
    });

    const snapshot = (p) => p.evaluate(async () => {
      const { dramas, actors } = await import('./js/db.js');
      const sort = (m) => [...m.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
      return { dramas: sort(dramas), actors: sort(actors) };
    });
    await step('data survives a restart; backup restores everything into an empty app', async () => {
      const before = await snapshot(page);
      await page.reload();
      await page.locator('#tabs a').first().waitFor();
      assert.deepEqual(await snapshot(page), before);
      await page.evaluate(() => { navigator.canShare = undefined; });
      await tab('Settings');
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up now' }).click()]);
      const file = path.join(os.tmpdir(), 'vertically-e2e-backup.json');
      await download.saveAs(file);
      assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).dramas.length, before.dramas.length);
      const other = await open();
      await other.page.goto(`${URL_}#/settings`);
      const input = other.page.locator('input[type=file]');
      await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"no":1}') });
      await other.page.getByText('isn’t a Vertically backup').waitFor();
      await input.setInputFiles(file);
      await other.page.getByText('Backup imported').waitFor();
      assert.deepEqual(await snapshot(other.page), before);
      assert.ok(before.dramas.some((d) => d.poster.startsWith('data:image/jpeg')));
      await other.page.locator('input[type=file]').setInputFiles(file);
      await other.page.getByRole('button', { name: 'Replace' }).click();
      await other.page.getByRole('dialog').waitFor({ state: 'detached' });
      assert.deepEqual(await snapshot(other.page), before);
      fs.unlinkSync(file);
      await other.context.close();
    });

    await step('nothing overflows on a small phone, in dark mode', async () => {
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.setViewportSize({ width: 320, height: 568 });
      const first = (await snapshot(page)).dramas.find((d) => d.rating).id;
      for (const hash of ['', 'dramas', `drama/${first}`, `edit/${first}`, 'add', 'actors', 'settings']) {
        await page.goto(`${URL_}#/${hash}`);
        await page.waitForTimeout(80);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow on ${hash}`);
      }
      await page.setViewportSize({ width: 390, height: 664 });
      for (const hash of ['', `drama/${first}`, `edit/${first}`]) { await page.goto(`${URL_}#/${hash}`); await shot(page, `dark-${hash.split('/')[0] || 'home'}`); }
    });
    await context.close();

    await step('works offline after the first visit', async () => {
      const off = await open({ serviceWorkers: 'allow' });
      await off.page.goto(URL_);
      await off.page.evaluate(() => navigator.serviceWorker.ready);
      await off.page.waitForFunction(() => navigator.serviceWorker.controller);
      await off.context.setOffline(true);
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await off.page.reload();
      await off.page.getByRole('link', { name: 'Add your first drama' }).click();
      await off.page.getByLabel('Drama title').fill('Offline Love');
      await off.page.getByRole('button', { name: /yourself/ }).click();
      await off.page.getByRole('button', { name: 'Save', exact: true }).click();
      await off.page.getByRole('heading', { name: 'Offline Love' }).waitFor();
    });
    assert.deepEqual(errors, []);
    console.log('All passed');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
