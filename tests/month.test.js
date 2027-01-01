import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, addMoment, seed } from './browser.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const moment = (id, date) => ({ id, text: `Moment ${id}`, date, createdAt: Date.now(), updatedAt: Date.now() });
const sample = [
  moment('a', '2026-03-12'), moment('b', '2026-03-30'), moment('c', '2026-05-01'), moment('d', '2025-03-12'),
];
const dates = async (page) => (
  await page.locator('.moment time').evaluateAll((list) => list.map((el) => el.dateTime))
).sort();

test('months with moments are offered, newest first, and everything is mixed by default', async () => {
  const page = await app.newPage();
  await seed(page, sample);
  assert.equal(await page.inputValue('#month'), '');
  assert.equal((await dates(page)).length, 4);
  assert.deepEqual(
    await page.locator('#month option').allTextContents(),
    ['Tous les mois', 'mai 2026', 'mars 2026', 'mars 2025'],
  );
});

test('choosing a month shows only its moments, also after Mélanger', async () => {
  const page = await app.newPage();
  await seed(page, sample);
  await page.selectOption('#month', '2026-03');
  assert.deepEqual(await dates(page), ['2026-03-12', '2026-03-30']);
  await page.click('#shuffle');
  assert.deepEqual(await dates(page), ['2026-03-12', '2026-03-30']);
  await page.selectOption('#month', '');
  assert.equal((await dates(page)).length, 4);
});

test('reopening the app mixes everything again', async () => {
  const page = await app.newPage();
  await seed(page, sample);
  await page.selectOption('#month', '2026-05');
  await page.reload();
  await page.locator('body[data-ready]').waitFor();
  assert.equal(await page.inputValue('#month'), '');
  assert.equal((await dates(page)).length, 4);
});

test('adding a moment from another month goes back to all months', async () => {
  const page = await app.newPage();
  await seed(page, sample);
  await page.selectOption('#month', '2025-03');
  await addMoment(page, 'Aujourd\'hui');
  assert.equal(await page.inputValue('#month'), '');
});

test('deleting the last moment of a month goes back to all months', async () => {
  const page = await app.newPage();
  await seed(page, sample);
  await page.selectOption('#month', '2026-05');
  await page.click('.moment');
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#edit-delete');
  await page.locator('#edit-dialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelectorAll('.moment').length === 3);
  assert.equal(await page.inputValue('#month'), '');
});
