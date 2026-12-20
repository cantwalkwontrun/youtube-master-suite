// Language: en-GB. Synthetic hydration and toolbar convergence; no live account.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';
const suite = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../release-manifest.json', import.meta.url), 'utf8'));
const fixture = readFileSync(new URL('./watch-page.html', import.meta.url), 'utf8').replace('lang="en"', 'lang="en-GB"');
let browser;
before(async () => { browser = await launchFixtureBrowser(); });
after(async () => { await browser?.close(); });

test('whitespace between native controls cannot put Mirror before Suite settings on its first insertion', async t => {
  const source = readFileSync(new URL('../../sources/modules/youtube-player-preferences-lite.user.js', import.meta.url), 'utf8');
  const start = source.indexOf('  function placeVideoMirrorButton(');
  const end = source.indexOf('\n  function ', start + 1);
  const context = await browser.newContext(); t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent('<!doctype html><html lang="en-GB"><body><div class="ytp-right-controls"><button class="ytp-settings-button"></button> \n<button id="ytms-player-settings-button"></button> \n<button class="ytp-size-button"></button></div></body></html>');
  const result = await page.evaluate(source => {
    const controls = document.querySelector('.ytp-right-controls');
    window.videoMirrorButton = document.createElement('button'); videoMirrorButton.id = 'ytppl-video-mirror-button';
    window.hideVideoMirrorTooltip = () => {};
    const place = (0, eval)('(' + source + ')');
    const textNodes = [...controls.childNodes].filter(node => node.nodeType === 3);
    place(controls);
    const observer = new MutationObserver(() => {}); observer.observe(controls, { childList: true });
    place(controls);
    const repeatWrites = observer.takeRecords().length; observer.disconnect();
    return { order: [...controls.children].map(button => button.id || button.className), repeatWrites, textPreserved: textNodes.every(node => node.parentNode === controls) };
  }, source.slice(start, end));
  assert.deepEqual(result.order, ['ytp-settings-button', 'ytms-player-settings-button', 'ytppl-video-mirror-button', 'ytp-size-button']);
  assert.equal(result.repeatWrites, 0); assert.equal(result.textPreserved, true);
});

