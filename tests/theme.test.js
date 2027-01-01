import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTheme } from '../js/theme.js';
import { startApp, seed } from './browser.js';

const at = (hour, minute = 0) => new Date(2027, 0, 10, hour, minute);
let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);

test('automatic is the night sky from 9 pm to 7 am', () => {
  assert.equal(resolveTheme('auto', at(20, 59)), 'carnet');
  assert.equal(resolveTheme('auto', at(21)), 'ciel');
  assert.equal(resolveTheme('auto', at(6, 59)), 'ciel');
  assert.equal(resolveTheme('auto', at(7)), 'carnet');
});

test('a chosen theme ignores the time, an unknown one means Carnet', () => {
  assert.equal(resolveTheme('plage', at(23)), 'plage');
  assert.equal(resolveTheme('carnet', at(23)), 'carnet');
  assert.equal(resolveTheme(null, at(23)), 'carnet');
  assert.equal(resolveTheme('disco', at(23)), 'carnet');
});

test('Carnet is the default, another choice applies at once and is remembered', async () => {
  const page = await app.newPage();
  assert.equal(await theme(page), 'carnet');
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const former = await background();
  await page.click('#menu summary');
  await page.selectOption('#theme', 'plage');
  assert.equal(await theme(page), 'plage');
  assert.notEqual(await background(), former);
  await page.reload();
  await page.locator('body[data-ready]').waitFor();
  assert.equal(await theme(page), 'plage');
  assert.equal(await page.inputValue('#theme'), 'plage');
});

test('automatic changes while the app stays open', async () => {
  const page = await app.newPage();
  await page.clock.install({ time: at(20, 50) });
  await page.reload();
  await page.click('#menu summary');
  await page.selectOption('#theme', 'auto');
  assert.equal(await theme(page), 'carnet');
  await page.clock.runFor(15 * 60_000);
  assert.equal(await theme(page), 'ciel');
});

test('the player stays visible when ticking the last goal of a long list', async () => {
  const page = await app.newPage({ viewport: { width: 360, height: 640 } });
  const day = '2026-01-01';
  await seed(page, [], Array.from({ length: 12 }, (_, i) => ({
    id: `g${i}`, title: `Objectif ${i}`, target: null, daily: true, day,
    progress: { day, value: 0 }, createdAt: i, updatedAt: i,
  })));
  await page.click('#tab-goals');
  await page.locator('.goal-done').last().click();
  await page.locator('#player-percent', { hasText: /^8 %$/ }).waitFor();
  const box = await page.locator('#player').boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 640, JSON.stringify(box));
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test('a numbered goal shows a progress bar that follows the number', async () => {
  const page = await app.newPage();
  await seed(page, [], [{
    id: 'g', title: 'Pas', target: 100, daily: true, day: '2026-01-01',
    progress: { day: '2026-01-01', value: 0 }, createdAt: 1, updatedAt: 1,
  }]);
  await page.click('#tab-goals');
  const share = () => page.evaluate(() => {
    const bar = document.querySelector('.goal-bar');
    return bar.firstElementChild.getBoundingClientRect().width / bar.getBoundingClientRect().width;
  });
  assert.equal(await share(), 0);
  await page.fill('.goal-value', '60');
  await page.press('.goal-value', 'Enter');
  await page.waitForTimeout(600);
  assert.ok(Math.abs(await share() - 0.6) < 0.01);
});
