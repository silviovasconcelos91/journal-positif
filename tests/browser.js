import { chromium } from 'playwright-core';
import { startServer } from '../scripts/serve.mjs';

// Starts the real app in Edge; every newPage() is a phone with empty storage.
export async function startApp(root) {
  const server = await startServer(0, root);
  const browser = await chromium.launch({ channel: 'msedge' });
  return {
    url: server.url,
    stopServer: () => server.close(),
    async newPage(options = {}) {
      const context = await browser.newContext({
        viewport: { width: 360, height: 740 }, locale: 'fr-FR', ...options,
      });
      context.setDefaultTimeout(5000);
      const page = await context.newPage();
      await page.goto(server.url);
      await page.locator('body[data-ready]').waitFor();
      return page;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

export async function addMoment(page, text) {
  await page.fill('#entry-text', text);
  await page.click('#add');
  await page.locator('.moment', { hasText: text }).waitFor();
}

// Writes entries straight to the app's database, then reloads.
export async function seed(page, entries, goals = []) {
  await page.evaluate(async (data) => {
    const { openStore } = await import('./js/store.js');
    await (await openStore()).importAll(data);
  }, { entries, goals });
  await page.reload();
  await page.locator('body[data-ready]').waitFor();
}

export function storedEntries(page) {
  return page.evaluate(async () => {
    const { openStore } = await import('./js/store.js');
    return (await openStore()).all();
  });
}
