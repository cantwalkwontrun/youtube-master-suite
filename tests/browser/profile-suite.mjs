// Opt-in local benchmark. Run without other test shards, using the same Firefox build.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const mode = process.env.YT_PROFILE_SOURCE || 'worktree';
assert.ok(['worktree', 'HEAD', 'control'].includes(mode));
const source = mode === 'control' ? '' : mode === 'HEAD'
  ? execFileSync('git', ['show', 'HEAD:youtube-master-suite.user.js'], {
      cwd: new URL('../../', import.meta.url), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
    })
  : read('../../youtube-master-suite.user.js');
const html = read('./watch-page.html');
const browser = await launchFixtureBrowser();
try {
  for (let trial = 0; trial < (process.env.YT_PROFILE_STACKS ? 1 : 5); trial++) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: {width: 1280, height: 900} });
    try {
      await context.route('**/*', r => r.request().url().startsWith('https://www.youtube.com/watch?')
        ? r.fulfill({contentType: 'text/html', body: html}) : r.abort());
      function instrument(trace) {
        if (location.origin !== 'https://www.youtube.com') return;
        window.profileDelay = window.setTimeout.bind(window);
        const requestFrame = window.requestAnimationFrame.bind(window);
        window.nextProfileFrame = () => new Promise(resolve => requestFrame(() => resolve()));
        const counts = {}, selectors = {};
        const count = name => counts[name] = (counts[name] || 0) + 1;
        for (const [owner, key] of [[Document,'querySelectorAll'], [Document,'querySelector'], [Document,'getElementById'],
          [Element,'querySelectorAll'], [Element,'querySelector'], [Window,'addEventListener'],
          [Window,'setTimeout'], [Window,'requestAnimationFrame'], [MutationObserver,'observe']]) {
          const proto = owner === Window ? window : owner.prototype;
          const original = proto[key];
          proto[key] = function (...args) {
            count(owner.name + '.' + key);
            if (trace && (owner === Document || owner === MutationObserver || owner === Window)) {
              const label = key + ' ' + (owner === Document ? args[0].slice(0, 20) : '') + ' ' +
                new Error().stack.split('\n').slice(1, 10).map(s => s.split('@')[0]).join('/');
              selectors[label] = (selectors[label] || 0) + 1;
            }
            return original.apply(this, args);
          };
        }
        let start = performance.now();
        window.measureSuite = label => {
          const result = {label, elapsed: Math.round(performance.now()-start), ...counts};
          if (trace) result.top = Object.entries(selectors).sort((a,b) => b[1]-a[1]).slice(0, 60);
          for (const key of Object.keys(counts)) counts[key] = 0;
          for (const key of Object.keys(selectors)) delete selectors[key];
          start = performance.now();
          return result;
        };
      }
      await context.addInitScript({content: '(' + instrument.toString() + ')(' +
        Boolean(process.env.YT_PROFILE_STACKS) + ');\n' + source});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('https://www.youtube.com/watch?v=aaaaaaaaaaa');
      if (source) await waitForSuiteHealth(page, 8, {requireReady:true, errors});
      const samples = await page.evaluate(async idle => {
        const frame = window.nextProfileFrame;
        await frame(); await frame();
        const startup = measureSuite('startup');
        await new Promise(resolve => setTimeout(resolve, 1000));
        measureSuite('warm');
        let dispatchMs = 0;
        for (let i = 0; i < 60; i++) {
          const start = performance.now();
          window.dispatchEvent(new Event('scroll'));
          dispatchMs += performance.now() - start;
          await frame();
        }
        const scroll = { ...measureSuite('scroll'), dispatchMs };
        for (let i = 0; i < 12; i++) {
          window.dispatchEvent(new Event('yt-navigate-start'));
          const id = i % 2 ? 'aaaaaaaaaaa' : 'bbbbbbbbbbb';
          history.pushState({}, '', '/watch?v=' + id);
          fixture.playerId = id;
          window.dispatchEvent(new Event('yt-navigate-finish'));
          window.dispatchEvent(new Event('yt-page-data-updated'));
          await frame(); await frame();
        }
        await frame();
        const navigation = measureSuite('navigation');
        // Let bounded retries finish before sampling otherwise idle activity.
        const samples = [startup, scroll, navigation];
        if (idle) {
          await new Promise(resolve => setTimeout(resolve, 22000));
          measureSuite('settled');
          await new Promise(resolve => window.profileDelay(resolve, 2000));
          samples.push(measureSuite('idle'));
        }
        return samples;
      }, Boolean(process.env.YT_PROFILE_IDLE) && trial === 0);
      assert.deepEqual(errors, []);
      assert.equal(await page.locator('#yt-master-suite-style').count(), source ? 1 : 0);
      console.log(JSON.stringify(samples));
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
