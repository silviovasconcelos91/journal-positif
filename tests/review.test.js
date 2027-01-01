import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, addMoment, seed, storedEntries } from './browser.js';

const DAY = 86_400_000;
let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const moment = (i, updatedAt = Date.now()) => (
  { id: `m${i}`, text: `Moment ${i}`, date: '2026-03-12', createdAt: updatedAt, updatedAt }
);
const many = (count, updatedAt) => Array.from({ length: count }, (_, i) => moment(i, updatedAt));

const clipped = (page) => page.evaluate(() => {
  const cloud = document.querySelector('#cloud').getBoundingClientRect();
  return [...document.querySelectorAll('.moment')]
    .filter((el) => el.getBoundingClientRect().bottom > cloud.bottom + 0.5).length;
});

// Simulates leaving the app then coming back after `seconds`.
async function leaveFor(page, seconds) {
  const setHidden = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await setHidden(true);
  await page.clock.fastForward(seconds * 1000);
  await setHidden(false);
  await page.waitForTimeout(200);
}

async function pageWithClock(time) {
  const page = await app.newPage();
  await page.clock.install(time ? { time } : undefined);
  await page.reload();
  await page.locator('body[data-ready]').waitFor();
  return page;
}

for (const [name, text] of [
  ['a wide word', 'm'.repeat(140)],
  ['a real sentence', 'Une très longue promenade au bord du lac avec toute la famille, puis un chocolat chaud et des crêpes partagées avec les voisins du quartier !!'.slice(0, 140)],
]) {
  test(`${name} of 140 characters always shows on a small phone`, async () => {
    const page = await app.newPage({ viewport: { width: 320, height: 568 } });
    await page.evaluate(() => { Math.random = () => 0.999; }); // largest font
    await addMoment(page, text);
    assert.equal(await page.locator('.moment').count(), 1);
    assert.equal(await clipped(page), 0);
  });
}

test('the reminder never cuts moments off', async () => {
  const page = await app.newPage();
  await seed(page, many(40, Date.now() - 40 * DAY));
  for (let i = 0; i < 8; i++) {
    await page.reload();
    await page.locator('body[data-ready]').waitFor();
    assert.ok(await page.isVisible('#backup-reminder'));
    assert.equal(await clipped(page), 0);
  }
});

test('a long message does not resize the cloud', async () => {
  const page = await app.newPage({ viewport: { width: 320, height: 740 } });
  await seed(page, many(5));
  const height = () => page.evaluate(() => document.querySelector('#cloud').clientHeight);
  const initial = await height();
  await page.setInputFiles('#import-file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('x') });
  await page.getByText('Fichier invalide.').waitFor();
  assert.equal(await height(), initial);
});

test('coming back later draws a new cloud, a quick switch does not', async () => {
  const page = await pageWithClock();
  await seed(page, many(40));
  const cloud = () => page.locator('#cloud').innerHTML();
  const first = await cloud();
  await leaveFor(page, 5);
  assert.equal(await cloud(), first);
  await leaveFor(page, 3600);
  assert.notEqual(await cloud(), first);
});

test('coming back later checks the reminder again', async () => {
  const page = await pageWithClock();
  await seed(page, [moment(1, Date.now() - 29 * DAY)]);
  assert.ok(await page.isHidden('#backup-reminder'));
  await leaveFor(page, 2 * 86_400);
  assert.ok(await page.isVisible('#backup-reminder'));
});

test('a draft left overnight keeps its date but can be moved to today', async () => {
  const page = await pageWithClock(new Date(2027, 0, 1, 23, 0));
  await page.fill('#entry-text', 'Brouillon');
  await leaveFor(page, 2 * 3600);
  assert.equal(await page.inputValue('#entry-date'), '2027-01-01');
  assert.equal(await page.getAttribute('#entry-date', 'max'), '2027-01-02');
});

test('a chosen past date survives an app switch', async () => {
  const page = await pageWithClock(new Date(2027, 0, 1, 21, 0));
  await page.fill('#entry-date', '2026-12-30');
  await leaveFor(page, 3600);
  assert.equal(await page.inputValue('#entry-date'), '2026-12-30');
});

test('the keyboard done key saves the moment', async () => {
  const page = await app.newPage();
  await page.fill('#entry-text', 'Avec le clavier');
  await page.press('#entry-text', 'Enter');
  await page.locator('.moment', { hasText: 'Avec le clavier' }).waitFor();
  assert.equal((await storedEntries(page)).length, 1);
});

test('the file picker does not filter out mislabelled backups', async () => {
  const page = await app.newPage();
  assert.equal(await page.getAttribute('#import-file', 'accept'), null);
});
