import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, seed } from './browser.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

async function openGoals(page) {
  await page.click('#tab-goals');
  await page.locator('#goals-view').waitFor();
}

async function goalsPage(options) {
  const page = await app.newPage(options);
  await openGoals(page);
  return page;
}

async function addGoal(page, title, { target = '', daily = true } = {}) {
  await page.click('#goal-add');
  await page.fill('#goal-title', title);
  await page.fill('#goal-target', target);
  await page.setChecked('#goal-daily', daily);
  await page.click('#goal-save');
  await page.locator('.goal', { hasText: title }).waitFor();
}

const percent = (page) => page.locator('#player-percent').textContent();
const waitPercent = (page, text) => page.locator('#player-percent', { hasText: new RegExp(`^${text}$`) }).waitFor();
const reopen = async (page) => {
  await page.reload();
  await page.locator('body[data-ready]').waitFor();
  await openGoals(page);
};

// Highest point really reached on screen, in px above the resting position.
const jumpHeight = (page) => page.evaluate(async () => {
  const body = document.querySelector('#player-body');
  const settle = () => Promise.all(body.getAnimations().map((a) => a.finished.catch(() => {})));
  await settle();
  const rest = body.getBoundingClientRect().bottom;
  document.querySelector('#player').click();
  let top = rest;
  while (body.getAnimations().length) {
    top = Math.min(top, body.getBoundingClientRect().bottom);
    await new Promise(requestAnimationFrame);
  }
  return rest - top;
});

test('the app opens on Moments and switches to Objectifs', async () => {
  const page = await app.newPage();
  assert.ok(await page.isVisible('#moments-view') && await page.isHidden('#goals-view'));
  await openGoals(page);
  assert.ok(await page.isHidden('#moments-view'));
  assert.ok(await page.isVisible('#goals-empty'));
});

test('progress is the average of numbered and ticked goals, and is remembered', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Pas', { target: '10 000' });
  await addGoal(page, 'Appeler', { daily: false });
  assert.equal(await percent(page), '0 %');
  await page.fill('.goal-value', '5 000');
  await page.press('.goal-value', 'Enter');
  await waitPercent(page, '25 %');
  await page.click('.goal-done');
  await waitPercent(page, '75 %');
  await reopen(page);
  await waitPercent(page, '75 %');
  assert.ok(await page.isChecked('.goal-done'));
});

test('an invalid number is refused and the former one comes back', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Verres', { target: '8' });
  await page.fill('.goal-value', '4');
  await page.press('.goal-value', 'Enter');
  await waitPercent(page, '50 %');
  await page.fill('.goal-value', 'abc');
  await page.press('.goal-value', 'Enter');
  await page.getByText('Entre un nombre valide.').waitFor();
  assert.equal(await page.inputValue('.goal-value'), '4');
  await page.fill('.goal-value', '');
  await page.press('.goal-value', 'Enter');
  await waitPercent(page, '0 %');
});

test('moving from one number to the next keeps the focus', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Pas', { target: '100' });
  await addGoal(page, 'Verres', { target: '8' });
  const values = page.locator('.goal-value');
  await values.nth(0).fill('100');
  await values.nth(1).click();
  await waitPercent(page, '50 %');
  assert.ok(await values.nth(1).evaluate((el) => el === document.activeElement));
});

test('the player jumps higher as goals advance', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Pas', { target: '100' });
  const heights = [];
  for (const value of ['0', '50', '100']) {
    await page.fill('.goal-value', value);
    await page.press('.goal-value', 'Enter');
    await waitPercent(page, `${value} %`);
    heights.push(await jumpHeight(page));
  }
  assert.ok(heights[0] > 0 && heights[1] > heights[0] * 2 && heights[2] > heights[1] * 1.5, String(heights));
});

test('with reduced motion the player holds still at the right height', async () => {
  const page = await goalsPage({ reducedMotion: 'reduce' });
  await addGoal(page, 'Lire');
  const top = () => page.evaluate(() => document.querySelector('#player-body').getBoundingClientRect().top);
  const low = await top();
  await page.click('.goal-done');
  await waitPercent(page, '100 %');
  assert.ok(await top() < low - 20);
  assert.equal(await page.evaluate(() => document.querySelector('#player-body').getAnimations().length), 0);
});

