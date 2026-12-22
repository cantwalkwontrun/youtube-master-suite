import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createSuiteSettings } from '../../sources/suite-settings.mjs';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

const script = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('./watch-page.html', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../release-manifest.json', import.meta.url), 'utf8'));
const settings = createSuiteSettings(() => null, () => true);

for (const step of [2, 5, 10, 20]) test(`timeline wheel seeks ${step} seconds in the built suite`, async t => {
  const browser = await launchFixtureBrowser();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  t.after(() => context.close());
  const address = 'https://www.youtube.com/watch?v=aaaaaaaaaaa';
  await context.route('**/*', route => route.request().url() === address
    ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
  await context.addInitScript(({ key, step }) => localStorage.setItem(key, JSON.stringify({ version: 1, values: { wheelSeek: true, wheelSeekStep: String(step) } })), { key: settings.key, step });
  await context.addInitScript({ content: script });
  const page = await context.newPage();
  await page.goto(address);
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.evaluate(() => {
    const player = document.querySelector('#movie_player'), video = player.querySelector('video');
    let time = 20;
    Object.defineProperties(video, { duration: { configurable: true, get: () => 100 },
      currentTime: { configurable: true, get: () => time, set: value => { time = value; } } });
    const timeline = document.createElement('div'); timeline.className = 'ytp-progress-bar-container';
    timeline.style.cssText = 'position:absolute;left:0;bottom:40px;width:600px;height:20px;z-index:20';
    timeline.innerHTML = '<span style="display:block;width:100%;height:100%"></span>';
    player.append(timeline);
  });
  await page.locator('.ytp-progress-bar-container span').hover();
  await page.mouse.wheel(0, -100);
  await assertEventually(20 + step);
  await page.mouse.wheel(0, 100);
  await assertEventually(20);
  await page.locator('#ytms-settings-button').click();
  await page.locator('#ytms-tab-player').click();
  assert.equal(await page.locator('#ytms-wheelSeek').isChecked(), true);
  assert.equal(await page.locator('#ytms-wheelSeekStep').inputValue(), String(step));
  async function assertEventually(time) {
    await page.waitForFunction(expected => document.querySelector('#movie_player video').currentTime === expected, time);
  }
});
