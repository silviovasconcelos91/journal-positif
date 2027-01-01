import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startApp, addMoment } from './browser.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('an old window delays the update with an explanation, and nothing is lost', async () => {
  const app = await startApp();
  try {
    const oldWindow = await app.newPage();
    // Recreates the first version's database, and keeps it open as that version did.
    await oldWindow.goto(`${app.url}sw.js`);
    await oldWindow.evaluate(async () => {
      await new Promise((resolve) => { indexedDB.deleteDatabase('journal-positif').onsuccess = resolve; });
      await new Promise((resolve) => {
        const request = indexedDB.open('journal-positif', 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('entries', { keyPath: 'id' })
            .put({ id: 'a', text: 'Ancien', date: '2026-03-12', createdAt: 1, updatedAt: 1 });
          request.result.createObjectStore('meta');
        };
        request.onsuccess = () => { window.held = request.result; resolve(); };
      });
    });
    const page = await oldWindow.context().newPage();
    for (let i = 0; i < 2; i++) { // the second opening gets no "blocked" event
      await page.goto(app.url);
      await page.getByText('Ferme les autres fenêtres du journal').waitFor();
    }
    await page.fill('#entry-text', 'En attente');
    await page.click('#add');
    assert.equal(await page.inputValue('#entry-text'), 'En attente');
    await oldWindow.close();
    await page.locator('body[data-ready]').waitFor();
    await page.locator('.moment', { hasText: 'Ancien' }).waitFor();
    await addMoment(page, 'En attente');
  } finally {
    await app.close();
  }
});

test('a new version is announced and applied with one tap', async () => {
  const site = await mkdtemp(join(tmpdir(), 'journal-'));
  for (const name of ['index.html', 'style.css', 'sw.js', 'manifest.webmanifest', 'js', 'icons', 'img']) {
    await cp(join(ROOT, name), join(site, name), { recursive: true });
  }
  const app = await startApp(site);
  try {
    const page = await app.newPage();
    await addMoment(page, 'Avant');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.locator('body[data-ready]').waitFor();
    assert.ok(await page.isHidden('#update'));
    const edit = async (name, from, to) => {
      const text = await readFile(join(site, name), 'utf8');
      assert.match(text, from);
      await writeFile(join(site, name), text.replace(from, to));
    };
    await edit('sw.js', /VERSION = '\d+'/, "VERSION = 'next'");
    await edit('index.html', /<h1>.*<\/h1>/, '<h1>Version suivante</h1>');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.click('#update button');
    await page.locator('h1', { hasText: 'Version suivante' }).waitFor({ state: 'attached' });
    await page.locator('.moment', { hasText: 'Avant' }).waitFor();
  } finally {
    await app.close();
    await rm(site, { recursive: true });
  }
});