test('a goal can be edited, then deleted after confirmation', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Lire');
  await page.click('.goal-title');
  await page.fill('#goal-title', 'Lire 10 pages');
  await page.click('#goal-save');
  await page.locator('.goal', { hasText: 'Lire 10 pages' }).waitFor();
  await page.click('.goal-title');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.click('#goal-delete');
  assert.equal(await page.locator('.goal').count(), 1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#goal-delete');
  await page.locator('#goals-empty').waitFor();
});

test('a goal without a title is refused inside the dialog', async () => {
  const page = await goalsPage();
  await page.click('#goal-add');
  await page.click('#goal-save');
  await page.getByText('Donne un nom à ton objectif.').waitFor();
});

test('a new day clears progress and one-off goals', async () => {
  const page = await app.newPage();
  await page.clock.install({ time: new Date(2027, 0, 10, 23, 0) });
  await reopen(page);
  await addGoal(page, 'Lire');
  await addGoal(page, 'Appeler', { daily: false });
  await page.locator('.goal-done').first().click();
  await waitPercent(page, '50 %');
  const comeBackAfter = async (hours) => {
    const hide = (hidden) => page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true);
    await page.clock.fastForward(hours * 3_600_000);
    await hide(false);
  };
  await comeBackAfter(3);
  await page.waitForTimeout(200);
  assert.equal(await percent(page), '50 %');
  await comeBackAfter(6);
  await waitPercent(page, '0 %');
  assert.equal(await page.locator('.goal').count(), 1);
});

test('goals travel with the backup, and the cloud is right after importing from Objectifs', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Pas', { target: '100' });
  await page.evaluate(() => { navigator.canShare = () => false; });
  await page.click('#menu summary');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const { readFile } = await import('node:fs/promises');
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  backup.entries = [{ id: 'm', text: 'Importé', date: '2026-03-12', createdAt: 1, updatedAt: 1 }];

  const other = await goalsPage();
  await other.setInputFiles('#import-file', {
    name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  });
  await other.locator('.goal', { hasText: 'Pas' }).waitFor();
  await other.click('#tab-moments');
  await other.locator('.moment', { hasText: 'Importé' }).waitFor();
});

test('long titles and big numbers fit on a 320 px screen', async () => {
  const page = await app.newPage({ viewport: { width: 320, height: 568 } });
  const base = { daily: true, day: '2026-01-01', progress: { day: '2026-01-01', value: 0 }, createdAt: 1, updatedAt: 1 };
  await seed(page, [], [
    { ...base, id: 'a', title: 'm'.repeat(60), target: 1000000 }, { ...base, id: 'b', title: 'm'.repeat(60), target: null },
  ]);
  await openGoals(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('a number typed just before editing the goal is kept', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Pas', { target: '10000' });
  await page.fill('.goal-value', '5000');
  await page.click('.goal-title');
  await page.click('#goal-save');
  await page.locator('#goal-dialog').waitFor({ state: 'hidden' });
  await reopen(page);
  await waitPercent(page, '50 %');
});

test('yesterday\'s progress leaves the screen even if a field kept the focus', async () => {
  const page = await app.newPage();
  await page.clock.install({ time: new Date(2027, 0, 10, 22, 0) });
  await reopen(page);
  await addGoal(page, 'Pas', { target: '100' });
  await page.fill('.goal-value', '100');
  await page.press('.goal-value', 'Enter');
  await waitPercent(page, '100 %');
  await page.focus('.goal-value');
  await page.clock.fastForward(10 * 3_600_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await waitPercent(page, '0 %');
});

test('a failed progress save puts the tick back and says so', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Lire');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await page.locator('.goal-done').click();
  await page.getByText('Enregistrement impossible. Réessaie.').waitFor();
  assert.equal(await page.isChecked('.goal-done'), false);
});

test('tick boxes have a finger-sized touch area', async () => {
  const page = await goalsPage();
  await addGoal(page, 'Lire');
  const area = await page.locator('.goal-check').boundingBox();
  assert.ok(area.width >= 44 && area.height >= 44);
});
