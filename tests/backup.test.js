import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startApp, seed, storedEntries } from './browser.js';

const DAY = 86_400_000;
const INVALID = 'Fichier invalide. Tes moments n\'ont pas changé.';
let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const moment = (id, updatedAt = 1000) => (
  { id, text: `Moment ${id}`, date: '2026-03-12', createdAt: 1000, updatedAt }
);
const byId = (list) => [...list].sort((a, b) => a.id.localeCompare(b.id));

// Replaces the phone's share sheet, which a test cannot drive.
const fakeShare = (page, errorName) => page.evaluate((name) => {
  navigator.canShare = () => name !== 'unsupported';
  navigator.share = async ({ files }) => {
    if (name) throw new DOMException('share', name);
    window.sharedText = await files[0].text();
  };
}, errorName);

const lastExport = (page) => page.evaluate(async () => {
  const { openStore } = await import('./js/store.js');
  return (await openStore()).getLastExport();
});

async function exportByDownload(page) {
  await fakeShare(page, 'unsupported');
  await page.click('#menu summary');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  return { name: download.suggestedFilename(), content: await readFile(await download.path()) };
}

const importFile = (page, buffer) => page.setInputFiles('#import-file', {
  name: 'sauvegarde.json', mimeType: 'application/json', buffer: Buffer.from(buffer),
});

test('an export restores every moment on a new phone, without duplicates', async () => {
  const oldPhone = await app.newPage();
  const moments = [moment('a'), moment('b')];
  await seed(oldPhone, moments);
  const { name, content } = await exportByDownload(oldPhone);
  assert.match(name, /^journal-positif-\d{4}-\d{2}-\d{2}\.json$/);

  const newPhone = await app.newPage();
  await importFile(newPhone, content);
  await newPhone.getByText('Import terminé.').waitFor();
  assert.equal(await newPhone.locator('.moment').count(), 2);
  await importFile(newPhone, content);
  await newPhone.waitForTimeout(200);
  assert.deepEqual(byId(await storedEntries(newPhone)), moments);
});

test('a damaged file changes nothing', async () => {
  const page = await app.newPage();
  await seed(page, [moment('a')]);
  const damaged = JSON.stringify({ app: 'journal-positif', version: 1, entries: [moment('b'), { id: 'c' }] });
  await importFile(page, damaged);
  await page.getByText(INVALID).waitFor();
  assert.deepEqual(await storedEntries(page), [moment('a')]);
});

test('sharing sends the backup and records the export', async () => {
  const page = await app.newPage();
  await seed(page, [moment('a')]);
  await fakeShare(page);
  await page.click('#menu summary');
  await page.click('#export');
  await page.getByText('Export terminé.').waitFor();
  assert.deepEqual(JSON.parse(await page.evaluate(() => window.sharedText)).entries, [moment('a')]);
  assert.ok(await lastExport(page) > 0);
});

test('a cancelled share is not recorded as an export', async () => {
  const page = await app.newPage();
  await seed(page, [moment('a')]);
  await fakeShare(page, 'AbortError');
  await page.click('#menu summary');
  await page.click('#export');
  await page.waitForTimeout(300);
  assert.equal(await lastExport(page), null);
});

test('a share that fails falls back to a download', async () => {
  const page = await app.newPage();
  await seed(page, [moment('a')]);
  await fakeShare(page, 'NotAllowedError');
  await page.click('#menu summary');
  await Promise.all([page.waitForEvent('download'), page.click('#export')]);
});

test('the reminder shows after 30 days and leaves after an export', async () => {
  const page = await app.newPage();
  await seed(page, [moment('a', Date.now() - 29 * DAY)]);
  assert.ok(await page.isHidden('#backup-reminder'));
  await seed(page, [moment('b', Date.now() - 31 * DAY)]);
  await page.locator('#backup-reminder').waitFor();
  await exportByDownload(page);
  await page.locator('#backup-reminder').waitFor({ state: 'hidden' });
});