test('a comment-heavy watch page converges toolbar order after late native controls without idle movement', async t => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  // Hydrate after the fixture's own renderer: inserting server markup earlier
  // would merely be replaced by its two native comments before module startup.
  const hydrate = `<script>const commentsForStartup=document.querySelector('ytd-comments');const nativeThreadForStartup=commentsForStartup.firstElementChild;for(let i=0;i<100;i++){const thread=nativeThreadForStartup.cloneNode(true);thread.setAttribute('data-startup-fixture-comment','1');commentsForStartup.append(thread);}</script>`;
  const html = fixture.replace('</body>', hydrate + '</body>');
  await context.route('**/*', route => route.request().url().startsWith('https://www.youtube.com/watch?')
    ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
  await context.addInitScript(() => {
    if (location.origin !== 'https://www.youtube.com') return;
    localStorage.setItem('yt-master-suite.settings.v1', JSON.stringify({ version: 1, values: { theatreMode: false } }));
    window.toolbarAudit = { changes: 0 };
    new MutationObserver(records => {
      for (const record of records) if (record.target.nodeType === 1 && record.target.matches('.ytp-right-controls')) {
        toolbarAudit.changes += [...record.addedNodes, ...record.removedNodes].filter(node => node.nodeType === 1).length;
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await context.addInitScript({ content: suite });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { try { assert.deepEqual(errors, []); } finally { await context.close(); } });
  await page.goto('https://www.youtube.com/watch?v=aaaaaaaaaaa&list=fixture-queue', { waitUntil: 'commit' });
  await waitForSuiteHealth(page, manifest.registeredModules, { timeoutMs: 10000, errors });
  await page.locator('#ytms-player-settings-button').waitFor();
  await page.locator('#ytppl-video-mirror-button').waitFor();
  assert.equal(await page.locator('[data-startup-fixture-comment="1"]').count(), 100);
  const order = () => page.locator('.ytp-right-controls').evaluate(controls => [...controls.children].map(button =>
    button.id || ['ytp-settings-button', 'ytp-size-button', 'ytp-fullscreen-button', 'ytp-miniplayer-button'].find(name => button.classList.contains(name)) || 'other'));
  const expected = ['ytp-settings-button', 'ytms-player-settings-button', 'ytppl-video-mirror-button', 'ytp-size-button', 'ytp-fullscreen-button', 'ytp-miniplayer-button'];
  assert.deepEqual(await order(), expected);
  const beforeIdle = await page.evaluate(() => toolbarAudit.changes);
  await page.waitForTimeout(750);
  assert.equal(await page.evaluate(() => toolbarAudit.changes), beforeIdle, 'a settled toolbar must not be moved repeatedly');
  assert.ok(beforeIdle <= 16, `startup inserted or moved ${beforeIdle} toolbar elements`);

  // Native hydration can temporarily omit both preferred anchors. Keep the
  // existing player and controls, then restore anchors in the same task.
  await page.evaluate(() => {
    const controls = document.querySelector('.ytp-right-controls');
    for (const selector of ['.ytp-settings-button', '.ytp-size-button']) controls.querySelector(selector).remove();
  });
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    const controls = document.querySelector('.ytp-right-controls');
    const settings = document.createElement('button'); settings.className = 'ytp-settings-button ytp-button'; settings.textContent = 'S';
    const size = document.createElement('button'); size.className = 'ytp-size-button ytp-button'; size.textContent = 'D';
    controls.prepend(settings); controls.insertBefore(size, controls.querySelector('.ytp-fullscreen-button'));
  });
  await page.waitForFunction(() => {
    const controls = document.querySelector('.ytp-right-controls'), settings = controls.querySelector('.ytp-settings-button');
    return settings?.nextElementSibling?.id === 'ytms-player-settings-button' && settings.nextElementSibling.nextElementSibling?.id === 'ytppl-video-mirror-button';
  });
  assert.deepEqual(await order(), expected);

  // A separately suppressed native control requires one fallback, followed by
  // removal when native hydration makes the real control usable again.
  await page.locator('.ytp-miniplayer-button').evaluate(button => { button.style.display = 'none'; });
  await page.locator('#tmk-miniplayer-button').waitFor();
  await page.locator('.ytp-miniplayer-button').evaluate(button => { button.style.display = ''; });
  await page.locator('#tmk-miniplayer-button').waitFor({ state: 'detached' });
  await page.waitForTimeout(100);
  assert.deepEqual(await order(), expected);
  const afterHydration = await page.evaluate(() => toolbarAudit.changes);
  await page.waitForTimeout(750);
  assert.equal(await page.evaluate(() => toolbarAudit.changes), afterHydration);
  assert.ok(afterHydration <= 40, `hydration inserted or moved ${afterHydration} toolbar elements`);
});

for (const diagnostics of [false, true]) test('shared observers preserve original targets and detached descendants, diagnostics ' + diagnostics, async t => {
  const context = await browser.newContext();
  t.after(() => context.close());
  await context.route('**/*', route => route.fulfill({contentType:'text/html', body:'<!doctype html><body></body>'}));
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/');
  let script = suite.replace('class SharedMutationObserver {', 'class SharedMutationObserver { static { window.testObserver = this; }')
    .replace('suite.support = (function', 'window.testSupport = suite.support = (function');
  if (diagnostics) script = script.replace(/(const DIAGNOSTICS = Object.freeze\(\{\s*enabled: )false/, '$1true');
  await page.addScriptTag({content:script});
  await waitForSuiteHealth(page,manifest.registeredModules,{timeoutMs:10000,requireReady:true});
  const result = await page.evaluate(async () => {
    document.documentElement.setAttribute('data-yt-master-runtime-errors', JSON.stringify([{module:'suiteSettings'}]));
    const support = window.testSupport.snapshot();
    document.documentElement.removeAttribute('data-yt-master-runtime-errors');
    const Observer = window.testObserver;
    const invalid = new Observer(() => {});
    try { invalid.observe(null, {childList:true}); throw Error('Expected a TypeError'); }
    catch (error) { if (!(error instanceof TypeError)) throw error; }
    if (invalid.active || invalid.registrations.size) throw Error('Failed registration remained active');
    invalid.observe(document.body, {childList:true});
    invalid.disconnect();
    const a = document.createElement('div'), b = document.createElement('div');
    const child = a.appendChild(document.createElement('span'));
    const opts = {attributes:true,subtree:true};
    const seen = [];
    const first = new Observer(() => second.replaceRegistrations([[b,opts]]));
    const second = new Observer(records => {
      for (const record of records) seen.push(record.target === child ? 'child' : record.target === a ? 'original' : 'wrong');
    });
    first.observe(a,opts);
    first.observe(b,opts);
    second.observe(a,opts);
    a.title = 'one';
    b.title = 'two';
    child.title = 'three';
    child.remove();
    await new Promise(resolve => setTimeout(resolve,0));
    first.disconnect();
    second.disconnect();
    const routed = [];
    const before = new Observer(records=>routed.push(['before',records.length]));
    const after = new Observer(records=>routed.push(['after',records.length]));
    a.append(child);
    before.observe(a,opts);
    after.observe(b,opts);
    child.title = 'before move';
    // A new registration drains native records before the move, then
    // callbacks are delivered after the node has changed parents.
    const extra = new Observer(()=>{});
    extra.observe(document.createElement('div'),opts);
    b.append(child);
    child.title = 'after move';
    await new Promise(resolve=>setTimeout(resolve,0));
    before.disconnect(); after.disconnect(); extra.disconnect();
    return {seen, routed, modules:support.health.modules.length, errors:support.runtimeErrors.total};
  });
  assert.deepEqual(result,{seen:['original','child'],routed:[['before',1],['after',1]],modules:8,errors:1});
});

test('optional runtime faults fail health checks at readiness and teardown', async t => {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setContent('<html></html>');
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-yt-master-suite', JSON.stringify({healthy:true, ready:true, initialisedModules:[]}));
  });
  const inject = () => page.evaluate(() => document.documentElement.setAttribute(
    'data-yt-master-runtime-errors', JSON.stringify([{module:'suiteSettings', operation:'optional controls'}])));
  await inject();
  await assert.rejects(waitForSuiteHealth(page, 0), /unexpected runtime errors/);
  await page.evaluate(() => document.documentElement.removeAttribute('data-yt-master-runtime-errors'));
  await waitForSuiteHealth(page, 0);
  await inject();
  await assert.rejects(page.close(), /unexpected runtime errors/);
  assert.equal(page.isClosed(), true);
});
