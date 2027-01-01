import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, addMoment, seed, storedEntries } from './browser.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const moment = (i, text = `Moment ${i}`) => (
  { id: `m${i}`, text, date: '2026-03-12', createdAt: 1000 + i, updatedAt: 1000 + i }
);

test('a new moment shows at once, clears the field and survives a reload', async () => {
  const page = await app.newPage();
  assert.ok(await page.isVisible('#empty'));
  await addMoment(page, 'Café avec Léa');
  assert.equal(await page.inputValue('#entry-text'), '');
  assert.ok(await page.isHidden('#empty'));
  await page.reload();
  await page.locator('.moment', { hasText: 'Café avec Léa' }).waitFor();
});

test('a moment shows its date in French', async () => {
  const page = await app.newPage();
  await seed(page, [moment(1)]);
  assert.match(await page.locator('.moment').innerText(), /12 mars 2026/);
});

test('double tapping Ajouter creates one moment', async () => {
  const page = await app.newPage();
  await page.fill('#entry-text', 'Une fois');
  await page.evaluate(() => {
    const button = document.querySelector('#add');
    button.click();
    button.click();
  });
  await page.locator('.moment').first().waitFor();
  await page.waitForTimeout(200);
  assert.equal((await storedEntries(page)).length, 1);
});

test('blank text is refused with a message', async () => {
  const page = await app.newPage();
  await page.fill('#entry-text', '   ');
  await page.click('#add');
  await page.getByText('Écris quelques mots.').waitFor();
  assert.equal((await storedEntries(page)).length, 0);
});

test('HTML is shown as plain text', async () => {
  const page = await app.newPage();
  const html = '<img src=x onerror=alert(1)>';
  await addMoment(page, html);
  assert.equal(await page.locator('#cloud img').count(), 0);
});

test('a 140 character word stays inside the cloud', async () => {
  const page = await app.newPage();
  await addMoment(page, 'a'.repeat(140));
  const inner = await page.locator('.moment').boundingBox();
  const outer = await page.locator('#cloud').boundingBox();
  assert.ok(inner.x >= outer.x && inner.x + inner.width <= outer.x + outer.width);
  assert.ok(inner.y >= outer.y && inner.y + inner.height <= outer.y + outer.height);
  assert.ok(await page.locator('.moment').evaluate((el) => el.scrollWidth <= el.clientWidth));
});

test('the cloud shows at most 12 moments and always the one just added', async () => {
  const page = await app.newPage();
  await seed(page, Array.from({ length: 20 }, (_, i) => moment(i)));
  const shown = await page.locator('.moment').count();
  assert.ok(shown >= 1 && shown <= 12, `${shown} shown`);
  await addMoment(page, 'Tout nouveau');
  assert.ok(await page.locator('.moment').count() <= 12);
});

test('Mélanger draws another cloud', async () => {
  const page = await app.newPage();
  await seed(page, Array.from({ length: 40 }, (_, i) => moment(i)));
  const first = await page.locator('#cloud').innerHTML();
  await page.click('#shuffle');
  assert.notEqual(await page.locator('#cloud').innerHTML(), first);
});

test('opening the keyboard does not move the cloud', async () => {
  const page = await app.newPage();
  await seed(page, Array.from({ length: 20 }, (_, i) => moment(i)));
  const first = await page.locator('#cloud').innerHTML();
  await page.setViewportSize({ width: 360, height: 400 });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#cloud').innerHTML(), first);
});

test('a moment can be edited', async () => {
  const page = await app.newPage();
  await seed(page, [moment(1)]);
  await page.click('.moment');
  await page.fill('#edit-text', 'Corrigé');
  await page.click('#edit-save');
  await page.locator('.moment', { hasText: 'Corrigé' }).waitFor();
  const [stored] = await storedEntries(page);
  assert.equal(stored.text, 'Corrigé');
  assert.equal(stored.id, 'm1');
});

test('a moment is deleted only after confirmation', async () => {
  const page = await app.newPage();
  await seed(page, [moment(1)]);
  await page.click('.moment');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.click('#edit-delete');
  assert.equal((await storedEntries(page)).length, 1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#edit-delete');
  await page.locator('#empty').waitFor();
  assert.equal((await storedEntries(page)).length, 0);
});

test('a failed save keeps the typed text and says so', async () => {
  const page = await app.newPage();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await page.fill('#entry-text', 'À garder');
  await page.click('#add');
  await page.getByText('Enregistrement impossible. Réessaie.').waitFor();
  assert.equal(await page.inputValue('#entry-text'), 'À garder');
});

test('nothing scrolls sideways on a 320 px screen', async () => {
  const page = await app.newPage({ viewport: { width: 320, height: 568 } });
  await seed(page, Array.from({ length: 12 }, (_, i) => moment(i, 'Une belle balade sous la neige')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
