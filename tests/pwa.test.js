import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { startApp, addMoment } from './browser.js';

const root = new URL('../', import.meta.url);

test('the manifest makes the app installable', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.deepEqual(manifest.icons.map(({ sizes }) => sizes), ['192x192', '512x512']);
  for (const { src, sizes } of manifest.icons) {
    const png = await readFile(new URL(src, root));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
  }
});

test('the service worker caches every file the app needs', async () => {
  const sw = await readFile(new URL('sw.js', root), 'utf8');
  const scripts = (await readdir(new URL('js/', root))).map((name) => `js/${name}`);
  const images = (await readdir(new URL('img/', root))).map((name) => `img/${name}`);
  for (const file of ['./', 'index.html', 'style.css', 'manifest.webmanifest', ...scripts, ...images]) {
    assert.ok(sw.includes(`'${file}'`), `${file} is not cached`);
  }
});

test('the app works with the network gone', async () => {
  const app = await startApp();
  try {
    const page = await app.newPage();
    await addMoment(page, 'Avant la coupure');
    await page.evaluate(() => Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => { setTimeout(() => reject(new Error('no service worker')), 4000); }),
    ]));
    await app.stopServer();
    await page.reload();
    await page.locator('.moment', { hasText: 'Avant la coupure' }).waitFor();
    await addMoment(page, 'Pendant la coupure');
  } finally {
    await app.close();
  }
});
