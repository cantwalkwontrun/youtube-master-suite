import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

test('comment bursts share visibility checks only within a delivery', async t => {
  const browser = await launchFixtureBrowser();
  t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block' });
  t.after(() => context.close());
  const url = 'https://www.youtube.com/watch?v=aaaaaaaaaaa';
  const html = readFileSync(new URL('./watch-page.html', import.meta.url), 'utf8');
  await context.route('**/*', route => route.request().url() === url
    ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
  const page = await context.newPage();
  await page.goto(url);
  const source = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
  await page.addScriptTag({ content: source });
  await waitForSuiteHealth(page, 8, { requireReady: true, timeoutMs: 10000 });
  const counts = await page.evaluate(async () => {
    const host = document.querySelector('ytd-comments');
    const original = window.getComputedStyle;
    let count = 0;
    window.getComputedStyle = function(node, ...args) {
      if (node === host) count++;
      return original.call(window, node, ...args);
    };
    const burst = async () => {
      count = 0;
      for (let i = 0; i < 100; i++) host.append(document.createElement('div'));
      await new Promise(requestAnimationFrame);
      return count;
    };
    try { return [await burst(), await burst()]; }
    finally { window.getComputedStyle = original; }
  });
  for (const count of counts) assert.ok(count > 0 && count < 20, JSON.stringify(counts));
  assert.ok([null, '[]'].includes(await page.getAttribute('html', 'data-yt-master-runtime-errors')));
});
